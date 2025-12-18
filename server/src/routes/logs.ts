import { Router, Request, Response } from 'express'
import { storage } from '../lib/storage'

const router = Router()

// 全局日志存储
let globalLogs: any[] = []

/**
 * 获取日志
 */
router.get('/', (req: Request, res: Response) => {
  try {
    const limit = req.query.limit ? parseInt(req.query.limit as string) : undefined
    let logs = [...globalLogs]

    if (limit) {
      logs = logs.slice(-limit)
    }

    res.json(logs)
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    res.status(500).json({ error: message })
  }
})

/**
 * 清空日志
 */
router.delete('/', (req: Request, res: Response) => {
  try {
    globalLogs = []
    res.status(204).send()
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    res.status(500).json({ error: message })
  }
})

/**
 * 添加日志（内部使用）
 */
export function addLog(log: any) {
  globalLogs.push(log)
  // 只保留最近 10000 条日志
  if (globalLogs.length > 10000) {
    globalLogs = globalLogs.slice(-10000)
  }
}

export default router
