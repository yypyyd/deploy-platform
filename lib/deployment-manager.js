/**
 * 部署管理器 - 协调整个部署流程
 */

const SSHClient = require('./ssh-client');
const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');

class DeploymentManager {
  constructor(config) {
    this.config = config;
    this.deploymentLog = [];
    this.results = {};
  }

  /**
   * 记录日志
   */
  log(message, level = 'info', serverId = null) {
    const timestamp = new Date().toISOString();
    const logEntry = {
      timestamp,
      level,
      message,
      serverId
    };
    this.deploymentLog.push(logEntry);

    const prefix = serverId ? `[${serverId}]` : '';
    const levelStr = level.toUpperCase().padEnd(7);
    console.log(`${timestamp} ${levelStr} ${prefix} ${message}`);
  }


  /**
   * 验证构建目录
   */
  validateBuildDir() {
    const buildDir = path.resolve(this.config.app.buildDir);
    if (!fs.existsSync(buildDir)) {
      this.log(`构建目录不存在: ${buildDir}`, 'error');
      return false;
    }
    this.log(`✓ 构建目录验证通过: ${buildDir}`);
    return true;
  }

  /**
   * 创建备份
   */
  async createBackup(sshClient, serverId) {
    try {
      const deployDir = this.config.app.deployDir;
      const backupDir = this.config.app.backupDir;
      const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
      const backupPath = `${backupDir}/backup-${timestamp}`;

      this.log(`创建备份: ${backupPath}`, 'info', serverId);

      // 检查部署目录是否存在
      const checkResult = await sshClient.exec(`test -d ${deployDir} && echo "exists" || echo "not_exists"`);

      if (checkResult.stdout.includes('not_exists')) {
        this.log(`部署目录不存在，跳过备份`, 'info', serverId);
        return true;
      }

      // 创建备份目录
      await sshClient.exec(`mkdir -p ${backupDir}`);

      // 创建备份
      await sshClient.exec(`cp -r ${deployDir} ${backupPath}`);

      this.log(`✓ 备份创建成功`, 'info', serverId);

      // 清理旧备份
      await this.cleanOldBackups(sshClient, serverId);

      return true;
    } catch (err) {
      this.log(`✗ 备份失败: ${err.message}`, 'error', serverId);
      return false;
    }
  }

  /**
   * 清理旧备份
   */
  async cleanOldBackups(sshClient, serverId) {
    try {
      const backupDir = this.config.app.backupDir;
      const maxBackups = this.config.app.maxBackups || 5;

      const result = await sshClient.exec(
        `ls -t ${backupDir} | tail -n +${maxBackups + 1} | xargs -r rm -rf`
      );

      if (result.success) {
        this.log(`✓ 清理旧备份完成`, 'info', serverId);
      }
    } catch (err) {
      this.log(`清理旧备份失败: ${err.message}`, 'warn', serverId);
    }
  }

  /**
   * 部署到单个服务器
   */
  async deployToServer(serverConfig) {
    const serverId = serverConfig.id;
    this.log(`开始部署到服务器: ${serverConfig.name}`, 'info', serverId);

    const result = {
      serverId,
      name: serverConfig.name,
      success: false,
      startTime: new Date(),
      endTime: null,
      error: null,
      steps: []
    };

    try {
      const sshClient = new SSHClient(serverConfig);

      // 连接
      this.log(`连接到 ${serverConfig.host}:${serverConfig.port}...`, 'info', serverId);
      await sshClient.connect();
      this.log(`✓ 连接成功`, 'info', serverId);
      result.steps.push('connected');

      // 创建备份
      const backupSuccess = await this.createBackup(sshClient, serverId);
      if (!backupSuccess) {
        throw new Error('备份失败');
      }
      result.steps.push('backup_created');

      // 清理旧部署
      this.log(`清理旧部署...`, 'info', serverId);
      await sshClient.exec(`rm -rf ${this.config.app.deployDir}/*`);
      result.steps.push('old_deployment_cleaned');

      // 确保部署目录存在
      this.log(`确保部署目录存在: ${this.config.app.deployDir}`, 'info', serverId);
      const mkdirResult = await sshClient.exec(`mkdir -p ${this.config.app.deployDir}`);
      if (!mkdirResult.success) {
        throw new Error(`创建部署目录失败: ${mkdirResult.stderr}`);
      }

      // 上传文件
      this.log(`上传文件到 ${this.config.app.deployDir}...`, 'info', serverId);
      try {
        await sshClient.uploadDir(
          path.resolve(this.config.app.buildDir),
          this.config.app.deployDir
        );
        this.log(`✓ 文件上传完成`, 'info', serverId);
        result.steps.push('files_uploaded');
      } catch (uploadErr) {
        throw new Error(`文件上传失败: ${uploadErr.message}`);
      }


      sshClient.disconnect();
      result.success = true;
      this.log(`✓ 部署完成`, 'info', serverId);

    } catch (err) {
      result.error = err.message;
      this.log(`✗ 部署失败: ${err.message}`, 'error', serverId);
    }

    result.endTime = new Date();
    result.duration = result.endTime - result.startTime;
    return result;
  }


