export interface Server {
  id: string
  name: string
  host: string
  port: number
  username: string
  password: string
  enabled: boolean
}

export interface DeployTask {
  id: string
  status: 'running' | 'completed' | 'failed'
  results: any[]
  logs: any[]
  createdAt: Date
  completedAt?: Date
}

/**
 * 内存存储 - 所有数据保存在内存中
 */
export class Storage {
  private servers: Map<string, Server> = new Map()
  private deployTasks: Map<string, DeployTask> = new Map()

  // 服务器管理
  getServers(): Server[] {
    return Array.from(this.servers.values())
  }

  getServer(id: string): Server | undefined {
    return this.servers.get(id)
  }

  addServer(server: Server): Server {
    this.servers.set(server.id, server)
    return server
  }

  updateServer(id: string, updates: Partial<Server>): Server {
    const server = this.servers.get(id)
    if (!server) {
      throw new Error(`服务器不存在: ${id}`)
    }
    const updated = { ...server, ...updates }
    this.servers.set(id, updated)
    return updated
  }

  deleteServer(id: string): void {
    this.servers.delete(id)
  }

  // 部署任务管理
  createDeployTask(id: string): DeployTask {
    const task: DeployTask = {
      id,
      status: 'running',
      results: [],
      logs: [],
      createdAt: new Date()
    }
    this.deployTasks.set(id, task)
    return task
  }

  getDeployTask(id: string): DeployTask | undefined {
    return this.deployTasks.get(id)
  }

  updateDeployTask(id: string, updates: Partial<DeployTask>): DeployTask {
    const task = this.deployTasks.get(id)
    if (!task) {
      throw new Error(`部署任务不存在: ${id}`)
    }
    const updated = { ...task, ...updates }
    this.deployTasks.set(id, updated)
    return updated
  }

  addDeployLog(taskId: string, log: any): void {
    const task = this.deployTasks.get(taskId)
    if (task) {
      task.logs.push(log)
    }
  }

  addDeployResult(taskId: string, result: any): void {
    const task = this.deployTasks.get(taskId)
    if (task) {
      task.results.push(result)
    }
  }

  completeDeployTask(id: string, status: 'completed' | 'failed'): DeployTask {
    const task = this.deployTasks.get(id)
    if (!task) {
      throw new Error(`部署任务不存在: ${id}`)
    }
    task.status = status
    task.completedAt = new Date()
    return task
  }

  // 清空所有数据
  clear(): void {
    this.servers.clear()
    this.deployTasks.clear()
  }
}

// 全局存储实例
export const storage = new Storage()
