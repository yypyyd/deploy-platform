import type { Server, DeployConfig } from '../types'

const SERVERS_KEY = 'deploy-platform-servers'
const CONFIG_KEY = 'deploy-platform-config'

const defaultConfig: DeployConfig = {
  app: {
    name: 'MyApp',
    buildDir: './dist',
    deployDir: '/opt/app/dist',
    backupDir: '/opt/app/backup',
    maxBackups: 5
  },
  concurrency: {
    maxParallel: 2,
    timeout: 300000
  }
}

export function getServers(): Server[] {
  const data = localStorage.getItem(SERVERS_KEY)
  return data ? JSON.parse(data) : []
}

export function saveServers(servers: Server[]): void {
  localStorage.setItem(SERVERS_KEY, JSON.stringify(servers))
}

export function getConfig(): DeployConfig {
  const data = localStorage.getItem(CONFIG_KEY)
  return data ? JSON.parse(data) : defaultConfig
}

export function saveConfig(config: DeployConfig): void {
  localStorage.setItem(CONFIG_KEY, JSON.stringify(config))
}
