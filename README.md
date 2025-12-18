# 批量部署工具 (Batch Deploy Tool)

一个完整的批量部署解决方案，包含 CLI 工具和现代化 GUI 界面，支持将打包好的文件一次性部署到多台服务器。

## 功能特性

- ✅ **多服务器部署** - 支持同时部署到多台服务器
- ✅ **并发控制** - 可配置并发部署数量，避免服务器过载
- ✅ **自动备份** - 部署前自动备份旧版本，支持快速回滚
- ✅ **SSH 密码认证** - 支持账号密码认证方式
- ✅ **目录上传** - 支持上传整个目录到服务器
- ✅ **详细日志** - 完整的部署日志记录和保存
- ✅ **配置验证** - 部署前验证配置文件完整性
- ✅ **现代化 GUI** - Vue3 + Element Plus 构建的用户界面
- ✅ **REST API** - Express 后端提供完整的 REST API
- ✅ **实时监控** - 实时显示部署进度和日志

## 项目结构

```
deploy-platform/
├── deploy-platform-gui/        # Vue3 + Vite 前端应用（推荐使用）
├── server/                     # Express 后端服务
├── lib/                        # 原有的 Node.js CLI 工具
└── README.md
```

## 安装

### 前置要求

- Node.js >= 16.0.0
- pnpm >= 8.0.0

