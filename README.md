# Deploy Platform

一个用于批量部署前端构建产物的单页控制台。页面内可维护部署参数、服务器列表，并执行部署任务查看实时日志。

## 环境要求

- Node.js >= 16
- pnpm >= 8

安装 pnpm：

```bash
npm install -g pnpm
```

## 本地开发

安装依赖：

```bash
pnpm install
```

启动开发服务：

```bash
pnpm run dev
```

访问地址：

- 页面：`http://localhost:5173`
- API 健康检查：`http://localhost:5173/api/health`

开发模式下，Vite 会把 `/api` 代理到本地后端服务。

## 生产运行

构建前端和后端：

```bash
pnpm run build
```

启动生产服务：

```bash
pnpm run start
```

访问地址：

- 页面：`http://localhost:3001`
- API 健康检查：`http://localhost:3001/api/health`

## 使用方式

1. 填写部署参数：应用名称、构建目录、部署目录、备份目录、备份数量、并发数和超时时间。
2. 在服务器管理区域添加目标服务器，并启用需要部署的服务器。
3. 点击“保存配置”保存当前部署参数。
4. 点击“开始部署”执行部署，并在页面下方查看日志和结果。

导入/导出配置会包含部署参数和服务器列表。服务器密码在页面表格中会脱敏显示。

## 部署安全

后端会校验远程部署目录和备份目录，禁止使用 `/`、`/root`、`/home`、`/var`、`/opt` 等系统级目录作为目标路径。建议使用应用级目录，例如：

```text
/opt/my-app/dist
/opt/my-app/backups
```

## 常用命令

```bash
pnpm run dev      # 开发模式，同时启动前端和后端
pnpm run server   # 只启动后端
pnpm run client   # 只启动前端
pnpm run build    # 构建前端和后端
pnpm run start    # 启动生产服务
pnpm run preview  # 预览前端构建结果
```

## 项目结构

```text
deploy-platform/
├── server/                 # Express API 和部署服务
├── src/                    # Vue 单页控制台
├── public/                 # 静态资源
├── dist/                   # 前端构建产物
├── dist-server/            # 后端构建产物
├── package.json
└── README.md
```

`dist/` 和 `dist-server/` 是构建产物，不需要手动维护。
