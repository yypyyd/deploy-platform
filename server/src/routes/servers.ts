import { Router, Request, Response } from 'express'
import { storage } from '../lib/storage'
import type { Server } from '../lib/storage'

const router = Router()

/**
 * 获取所有服务器
 */
router.get('/', (req: Request, res: Response) => {
  try {
    const servers = storage.getServers()
    res.json(servers)
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    res.status(500).json({ error: message })
  }
})

/**
 * 获取单个服务器
 */
router.get('/:id', (req: Request, res: Response) => {
  try {
    const server = storage.getServer(req.params.id)
    if (!server) {
      return res.status(404).json({ error: '服务器不存在' })
    }
    res.json(server)
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    res.status(500).json({ error: message })
  }
})

/**
 * 添加服务器
 */
router.post('/', (req: Request, res: Response) => {
  try {
    const { id, name, host, port, username, password, enabled } = req.body

    if (!id || !name || !host || !username || !password) {
      return res.status(400).json({ error: '缺少必要字段' })
    }

    const server: Server = {
      id,
      name,
      host,
      port: port || 22,
      username,
      password,
      enabled: enabled !== false
    }

    const created = storage.addServer(server)
    res.status(201).json(created)
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    res.status(500).json({ error: message })
  }
})

/**
 * 更新服务器
 */
router.put('/:id', (req: Request, res: Response) => {
  try {
    const { name, host, port, username, password, enabled } = req.body

    const updates: Partial<Server> = {}
    if (name !== undefined) updates.name = name
    if (host !== undefined) updates.host = host
    if (port !== undefined) updates.port = port
    if (username !== undefined) updates.username = username
    if (password !== undefined) updates.password = password
    if (enabled !== undefined) updates.enabled = enabled

    const updated = storage.updateServer(req.params.id, updates)
    res.json(updated)
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    res.status(500).json({ error: message })
  }
})

/**
 * 删除服务器
 */
router.delete('/:id', (req: Request, res: Response) => {
  try {
    storage.deleteServer(req.params.id)
    res.status(204).send()
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    res.status(500).json({ error: message })
  }
})

export default router
