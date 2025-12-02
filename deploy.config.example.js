/**
 * 批量部署配置文件示例
 * 复制此文件为 deploy.config.js 并填入实际的服务器信息
 *
 * ⚠️ 重要: deploy.config.js 包含敏感信息，不要提交到 Git！
 */

module.exports = {
  // 应用配置（全局默认值）
  app: {
    name: 'MyApp',
    version: '1.0.0',
    buildDir: './dist',                    // 打包输出目录
    deployDir: '/opt/builder/dist',        // 默认部署目录
    backupDir: '/opt/builder/backup/dist', // 默认备份目录
    maxBackups: 5                          // 默认保留备份数
  },

  // 服务器配置
  servers: [
    {
      id: 'server1',
      name: 'Production Server 1',
      host: '192.168.x.x',                 // 替换为实际服务器 IP
      port: 22,
      username: 'your-username',           // 替换为实际用户名
      password: 'your-password',           // 替换为实际密码（建议使用环境变量）
      enabled: true
      // 可选：覆盖全局配置
      // deployDir: '/custom/path/dist',
      // backupDir: '/custom/path/backup',
      // maxBackups: 10
    },
    {
      id: 'server2',
      name: 'Production Server 2',
      host: '192.168.x.x',                 // 替换为实际服务器 IP
      port: 22,
      username: 'your-username',           // 替换为实际用户名
      password: 'your-password',           // 替换为实际密码（建议使用环境变量）
      enabled: true
    }
  ],

  // 并发配置
  concurrency: {
    maxParallel: 9,   // 最多同时部署9台服务器
    timeout: 300000   // 单个部署超时时间（毫秒）
  }

};

/**
 * 使用环境变量的推荐方式：
 *
 * 在 deploy.config.js 中使用环境变量替代硬编码密码：
 *
 * password: process.env.SSH_PASSWORD,
 *
 * 然后在运行部署时设置环境变量：
 *
 * Linux/Mac:
 *   export SSH_PASSWORD="your-password"
 *   node bin/deploy.js deploy
 *
 * Windows:
 *   set SSH_PASSWORD=your-password
 *   node bin/deploy.js deploy
 */
