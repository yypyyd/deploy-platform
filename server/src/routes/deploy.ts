import { Router, Request, Response } from 'express'
import { storage } from '../lib/storage'
import { DeploymentManager, type DeployConfig } from '../lib/deployment-manager'
import * as path from 'path'
import * as fs from 'fs'

const router = Router()

// 存储当前的部署配置
let currentDeployConfig: DeployConfig = {
  buildDir: '',
  deployDir: '/opt/app',
  backupDir: '/opt/backup',
  maxBackups: 5,
  maxParallel: 2
}

/**
 * 获取部署配置
 */
router.get('/config', (req: Request, res: Response) => {
  try {
    res.json(currentDeployConfig)
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    res.status(500).json({ error: message })
  }
})

/**
 * 更新部署配置
 */
router.put('/config', (req: Request, res: Response) => {
  try {
    const { buildDir, deployDir, backupDir, maxBackups, maxParallel } = req.body

    if (buildDir !== undefined) currentDeployConfig.buildDir = buildDir
    if (deployDir !== undefined) currentDeployConfig.deployDir = deployDir
    if (backupDir !== undefined) currentDeployConfig.backupDir = backupDir
    if (maxBackups !== undefined) currentDeployConfig.maxBackups = maxBackups
    if (maxParallel !== undefined) currentDeployConfig.maxParallel = maxParallel

    res.json(currentDeployConfig)
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    res.status(500).json({ error: message })
  }
})

/**
 * 验证构建目录
 */
router.post('/validate', (req: Request, res: Response) => {
  try {
    const { buildDir } = req.body

    if (!buildDir) {
      return res.status(400).json({ error: '缺少 buildDir 参数' })
    }

    const manager = new DeploymentManager({
      ...currentDeployConfig,
      buildDir
    })

    const result = manager.validateBuildDir()
    res.json(result)
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    res.status(500).json({ error: message })
  }
})

/**
 * 开始部署
 */
router.post('/start', async (req: Request, res: Response) => {
  try {
    const { buildDir, deployDir, backupDir, maxBackups, maxParallel } = req.body

    // 更新配置
    const config: DeployConfig = {
      buildDir: buildDir || currentDeployConfig.buildDir,
      deployDir: deployDir || currentDeployConfig.deployDir,
      backupDir: backupDir || currentDeployConfig.backupDir,
      maxBackups: maxBackups || currentDeployConfig.maxBackups,
      maxParallel: maxParallel || currentDeployConfig.maxParallel
    }

    // 验证配置
    if (!config.buildDir) {
      return res.status(400).json({ error: '缺少构建目录' })
    }

    const validation = new DeploymentManager(config).validateBuildDir()
    if (!validation.valid) {
      return res.status(400).json({ error: validation.message })
    }

    // 获取启用的服务器
    const servers = storage.getServers().filter(s => s.enabled)
    if (servers.length === 0) {
      return res.status(400).json({ error: '没有启用的服务器' })
    }

    // 创建部署任务
    const taskId = `deploy-${Date.now()}`
    storage.createDeployTask(taskId)

    // 异步执行部署
    executeDeployAsync(taskId, config, servers)

    res.json({ taskId })
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    res.status(500).json({ error: message })
  }
})

/**
 * 获取部署状态
 */
router.get('/status/:taskId', (req: Request, res: Response) => {
  try {
    const task = storage.getDeployTask(req.params.taskId)
    if (!task) {
      return res.status(404).json({ error: '任务不存在' })
    }

    res.json({
      status: task.status,
      results: task.results,
      logs: task.logs
    })
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    res.status(500).json({ error: message })
  }
})

/**
 * 异步执行部署
 */
async function executeDeployAsync(
  taskId: string,
  config: DeployConfig,
  servers: any[]
) {
  try {
    const manager = new DeploymentManager(config)

    // 设置日志回调
    manager.setOnLog((entry) => {
      storage.addDeployLog(taskId, entry)
    })

    // 执行部署
    const results = await manager.deploy(servers)

    // 保存结果
    results.forEach(result => {
      storage.addDeployResult(taskId, result)
    })

    // 标记任务完成
    storage.completeDeployTask(taskId, 'completed')
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    console.error('部署失败:', message)
    storage.completeDeployTask(taskId, 'failed')
  }
}

export default router