  /**
   * 并发部署到多个服务器
   */
  async deployToMultipleServers() {
    const enabledServers = this.config.servers.filter(s => s.enabled !== false);

    if (enabledServers.length === 0) {
      this.log('没有启用的服务器', 'warn');
      return [];
    }

    this.log(`准备部署到 ${enabledServers.length} 台服务器`);

    const maxParallel = this.config.concurrency?.maxParallel || 2;
    const deploymentResults = [];

    // 分批部署
    for (let i = 0; i < enabledServers.length; i += maxParallel) {
      const batch = enabledServers.slice(i, i + maxParallel);
      this.log(`部署批次 ${Math.floor(i / maxParallel) + 1}/${Math.ceil(enabledServers.length / maxParallel)}`);

      const batchPromises = batch.map(server => this.deployToServer(server));
      const batchResults = await Promise.all(batchPromises);
      deploymentResults.push(...batchResults);
    }

    return deploymentResults;
  }

  /**
   * 执行完整部署流程
   */
  async deploy() {
    const startTime = new Date();
    this.log('========== 开始批量部署 ==========');

    try {
      // 1. 验证构建目录
      if (!this.validateBuildDir()) {
        throw new Error('构建目录验证失败');
      }

      // 2. 部署到多个服务器
      const deploymentResults = await this.deployToMultipleServers();

      // 3. 生成报告
      this.generateReport(deploymentResults, startTime);

      return deploymentResults;

    } catch (err) {
      this.log(`✗ 部署失败: ${err.message}`, 'error');
      throw err;
    }
  }

  /**
   * 生成部署报告
   */
  generateReport(results, startTime) {
    const endTime = new Date();
    const totalDuration = endTime - startTime;
    const successCount = results.filter(r => r.success).length;
    const failureCount = results.filter(r => !r.success).length;

    this.log('========== 部署报告 ==========');
    this.log(`总耗时: ${(totalDuration / 1000).toFixed(2)}s`);
    this.log(`成功: ${successCount}/${results.length}`);
    this.log(`失败: ${failureCount}/${results.length}`);

    results.forEach(result => {
      const status = result.success ? '✓' : '✗';
      const duration = (result.duration / 1000).toFixed(2);
      this.log(`${status} ${result.name} (${duration}s)`);
      if (result.error) {
        this.log(`  错误: ${result.error}`, 'error');
      }
    });

    this.log('========== 部署完成 ==========');
  }


  /**
   * 获取部署日志
   */
  getLog() {
    return this.deploymentLog;
  }

  /**
   * 保存日志到文件
   */
  saveLog(filePath) {
    const logContent = this.deploymentLog
      .map(entry => `${entry.timestamp} [${entry.level.toUpperCase()}] ${entry.serverId || 'SYSTEM'}: ${entry.message}`)
      .join('\n');

    fs.writeFileSync(filePath, logContent);
    this.log(`日志已保存到: ${filePath}`);
  }
}

module.exports = DeploymentManager;
