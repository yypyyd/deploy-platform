import cors from 'cors'
import express from 'express'
import fs from 'node:fs'
import fsp from 'node:fs/promises'
import path from 'node:path'
import { SSHClient } from './ssh-client.js'

const app = express()
const PORT = Number(process.env.PORT || 3001)
const projectRoot = process.cwd()
const distPath = path.join(projectRoot, 'dist')

app.use(cors())
app.use(express.json({ limit: '1mb' }))
app.use((err: unknown, req: express.Request, res: express.Response, next: express.NextFunction) => {
  if (err instanceof SyntaxError) {
    return res.status(400).json({ error: 'Invalid JSON request body' })
  }

  next(err)
})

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

interface DeployTask {
  status: 'running' | 'completed' | 'failed'
  logs: LogEntry[]
  results: DeployResult[]
}

interface ValidatedDeployConfig {
  config: DeployConfig
  buildDir: string
  deployDir: string
  backupDir: string
}

const deployTasks = new Map<string, DeployTask>()

function log(taskId: string, message: string, level: LogEntry['level'] = 'info', serverId: string | null = null) {
  const entry: LogEntry = {
    timestamp: new Date().toISOString(),
    level,
    message,
    serverId
  }
  deployTasks.get(taskId)?.logs.push(entry)
  console.log(`[${entry.timestamp}] ${level.toUpperCase()} ${serverId ? `[${serverId}]` : ''} ${message}`)
}

