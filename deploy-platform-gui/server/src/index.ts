import express from 'express'
import cors from 'cors'
import path from 'path'
import { SSHClient } from './ssh-client'

const app = express()
app.use(cors())
app.use(express.json())

interface Server {
  id: string
  name: string
  host: string
  port: number
  username: string
  password: string
  enabled: boolean
}

interface DeployConfig {
  app: {
    name: string
    buildDir: string
    deployDir: string
    backupDir: string
    maxBackups: number
  }
  concurrency: {
    maxParallel: number
    timeout: number
  }
}

interface LogEntry {
  timestamp: string
  level: 'info' | 'warn' | 'error'
  message: string
  serverId: string | null
}

interface DeployResult {
  serverId: string
  name: string
  success: boolean
  error: string | null
  duration: number
}

// 存储部署状态
const deployTasks = new Map<string, {
  status: 'running' | 'completed' | 'failed'
  logs: LogEntry[]
  results: DeployResult[]
}>()

function log(taskId: string, message: string, level: 'info' | 'warn' | 'error' = 'info', serverId: string | null = null) {
  const entry: LogEntry = {
    timestamp: new Date().toISOString(),
    level,
    message,
    serverId
  }
  const task = deployTasks.get(taskId)
  if (task) {
    task.logs.push(entry)
  }
  console.log(`[${entry.timestamp}] ${level.toUpperCase()} ${serverId ? `[${serverId}]` : ''} ${message}`)
}

async function deployToServer(
  taskId: string,
  server: Server,
  config: DeployConfig
): Promise<DeployResult> {
  const startTime = Date.now()
  const result: DeployResult = {
    serverId: server.id,
    name: server.name,
    success: false,
    error: null,
    duration: 0
  }

  try {
    log(taskId, `开始部署到服务器: ${server.name}`, 'info', server.id)

    const sshClient = new SSHClient({
      host: server.host,
      port: server.port,
      username: server.username,
      password: server.password
    })

    // 连接
    log(taskId, `连接到 ${server.host}:${server.port}...`, 'info', server.id)
    await sshClient.connect()
    log(taskId, `✓ 连接成功`, 'info', server.id)

    // 创建备份
    const deployDir = config.app.deployDir
    const backupDir = config.app.backupDir
    const timestamp = new Date().toISOString().replace(/[:.]/g, '-')
    const backupPath = `${backupDir}/backup-${timestamp}`

    log(taskId, `创建备份: ${backupPath}`, 'info', server.id)
    const checkResult = await sshClient.exec(`test -d ${deployDir} && echo "exists" || echo "not_exists"`)

    if (checkResult.stdout.includes('exists')) {
      await sshClient.exec(`mkdir -p ${backupDir}`)
      await sshClient.exec(`cp -r ${deployDir} ${backupPath}`)
      log(taskId, `✓ 备份创建成功`, 'info', server.id)

      // 清理旧备份
      await sshClient.exec(`cd ${backupDir} && ls -t | tail -n +${config.app.maxBackups + 1} | xargs -r rm -rf`)
    } else {
      log(taskId, `部署目录不存在，跳过备份`, 'info', server.id)
    }

    // 清理旧部署
    log(taskId, `清理旧部署...`, 'info', server.id)
    await sshClient.exec(`rm -rf ${deployDir}/*`)

    // 确保部署目录存在
    await sshClient.exec(`mkdir -p ${deployDir}`)

    // 上传文件
    const buildDir = path.resolve(config.app.buildDir)
    log(taskId, `上传文件: ${buildDir} -> ${deployDir}`, 'info', server.id)
    await sshClient.uploadDir(buildDir, deployDir)
    log(taskId, `✓ 文件上传完成`, 'info', server.id)

    sshClient.disconnect()
    result.success = true
    log(taskId, `✓ 部署完成`, 'info', server.id)
  } catch (err) {
    const error = err instanceof Error ? err.message : String(err)
    result.error = error
    log(taskId, `✗ 部署失败: ${error}`, 'error', server.id)
  }

  result.duration = Date.now() - startTime
  return result
}

// 开始部署
app.post('/api/deploy', async (req, res) => {
  const { servers, config } = req.body as { servers: Server[]; config: DeployConfig }

  if (!servers || !config) {
    return res.status(400).json({ error: '缺少 servers 或 config 参数' })
  }

  const enabledServers = servers.filter(s => s.enabled)
  if (enabledServers.length === 0) {
    return res.status(400).json({ error: '没有启用的服务器' })
  }

  const taskId = Date.now().toString()
  deployTasks.set(taskId, {
    status: 'running',
    logs: [],
    results: []
  })

  res.json({ taskId, message: '部署任务已启动' })

  // 异步执行部署
  ;(async () => {
    const task = deployTasks.get(taskId)!
    log(taskId, `========== 开始批量部署 ==========`)
    log(taskId, `目标服务器: ${enabledServers.length} 台`)

    const maxParallel = config.concurrency.maxParallel || 2

    for (let i = 0; i < enabledServers.length; i += maxParallel) {
      const batch = enabledServers.slice(i, i + maxParallel)
      log(taskId, `部署批次 ${Math.floor(i / maxParallel) + 1}/${Math.ceil(enabledServers.length / maxParallel)}`)

      const batchResults = await Promise.all(
        batch.map(server => deployToServer(taskId, server, config))
      )
      task.results.push(...batchResults)
    }

    const successCount = task.results.filter(r => r.success).length
    log(taskId, `========== 部署完成 ==========`)
    log(taskId, `成功: ${successCount}/${task.results.length}`)

    task.status = successCount === task.results.length ? 'completed' : 'failed'
  })()
})

// 获取部署状态
app.get('/api/deploy/:taskId', (req, res) => {
  const { taskId } = req.params
  const task = deployTasks.get(taskId)

  if (!task) {
    return res.status(404).json({ error: '任务不存在' })
  }

  res.json(task)
})

// 健康检查
app.get('/api/health', (req, res) => {
  res.json({ status: 'ok' })
})

const PORT = process.env.PORT || 3001
app.listen(PORT, () => {
  console.log(`部署服务已启动: http://localhost:${PORT}`)
})
