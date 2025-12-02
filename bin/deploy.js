#!/usr/bin/env node

/**
 * 批量部署工具 CLI 入口
 */

const path = require('path');
const fs = require('fs');
const DeploymentManager = require('../lib/deployment-manager');

// 解析命令行参数
const args = process.argv.slice(2);
const command = args[0] || 'deploy';
const configPath = args[1] || './deploy.config.js';

// 颜色输出
const colors = {
  reset: '\x1b[0m',
  bright: '\x1b[1m',
  red: '\x1b[31m',
  green: '\x1b[32m',
  yellow: '\x1b[33m',
  blue: '\x1b[34m'
};

function printHeader() {
  console.log(`
${colors.blue}${colors.bright}
╔════════════════════════════════════════╗
║     批量部署工具 (Batch Deploy Tool)    ║
║              v1.0.0                    ║
╚════════════════════════════════════════╝
${colors.reset}
  `);
}

function printUsage() {
  console.log(`
${colors.bright}用法:${colors.reset}
  node bin/deploy.js [命令] [配置文件]

${colors.bright}命令:${colors.reset}
  deploy      执行部署 (默认)
  validate    验证配置文件
  list        列出所有服务器
  help        显示帮助信息

${colors.bright}示例:${colors.reset}
  node bin/deploy.js deploy ./deploy.config.js
  node bin/deploy.js validate
  node bin/deploy.js list
  `);
}

async function loadConfig(configPath) {
  const fullPath = path.resolve(configPath);

  if (!fs.existsSync(fullPath)) {
    console.error(`${colors.red}✗ 配置文件不存在: ${fullPath}${colors.reset}`);
    process.exit(1);
  }

  try {
    delete require.cache[require.resolve(fullPath)];
    const config = require(fullPath);
    return config;
  } catch (err) {
    console.error(`${colors.red}✗ 配置文件加载失败: ${err.message}${colors.reset}`);
    process.exit(1);
  }
}

function validateConfig(config) {
  const errors = [];

  // 验证基本配置
  if (!config.app) errors.push('缺少 app 配置');
  if (!config.app?.name) errors.push('缺少 app.name');
  if (!config.app?.buildDir) errors.push('缺少 app.buildDir');
  if (!config.app?.deployDir) errors.push('缺少 app.deployDir');

  // 验证服务器配置
  if (!config.servers || config.servers.length === 0) {
    errors.push('缺少服务器配置');
  } else {
    config.servers.forEach((server, index) => {
      if (!server.host) errors.push(`服务器 ${index}: 缺少 host`);
      if (!server.username) errors.push(`服务器 ${index}: 缺少 username`);
      if (!server.password) {
        errors.push(`服务器 ${index}: 缺少 password`);
      }
    });
  }

  return errors;
}

function printValidationResult(errors) {
  if (errors.length === 0) {
    console.log(`${colors.green}✓ 配置文件验证通过${colors.reset}`);
    return true;
  } else {
    console.log(`${colors.red}✗ 配置文件验证失败:${colors.reset}`);
    errors.forEach(err => {
      console.log(`  ${colors.red}• ${err}${colors.reset}`);
    });
    return false;
  }
}

function listServers(config) {
  console.log(`\n${colors.bright}服务器列表:${colors.reset}\n`);

  const enabledServers = config.servers.filter(s => s.enabled !== false);
  const disabledServers = config.servers.filter(s => s.enabled === false);

  if (enabledServers.length > 0) {
    console.log(`${colors.green}已启用 (${enabledServers.length}):${colors.reset}`);
    enabledServers.forEach((server, index) => {
      console.log(`  ${index + 1}. ${server.name || server.id}`);
      console.log(`     Host: ${server.host}:${server.port || 22}`);
      console.log(`     User: ${server.username}`);
    });
  }

  if (disabledServers.length > 0) {
    console.log(`\n${colors.yellow}已禁用 (${disabledServers.length}):${colors.reset}`);
    disabledServers.forEach((server, index) => {
      console.log(`  ${index + 1}. ${server.name || server.id}`);
      console.log(`     Host: ${server.host}:${server.port || 22}`);
      console.log(`     User: ${server.username}`);
    });
  }

  console.log();
}

async function runDeploy(config) {
  try {
    const manager = new DeploymentManager(config);
    const results = await manager.deploy();

    // 保存日志
    const logPath = path.join(
      process.cwd(),
      `deployment-${new Date().toISOString().replace(/[:.]/g, '-')}.log`
    );
    manager.saveLog(logPath);

    // 检查是否有失败
    const hasFailures = results.some(r => !r.success);
    process.exit(hasFailures ? 1 : 0);

  } catch (err) {
    console.error(`${colors.red}✗ 部署失败: ${err.message}${colors.reset}`);
    process.exit(1);
  }
}

async function main() {
  printHeader();

  switch (command) {
    case 'help':
      printUsage();
      break;

    case 'validate': {
      const config = await loadConfig(configPath);
      console.log('🚀🚀 ~ main ~ config:', config)
      const errors = validateConfig(config);
      const isValid = printValidationResult(errors);
      process.exit(isValid ? 0 : 1);
      break;
    }

    case 'list': {
      const config = await loadConfig(configPath);
      const errors = validateConfig(config);
      if (!printValidationResult(errors)) {
        process.exit(1);
      }
      listServers(config);
      break;
    }

    case 'deploy': {
      const config = await loadConfig(configPath);
      const errors = validateConfig(config);
      if (!printValidationResult(errors)) {
        process.exit(1);
      }
      await runDeploy(config);
      break;
    }

    default:
      console.error(`${colors.red}✗ 未知命令: ${command}${colors.reset}`);
      printUsage();
      process.exit(1);
  }
}

main().catch(err => {
  console.error(`${colors.red}✗ 错误: ${err.message}${colors.reset}`);
  process.exit(1);
});
