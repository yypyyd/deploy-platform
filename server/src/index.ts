import express from 'express'
import cors from 'cors'
import serversRouter from './routes/servers'
import deployRouter from './routes/deploy'
import logsRouter from './routes/logs'

const app = express()
const PORT = process.env.PORT || 3000

// 中间件
app.use(cors())
app.use(express.json())

// 请求日志中间件
app.use((req, res, next) => {
  console.log(`${new Date().toISOString()} ${req.method} ${req.path}`)
  next()
})

// 路由
app.use('/servers', serversRouter)
app.use('/deploy', deployRouter)
app.use('/logs', logsRouter)

// 健康检查
app.get('/health', (req, res) => {
  res.json({ status: 'ok' })
})

// 错误处理
app.use((err: any, req: express.Request, res: express.Response, next: express.NextFunction) => {
  console.error('Error:', err)
  res.status(500).json({ error: err.message || '服务器错误' })
})

// 启动服务器
app.listen(PORT, () => {
  console.log(`
╔════════════════════════════════════════╗
║   批量部署工具 - 后端服务已启动        ║
╠════════════════════════════════════════╣
║   服务器地址: http://localhost:${PORT}      ║
║   API 文档:                            ║
║   - GET    /health                    ║
║   - GET    /servers                   ║
║   - POST   /servers                   ║
║   - PUT    /servers/:id               ║
║   - DELETE /servers/:id               ║
║   - GET    /deploy/config             ║
║   - PUT    /deploy/config             ║
║   - POST   /deploy/validate           ║
║   - POST   /deploy/start              ║
║   - GET    /deploy/status/:taskId     ║
║   - GET    /logs                      ║
║   - DELETE /logs                      ║
╚════════════════════════════════════════╝
  `)
})

export default app
