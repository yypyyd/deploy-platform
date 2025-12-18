# 批量部署工具 - 后端服务

这是批量部署工具的 Express 后端服务，提供 REST API 接口用于服务器管理和部署执行。

## 技术栈

- **框架**: Express.js
- **编程语言**: TypeScript
- **SSH 客户端**: ssh2
- **开发工具**: tsx (TypeScript 执行器)

## 项目结构

```
server/
├── src/
│   ├── lib/                    # 核心业务逻辑
│   │   ├── ssh-client.ts       # SSH 客户端
│   │   ├── deployment-manager.ts # 部署管理器
│   │   └── storage.ts          # 内存存储
│   ├── routes/                 # API 路由
│   │   ├── servers.ts          # 服务器管理
│   │   ├── deploy.ts           # 部署执行
│   │   └── logs.ts             # 日志管理
│   └── index.ts                # 服务器入口
├── dist/                       # 编译输出
├── tsconfig.json               # TypeScript 配置
├── package.json                # 项目依赖
└── README.md                   # 本文件
```

## 安装和运行

### 前置要求
- Node.js >= 16.0.0
- pnpm >= 8.0.0

### 安装依赖

```bash
cd server
pnpm install
```

### 开发模式

```bash
pnpm run dev
```

服务器将在 `http://localhost:3000` 启动

### 生产构建

```bash
pnpm run build
pnpm run start
```

### 类型检查

```bash
pnpm run type-check
```

## API 文档

### 基础信息

- **基础 URL**: `http://localhost:3000`
- **请求格式**: JSON
- **响应格式**: JSON

### 健康检查

```
GET /health
```

响应:
```json
{
  "status": "ok"
}
```

## 服务器管理 API

### 获取所有服务器

```
GET /servers
```

响应:
```json
[
  {
    "id": "server-1",
    "name": "生产服务器1",
    "host": "192.168.1.100",
    "port": 22,
    "username": "root",
    "password": "password",
    "enabled": true
  }
]
```

### 获取单个服务器

```
GET /servers/:id
```

### 添加服务器

```
POST /servers
Content-Type: application/json

{
  "id": "server-1",
  "name": "生产服务器1",
  "host": "192.168.1.100",
  "port": 22,
  "username": "root",
  "password": "password",
  "enabled": true
}
```

响应: `201 Created`

### 更新服务器

```
PUT /servers/:id
Content-Type: application/json

{
  "name": "生产服务器1-更新",
  "enabled": false
}
```

### 删除服务器

```
DELETE /servers/:id
```

响应: `204 No Content`

## 部署管理 API

### 获取部署配置

```
GET /deploy/config
```

响应:
```json
{
  "buildDir": "/path/to/build",
  "deployDir": "/opt/app",
  "backupDir": "/opt/backup",
  "maxBackups": 5,
  "maxParallel": 2
}
```

### 更新部署配置

```
PUT /deploy/config
Content-Type: application/json

{
  "buildDir": "/path/to/build",
  "deployDir": "/opt/app",
  "backupDir": "/opt/backup",
  "maxBackups": 5,
  "maxParallel": 2
}
```

### 验证构建目录

```
POST /deploy/validate
Content-Type: application/json

{
  "buildDir": "/path/to/build"
}
```

响应:
```json
{
  "valid": true,
  "message": "✓ 构建目录验证通过: /path/to/build"
}
```

### 开始部署

```
POST /deploy/start
Content-Type: application/json

{
  "buildDir": "/path/to/build",
  "deployDir": "/opt/app",
  "backupDir": "/opt/backup",
  "maxBackups": 5,
  "maxParallel": 2
}
```

响应:
```json
{
  "taskId": "deploy-1702000000000"
}
```

### 获取部署状态

```
GET /deploy/status/:taskId
```

响应:
```json
{
  "status": "running|completed|failed",
  "results": [
    {
      "serverId": "server-1",
      "name": "生产服务器1",
      "success": true,
      "startTime": "2024-01-01T00:00:00.000Z",
      "endTime": "2024-01-01T00:05:00.000Z",
      "error": null,
      "steps": ["connected", "backup_created", "files_uploaded"],
      "duration": 300000
    }
  ],
  "logs": [
    {
      "timestamp": "2024-01-01T00:00:00.000Z",
      "level": "info",
      "message": "开始部署到服务器: 生产服务器1",
      "serverId": "server-1"
    }
  ]
}
```

## 日志管理 API

### 获取日志

```
GET /logs?limit=100
```

查询参数:
- `limit` (可选): 返回最近 N 条日志

响应:
```json
[
  {
    "timestamp": "2024-01-01T00:00:00.000Z",
    "level": "info",
    "message": "开始批量部署",
    "serverId": null
  }
]
```

### 清空日志

```
DELETE /logs
```

响应: `204 No Content`

## 核心模块说明

### SSHClient (ssh-client.ts)

处理与远程服务器的 SSH 连接和操作：

- `connect()` - 连接到服务器
- `exec(command)` - 执行远程命令
- `uploadFile(localPath, remotePath)` - 上传单个文件
- `uploadDir(localDir, remoteDir)` - 上传整个目录
- `disconnect()` - 断开连接

### DeploymentManager (deployment-manager.ts)

协调整个部署流程：

- `validateBuildDir()` - 验证构建目录
- `deployToServer(serverConfig)` - 部署到单个服务器
- `deployToMultipleServers(servers)` - 并发部署到多个服务器
- `deploy(servers)` - 执行完整部署流程

### Storage (storage.ts)

内存存储管理：

- 服务器配置存储
- 部署任务管理
- 日志存储

所有数据保存在内存中，服务器重启后会丢失。

## 部署流程

1. **验证构建目录** - 检查本地构建目录是否存在
2. **连接服务器** - 建立 SSH 连接
3. **创建备份** - 备份现有部署
4. **清理旧部署** - 删除旧的部署文件
5. **上传文件** - 将构建文件上传到服务器
6. **完成部署** - 断开连接，生成报告

## 错误处理

所有 API 错误响应格式：

```json
{
  "error": "错误信息"
}
```

HTTP 状态码：
- `200` - 成功
- `201` - 创建成功
- `204` - 删除成功
- `400` - 请求参数错误
- `404` - 资源不存在
- `500` - 服务器错误

## 环境变量

可选的环境变量：

```bash
PORT=3000              # 服务器端口，默认 3000
NODE_ENV=development   # 运行环境
```

## 开发指南

### 添加新的 API 端点

1. 在 `src/routes/` 中创建新的路由文件
2. 在 `src/index.ts` 中注册路由
3. 更新 API 文档

### 修改部署逻辑

编辑 `src/lib/deployment-manager.ts` 中的 `deployToServer()` 方法

### 添加新的存储功能

在 `src/lib/storage.ts` 中添加新的方法

## 许可证

MIT
