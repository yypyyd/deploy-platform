import { SSHClient, ServerConfig, ExecOptions } from './ssh-client'
import * as fs from 'fs'
import * as path from 'path'

export interface DeployConfig {
  buildDir: string
  deployDir: string
  backupDir: string
  maxBackups: number
  maxParallel: number
}

export interface DeployResult {
  serverId: string
  name: string
  success: boolean
  startTime: Date
  endTime: Date
  error: string | null
  steps: string[]
  duration: number
}

export interface LogEntry {
  timestamp: string
  level: 'info' | 'warn' | 'error'
  message: string
  serverId: string | null
}

export interface ServerWithConfig extends ServerConfig {
  id: string
  name: string
  enabled: boolean
}

export class DeploymentManager {
  private config: DeployConfig
  private deploymentLog: LogEntry[] = []
  private results: DeployResult[] = []
  private onLog?: (entry: LogEntry) => void

  constructor(config: DeployConfig) {
    this.config = config
  }

  setOnLog(callback: (entry: LogEntry) => void) {
    this.onLog = callback
  }

  /**
   * 记录日志
   */
  private log(message: string, level: 'info' | 'warn' | 'error' = 'info', serverId: string | null = null) {
    const timestamp = new Date().toISOString()
    const logEntry: LogEntry = {
      timestamp,
      level,
      message,
      serverId
    }
    this.deploymentLog.push(logEntry)

    if (this.onLog) {
      this.onLog(logEntry)
    }

    const prefix = serverId ? `[${serverId}]` : ''
    const levelStr = level.toUpperCase().padEnd(7)
    console.log(`${timestamp} ${levelStr} ${prefix} ${message}`)
  }

  /**
   * 验证构建目录
   */
  validateBuildDir(): { valid: boolean; message: string } {
    const buildDir = path.resolve(this.config.buildDir)
    if (!fs.existsSync(buildDir)) {
      return {
        valid: false,
        message: `构建目录不存在: ${buildDir}`
      }
    }
    return {
      valid: true,
      message: `✓ 构建目录验证通过: ${buildDir}`
    }
  }

  /**
   * 创建备份
   */
  private async createBackup(sshClient: SSHClient, serverId: string): Promise<boolean> {
    try {
      const deployDir = this.config.deployDir
      const backupDir = this.config.backupDir
      const timestamp = new Date().toISOString().replace(/[:.]/g, '-')
      const backupPath = `${backupDir}/backup-${timestamp}`

      this.log(`创建备份: ${backupPath}`, 'info', serverId)

      // 检查部署目录是否存在
      const checkResult = await sshClient.exec(`test -d ${deployDir} && echo "exists" || echo "not_exists"`)

      if (checkResult.stdout.includes('not_exists')) {
        this.log(`部署目录不存在，跳过备份`, 'info', serverId)
        return true
      }

      // 创建备份目录
      await sshClient.exec(`mkdir -p ${backupDir}`)

      // 创建备份
      await sshClient.exec(`cp -r ${deployDir} ${backupPath}`)

      this.log(`✓ 备份创建成功`, 'info', serverId)

      // 清理旧备份
      await this.cleanOldBackups(sshClient, serverId)

      return true
    } catch (err) {
      const error = err instanceof Error ? err.message : String(err)
      this.log(`✗ 备份失败: ${error}`, 'error', serverId)
      return false
    }
  }

  /**
   * 清理旧备份
   */
  private async cleanOldBackups(sshClient: SSHClient, serverId: string): Promise<void> {
    try {
      const backupDir = this.config.backupDir
      const maxBackups = this.config.maxBackups || 5

      const result = await sshClient.exec(
        `ls -t ${backupDir} | tail -n +${maxBackups + 1} | xargs -r rm -rf`
      )

      if (result.success) {
        this.log(`✓ 清理旧备份完成`, 'info', serverId)
      }
    } catch (err) {
      const error = err instanceof Error ? err.message : String(err)
      this.log(`清理旧备份失败: ${error}`, 'warn', serverId)
    }
  }

