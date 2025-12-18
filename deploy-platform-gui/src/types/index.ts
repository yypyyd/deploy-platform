export interface Server {
  id: string
  name: string
  host: string
  port: number
  username: string
  password: string
  enabled: boolean
}

export interface AppConfig {
  name: string
  buildDir: string
  deployDir: string
  backupDir: string
  maxBackups: number
}

export interface ConcurrencyConfig {
  maxParallel: number
  timeout: number
}

export interface DeployConfig {
  app: AppConfig
  concurrency: ConcurrencyConfig
}