[Node.js 下载](https://nodejs.org/)

### 安装 pnpm

```bash
npm install -g pnpm
```

## 快速开始 - GUI 版本（推荐）

### 1. 安装后端依赖

```bash
cd server
pnpm install
```

### 2. 启动后端服务

```bash
pnpm run dev
```

后端服务将在 `http://localhost:3000` 启动

### 3. 安装前端依赖（新终端）

```bash
cd deploy-platform-gui
pnpm install
```

### 4. 启动前端应用

```bash
pnpm run dev
```

前端应用将在 `http://localhost:5173` 启动

### 5. 访问应用

打开浏览器访问 `http://localhost:5173`

## 快速开始 - CLI 版本（原有工具）

### 1. 配置部署参数

编辑 `deploy.config.js` 文件，配置你的服务器信息和部署参数(**如果只看到`deploy.config.example.js`这个文件 ，请先复制它为`deploy.config.js`文件)**：

```javascript
module.exports = {
  app: {
    name: 'MyApp',
    buildDir: './dist',           // 本地打包目录（要部署的应用目录）
    deployDir: '/opt/myapp',      // 服务器部署目录
    backupDir: '/opt/myapp/backup' // 备份目录
  },
  servers: [
    {
      id: 'server-1',
      name: '生产服务器1',
      host: '192.168.1.100',
      port: 22,
      username: 'deploy',
      password: 'your-password',  // 使用账号密码认证
      enabled: true
    }
    // 添加更多服务器...
  ]
};
```
### 2. 添加dist文件(打包后的dist文件)

确保你的项目根目录下有一个`dist`文件，包含了要部署的文件(**自己要部署的项目,非本项目的包**)。

![](/public/dist.png)

### 3. 验证配置

```bash
npm run validate
```

### 4. 查看服务器列表

```bash
npm run list
```

### 5. 执行部署

```bash
npm run deploy
```

## 配置详解

### app 配置

| 参数 | 类型 | 必需 | 说明 |
|------|------|------|------|
| name | string | ✓ | 应用名称 |
| buildDir | string | ✓ | 本地打包输出目录 |
| deployDir | string | ✓ | 服务器上的部署目录 |
| backupDir | string | ✓ | 备份目录 |
| maxBackups | number | | 保留最多备份数（默认5） |

### servers 配置

| 参数 | 类型 | 必需 | 说明 |
|------|------|------|------|
| id | string | ✓ | 服务器唯一标识 |
| name | string | | 服务器名称 |
| host | string | ✓ | 服务器 IP 或域名 |
| port | number | | SSH 端口（默认22） |
| username | string | ✓ | SSH 用户名 |
| password | string | ✓ | SSH 密码 |
| enabled | boolean | | 是否启用（默认true） |

### 并发配置

```javascript
concurrency: {
  maxParallel: 2     // 最多同时部署的服务器数
}
```

## 使用示例

### 示例 1：基础部署

```javascript
// deploy.config.js
module.exports = {
  app: {
    name: 'WebApp',
    buildDir: './dist',
    deployDir: '/var/www/webapp',
    backupDir: '/var/www/webapp/backup'
  },
  servers: [
    {
      id: 'prod-1',
      name: '生产服务器',
      host: '10.0.0.1',
      username: 'deploy',
      password: 'your-password'
    }
  ]
};
```

### 示例 2：多服务器并发部署

```javascript
module.exports = {
  app: {
    name: 'API',
    buildDir: './build',
    deployDir: '/opt/api',
    backupDir: '/opt/api/backup'
  },
  servers: [
    {
      id: 'api-1',
      name: 'API 服务器 1',
      host: '10.0.1.1',
      username: 'deploy',
      password: 'your-password'
    },
    {
      id: 'api-2',
      name: 'API 服务器 2',
      host: '10.0.1.2',
      username: 'deploy',
      password: 'your-password'
    }
  ],
  concurrency: {
    maxParallel: 2
  }
};
```

## CLI 命令

### deploy - 执行部署

```bash
npm run deploy
# 或
node bin/deploy.js deploy [配置文件路径]
```

### validate - 验证配置

```bash
npm run validate
# 或
node bin/deploy.js validate [配置文件路径]
```

### list - 列出服务器

```bash
npm run list
# 或
node bin/deploy.js list [配置文件路径]
```

### help - 显示帮助

```bash
node bin/deploy.js help
```

## 部署流程

```
┌─────────────────────────────────────────────────────────────┐
│                    开始批量部署                              │
└─────────────────────────────────────────────────────────────┘
                            ↓
┌─────────────────────────────────────────────────────────────┐
│  1. 验证构建目录                                             │
└─────────────────────────────────────────────────────────────┘
                            ↓
┌─────────────────────────────────────────────────────────────┐
│  2. 并发部署到多个服务器                                     │
│     ┌──────────────────────────────────────────────────┐   │
│     │ 对每个服务器执行:                                 │   │
│     │ a) 连接 SSH                                       │   │
│     │ b) 创建备份                                       │   │
│     │ c) 清理旧部署                                     │   │
│     │ d) 上传文件                                       │   │
│     └──────────────────────────────────────────────────┘   │
└─────────────────────────────────────────────────────────────┘
                            ↓
┌─────────────────────────────────────────────────────────────┐
│  3. 生成部署报告                                             │
└─────────────────────────────────────────────────────────────┘
                            ↓
┌─────────────────────────────────────────────────────────────┐
│                    部署完成                                  │
└─────────────────────────────────────────────────────────────┘
```

## 日志

部署完成后，会自动生成日志文件：

```
deployment-2024-01-15T10-30-45-123Z.log
```

日志包含所有部署步骤的详细信息，便于问题排查。

## 备份和回滚

### 自动备份

部署前会自动创建备份：

```
/opt/myapp/backup/
├── backup-2024-01-15T10-30-45-123Z/
├── backup-2024-01-15T09-15-30-456Z/
└── ...
```

### 手动回滚

如果需要回滚到之前的版本：

```bash
# 连接到服务器
ssh deploy@192.168.1.100

# 查看备份
ls -la /opt/myapp/backup/

# 恢复备份
cp -r /opt/myapp/backup/backup-2024-01-15T10-30-45-123Z/* /opt/myapp/

# 重启应用
systemctl restart myapp
```

## 故障排查

### 问题 1：SSH 连接失败

**症状**: `连接失败` 或 `认证失败`

**解决方案**:
- 检查服务器地址和端口是否正确
- 验证用户名和密码是否正确
- 确认服务器是否允许密码认证
- 检查防火墙是否允许 SSH 连接

### 问题 2：文件上传失败

**症状**: `上传失败` 或 `权限拒绝`

**解决方案**:
- 确认部署目录存在且有写入权限
- 检查磁盘空间是否充足
- 验证 SFTP 是否在服务器上启用

### 问题 3：部署后命令失败

**症状**: `命令失败` 或 `找不到命令`

**解决方案**:
- 检查命令是否在服务器上存在
- 确认命令的完整路径
- 验证部署用户是否有执行权限
- 检查环境变量是否正确设置

## 安全建议

1. **密码管理**
   - 使用强密码
   - 定期更换密码
   - 不要在配置文件中存储明文密码，建议使用环境变量

2. **配置文件安全**
   - 不要将配置文件提交到版本控制系统（已添加到 .gitignore）
   - 使用环境变量或密钥管理系统存储敏感信息
   - 限制配置文件的访问权限

3. **部署用户权限**
   - 使用专用的部署用户账户
   - 限制部署用户的权限范围
   - 定期审计部署日志

4. **网络安全**
   - 使用 VPN 或堡垒机访问生产服务器
   - 配置防火墙规则限制 SSH 访问
   - 定期检查服务器日志

## 常见问题

**Q: 如何实现灰度部署?**
A: 可以通过 `enabled` 字段控制服务器启用状态，分批部署。

**Q: 可以部署到多个不同的应用吗?**
A: 可以，创建多个配置文件（如 `deploy.app1.js`, `deploy.app2.js`），然后分别执行。

## 许可证

MIT

## 贡献

欢迎提交 Issue 和 Pull Request！

## 支持

如有问题，请查看日志文件或联系技术支持。