  /**
   * 部署到单个服务器
   */
  async deployToServer(serverConfig: ServerWithConfig): Promise<DeployResult> {
    const serverId = serverConfig.id
    this.log(`开始部署到服务器: ${serverConfig.name}`, 'info', serverId)

    const result: DeployResult = {
      serverId,
      name: serverConfig.name,
      success: false,
      startTime: new Date(),
      endTime: new Date(),
      error: null,
      steps: []
    }

    try {
      const sshClient = new SSHClient({
        host: serverConfig.host,
        port: serverConfig.port,
        username: serverConfig.username,
        password: serverConfig.password
      })

      // 连接
      this.log(`连接到 ${serverConfig.host}:${serverConfig.port}...`, 'info', serverId)
      await sshClient.connect()
      this.log(`✓ 连接成功`, 'info', serverId)
      result.steps.push('connected')

      // 创建备份
      const backupSuccess = await this.createBackup(sshClient, serverId)
      if (!backupSuccess) {
        throw new Error('备份失败')
      }
      result.steps.push('backup_created')

      // 清理旧部署
      this.log(`清理旧部署...`, 'info', serverId)
      await sshClient.exec(`rm -rf ${this.config.deployDir}/*`)
      result.steps.push('old_deployment_cleaned')

      // 确保部署目录存在
      this.log(`确保部署目录存在: ${this.config.deployDir}`, 'info', serverId)
      const mkdirResult = await sshClient.exec(`mkdir -p ${this.config.deployDir}`)
      if (!mkdirResult.success) {
        throw new Error(`创建部署目录失败: ${mkdirResult.stderr}`)
      }

      // 上传文件
      this.log(`上传文件到 ${this.config.deployDir}...`, 'info', serverId)
      try {
        await sshClient.uploadDir(
          path.resolve(this.config.buildDir),
          this.config.deployDir
        )
        this.log(`✓ 文件上传完成`, 'info', serverId)
        result.steps.push('files_uploaded')
      } catch (uploadErr) {
        const error = uploadErr instanceof Error ? uploadErr.message : String(uploadErr)
        throw new Error(`文件上传失败: ${error}`)
      }

      sshClient.disconnect()
      result.success = true
      this.log(`✓ 部署完成`, 'info', serverId)
    } catch (err) {
      const error = err instanceof Error ? err.message : String(err)
      result.error = error
      this.log(`✗ 部署失败: ${error}`, 'error', serverId)
    }

    result.endTime = new Date()
    result.duration = result.endTime.getTime() - result.startTime.getTime()
    return result
  }

  /**
   * 并发部署到多个服务器
   */
  async deployToMultipleServers(servers: ServerWithConfig[]): Promise<DeployResult[]> {
    const enabledServers = servers.filter(s => s.enabled !== false)

    if (enabledServers.length === 0) {
      this.log('没有启用的服务器', 'warn')
      return []
    }

    this.log(`准备部署到 ${enabledServers.length} 台服务器`)

    const maxParallel = this.config.maxParallel || 2
    const deploymentResults: DeployResult[] = []

    // 分批部署
    for (let i = 0; i < enabledServers.length; i += maxParallel) {
      const batch = enabledServers.slice(i, i + maxParallel)
      this.log(
        `部署批次 ${Math.floor(i / maxParallel) + 1}/${Math.ceil(enabledServers.length / maxParallel)}`
      )

      const batchPromises = batch.map(server => this.deployToServer(server))
      const batchResults = await Promise.all(batchPromises)
      deploymentResults.push(...batchResults)
    }

    return deploymentResults
  }

  /**
   * 执行完整部署流程
   */
  async deploy(servers: ServerWithConfig[]): Promise<DeployResult[]> {
    const startTime = new Date()
    this.log('========== 开始批量部署 ==========')

    try {
      // 1. 验证构建目录
      const validation = this.validateBuildDir()
      if (!validation.valid) {
        throw new Error(validation.message)
      }
      this.log(validation.message)

      // 2. 部署到多个服务器
      const deploymentResults = await this.deployToMultipleServers(servers)

      // 3. 生成报告
      this.generateReport(deploymentResults, startTime)

      this.results = deploymentResults
      return deploymentResults
    } catch (err) {
      const error = err instanceof Error ? err.message : String(err)
      this.log(`✗ 部署失败: ${error}`, 'error')
      throw err
    }
  }

  /**
   * 生成部署报告
   */
  private generateReport(results: DeployResult[], startTime: Date): void {
    const endTime = new Date()
    const totalDuration = endTime.getTime() - startTime.getTime()
    const successCount = results.filter(r => r.success).length
    const failureCount = results.filter(r => !r.success).length

    this.log('========== 部署报告 ==========')
    this.log(`总耗时: ${(totalDuration / 1000).toFixed(2)}s`)
    this.log(`成功: ${successCount}/${results.length}`)
    this.log(`失败: ${failureCount}/${results.length}`)

    results.forEach(result => {
      const status = result.success ? '✓' : '✗'
      const duration = (result.duration / 1000).toFixed(2)
      this.log(`${status} ${result.name} (${duration}s)`)
      if (result.error) {
        this.log(`  错误: ${result.error}`, 'error')
      }
    })

    this.log('========== 部署完成 ==========')
  }

  /**
   * 获取部署日志
   */
  getLog(): LogEntry[] {
    return this.deploymentLog
  }

  /**
   * 获取部署结果
   */
  getResults(): DeployResult[] {
    return this.results
  }

  /**
   * 清空日志
   */
  clearLog(): void {
    this.deploymentLog = []
  }
}