function shellQuote(value: string) {
  return `'${value.replace(/'/g, `'\\''`)}'`
}

function normalizeRemotePath(value: unknown, label: string) {
  if (typeof value !== 'string' || value.trim() === '') {
    throw new Error(`${label} cannot be empty`)
  }

  if (/[\0\r\n]/.test(value)) {
    throw new Error(`${label} contains invalid characters`)
  }

  const normalized = path.posix.normalize(value.trim().replace(/\\/g, '/'))
  if (!normalized.startsWith('/')) {
    throw new Error(`${label} must be an absolute Linux path`)
  }

  const dangerousPaths = new Set([
    '/',
    '/bin',
    '/boot',
    '/dev',
    '/etc',
    '/home',
    '/lib',
    '/lib64',
    '/opt',
    '/proc',
    '/root',
    '/run',
    '/sbin',
    '/sys',
    '/tmp',
    '/usr',
    '/var'
  ])
  if (dangerousPaths.has(normalized)) {
    throw new Error(`${label} is too broad or dangerous: ${normalized}`)
  }

  const depth = normalized.split('/').filter(Boolean).length
  if (depth < 2) {
    throw new Error(`${label} must point to an application directory, not a top-level system directory`)
  }

  return normalized
}

async function validateDeployConfig(config: DeployConfig): Promise<ValidatedDeployConfig> {
  if (!config?.app) {
    throw new Error('Missing deploy app config')
  }

  const buildDir = path.resolve(projectRoot, config.app.buildDir)
  const stat = await fsp.stat(buildDir).catch(() => null)
  if (!stat?.isDirectory()) {
    throw new Error(`Build directory does not exist: ${buildDir}`)
  }

  const deployDir = normalizeRemotePath(config.app.deployDir, 'Deploy directory')
  const backupDir = normalizeRemotePath(config.app.backupDir, 'Backup directory')
  if (backupDir === deployDir || backupDir.startsWith(`${deployDir}/`)) {
    throw new Error('Backup directory cannot be the deploy directory or a child of it')
  }

  const maxBackups = Number(config.app.maxBackups || 5)
  if (!Number.isInteger(maxBackups) || maxBackups < 1 || maxBackups > 100) {
    throw new Error('maxBackups must be an integer between 1 and 100')
  }

  const maxParallel = Number(config.concurrency?.maxParallel || 2)
  if (!Number.isInteger(maxParallel) || maxParallel < 1 || maxParallel > 20) {
    throw new Error('maxParallel must be an integer between 1 and 20')
  }

  return {
    config: {
      ...config,
      app: {
        ...config.app,
        maxBackups
      },
      concurrency: {
        ...config.concurrency,
        maxParallel,
        timeout: Number(config.concurrency?.timeout || 300000)
      }
    },
    buildDir,
    deployDir,
    backupDir
  }
}

function validateServers(servers: Server[]) {
  if (!Array.isArray(servers)) {
    throw new Error('servers must be an array')
  }

  const enabledServers = servers.filter((server) => server.enabled)
  if (enabledServers.length === 0) {
    throw new Error('No enabled servers')
  }

  enabledServers.forEach((server, index) => {
    if (!server.host || !server.username || !server.password) {
      throw new Error(`Server ${index + 1} is missing host, username, or password`)
    }

    const port = Number(server.port || 22)
    if (!Number.isInteger(port) || port < 1 || port > 65535) {
      throw new Error(`Server ${index + 1} has an invalid SSH port`)
    }
    server.port = port
  })

  return enabledServers
}

async function deployToServer(
  taskId: string,
  server: Server,
  deployConfig: ValidatedDeployConfig
): Promise<DeployResult> {
  const startTime = Date.now()
  const result: DeployResult = {
    serverId: server.id,
    name: server.name,
    success: false,
    error: null,
    duration: 0
  }

  const sshClient = new SSHClient({
    host: server.host,
    port: server.port,
    username: server.username,
    password: server.password
  })

  try {
    const { buildDir, deployDir, backupDir, config } = deployConfig
    const quotedDeployDir = shellQuote(deployDir)
    const quotedBackupDir = shellQuote(backupDir)
    const timestamp = new Date().toISOString().replace(/[:.]/g, '-')
    const backupPath = `${backupDir}/backup-${timestamp}`
    const quotedBackupPath = shellQuote(backupPath)

    log(taskId, `Starting deployment to ${server.name}`, 'info', server.id)
    log(taskId, `Connecting to ${server.host}:${server.port}`, 'info', server.id)
    await sshClient.connect()
    log(taskId, 'Connected', 'info', server.id)

    const checkResult = await sshClient.exec(`test -d ${quotedDeployDir} && echo exists || echo not_exists`)
    if (checkResult.stdout.includes('exists')) {
      log(taskId, `Creating backup: ${backupPath}`, 'info', server.id)
      await sshClient.exec(`mkdir -p ${quotedBackupPath} && cp -a ${quotedDeployDir}/. ${quotedBackupPath}/`)
      await sshClient.exec(`ls -dt ${quotedBackupDir}/backup-* 2>/dev/null | tail -n +${config.app.maxBackups + 1} | xargs -r rm -rf --`)
      log(taskId, 'Backup created', 'info', server.id)
    } else {
      log(taskId, 'Deploy directory does not exist, skipping backup', 'warn', server.id)
    }

    log(taskId, `Cleaning deploy directory: ${deployDir}`, 'info', server.id)
    await sshClient.exec(`mkdir -p ${quotedDeployDir}`)
    await sshClient.exec(`find ${quotedDeployDir} -mindepth 1 -maxdepth 1 -exec rm -rf -- {} +`)

    log(taskId, `Uploading files: ${buildDir} -> ${deployDir}`, 'info', server.id)
    await sshClient.uploadDir(buildDir, deployDir)

    result.success = true
    log(taskId, 'Deployment completed', 'info', server.id)
  } catch (err) {
    const error = err instanceof Error ? err.message : String(err)
    result.error = error
    log(taskId, `Deployment failed: ${error}`, 'error', server.id)
  } finally {
    sshClient.disconnect()
    result.duration = Date.now() - startTime
  }

  return result
}

app.get('/api/health', (req, res) => {
  res.json({ status: 'ok' })
})

app.post('/api/deploy', async (req, res) => {
  try {
    const enabledServers = validateServers(req.body?.servers)
    const deployConfig = await validateDeployConfig(req.body?.config)
    const taskId = Date.now().toString()

    deployTasks.set(taskId, {
      status: 'running',
      logs: [],
      results: []
    })

    res.json({ taskId, message: 'Deployment task started' })

    void (async () => {
      const task = deployTasks.get(taskId)!
      log(taskId, '========== Batch deployment started ==========')
      log(taskId, `Target servers: ${enabledServers.length}`)

      const maxParallel = deployConfig.config.concurrency.maxParallel
      for (let i = 0; i < enabledServers.length; i += maxParallel) {
        const batch = enabledServers.slice(i, i + maxParallel)
        log(taskId, `Deployment batch ${Math.floor(i / maxParallel) + 1}/${Math.ceil(enabledServers.length / maxParallel)}`)

        const batchResults = await Promise.all(batch.map((server) => deployToServer(taskId, server, deployConfig)))
        task.results.push(...batchResults)
      }

      const successCount = task.results.filter((result) => result.success).length
      log(taskId, '========== Batch deployment finished ==========')
      log(taskId, `Succeeded: ${successCount}/${task.results.length}`)
      task.status = successCount === task.results.length ? 'completed' : 'failed'
    })().catch((err) => {
      const task = deployTasks.get(taskId)
      if (task) {
        task.status = 'failed'
      }
      log(taskId, `Deployment task crashed: ${err instanceof Error ? err.message : String(err)}`, 'error')
    })
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : String(err) })
  }
})

app.get('/api/deploy/:taskId', (req, res) => {
  const task = deployTasks.get(req.params.taskId)
  if (!task) {
    return res.status(404).json({ error: 'Task not found' })
  }

  res.json(task)
})

if (fs.existsSync(path.join(distPath, 'index.html'))) {
  app.use(express.static(distPath))
  app.get(/^(?!\/api).*/, (req, res) => {
    res.sendFile(path.join(distPath, 'index.html'))
  })
}

app.listen(PORT, () => {
  console.log(`Deploy service started: http://localhost:${PORT}`)
})
