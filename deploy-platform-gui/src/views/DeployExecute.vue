<template>
  <div class="deploy-execute">
    <h2>执行部署</h2>

    <el-card class="config-summary">
      <template #header>
        <span>当前配置</span>
      </template>
      <el-descriptions :column="2" border>
        <el-descriptions-item label="应用名称">{{ config.app.name }}</el-descriptions-item>
        <el-descriptions-item label="构建目录">{{ config.app.buildDir }}</el-descriptions-item>
        <el-descriptions-item label="部署目录">{{ config.app.deployDir }}</el-descriptions-item>
        <el-descriptions-item label="备份目录">{{ config.app.backupDir }}</el-descriptions-item>
        <el-descriptions-item label="最大并发">{{ config.concurrency.maxParallel }}</el-descriptions-item>
        <el-descriptions-item label="启用服务器">{{ enabledServers.length }} 台</el-descriptions-item>
      </el-descriptions>
    </el-card>

    <el-card class="server-list">
      <template #header>
        <span>目标服务器</span>
      </template>
      <el-table :data="enabledServers" stripe>
        <el-table-column prop="name" label="名称" />
        <el-table-column prop="host" label="主机" />
        <el-table-column prop="port" label="端口" width="80" />
        <el-table-column prop="username" label="用户名" />
      </el-table>
      <el-empty v-if="enabledServers.length === 0" description="没有启用的服务器，请先在服务器管理中添加并启用服务器" />
    </el-card>

    <div class="actions">
      <el-button
        type="primary"
        size="large"
        :loading="deploying"
        :disabled="enabledServers.length === 0"
        @click="handleDeploy"
      >
        <el-icon v-if="!deploying"><Upload /></el-icon>
        {{ deploying ? '部署中...' : '开始部署' }}
      </el-button>
      <el-button size="large" @click="handleExportConfig">
        <el-icon><Download /></el-icon>
        导出配置
      </el-button>
    </div>

    <!-- 部署日志 -->
    <el-card v-if="logs.length > 0" class="log-card">
      <template #header>
        <div class="log-header">
          <span>部署日志</span>
          <el-tag :type="statusType">{{ statusText }}</el-tag>
        </div>
      </template>
      <div class="log-container" ref="logContainer">
        <div
          v-for="(log, index) in logs"
          :key="index"
          :class="['log-item', `log-${log.level}`]"
        >
          <span class="log-time">{{ formatTime(log.timestamp) }}</span>
          <span v-if="log.serverId" class="log-server">[{{ log.serverId }}]</span>
          <span class="log-message">{{ log.message }}</span>
        </div>
      </div>
    </el-card>

    <!-- 部署结果 -->
    <el-card v-if="results.length > 0" class="result-card">
      <template #header>
        <span>部署结果</span>
      </template>
      <el-table :data="results" stripe>
        <el-table-column prop="name" label="服务器" />
        <el-table-column label="状态" width="100">
          <template #default="{ row }">
            <el-tag :type="row.success ? 'success' : 'danger'">
              {{ row.success ? '成功' : '失败' }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="耗时" width="100">
          <template #default="{ row }">
            {{ (row.duration / 1000).toFixed(2) }}s
          </template>
        </el-table-column>
        <el-table-column prop="error" label="错误信息">
          <template #default="{ row }">
            <span class="error-text">{{ row.error || '-' }}</span>
          </template>
        </el-table-column>
      </el-table>
    </el-card>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, onMounted, nextTick, onUnmounted } from 'vue'
import { Upload, Download } from '@element-plus/icons-vue'
import { ElMessage } from 'element-plus'
import type { Server, DeployConfig } from '../types'
import { getServers, getConfig } from '../utils/storage'

const API_BASE = 'http://localhost:3001/api'

interface LogEntry {
  timestamp: string
  level: 'info' | 'warn' | 'error'
  message: string
  serverId: string | null
}

interface DeployResult {
  serverId: string
  name: string
  success: boolean
  error: string | null
  duration: number
}

const servers = ref<Server[]>([])
const config = ref<DeployConfig>(getConfig())
const deploying = ref(false)
const logs = ref<LogEntry[]>([])
const results = ref<DeployResult[]>([])
const taskStatus = ref<'running' | 'completed' | 'failed' | ''>('')
const logContainer = ref<HTMLElement | null>(null)
let pollTimer: number | null = null

const enabledServers = computed(() => servers.value.filter(s => s.enabled))

const statusType = computed(() => {
  if (taskStatus.value === 'completed') return 'success'
  if (taskStatus.value === 'failed') return 'danger'
  return 'info'
})

const statusText = computed(() => {
  if (taskStatus.value === 'completed') return '部署完成'
  if (taskStatus.value === 'failed') return '部署失败'
  if (taskStatus.value === 'running') return '部署中'
  return ''
})

onMounted(() => {
  servers.value = getServers()
  config.value = getConfig()
})

onUnmounted(() => {
  if (pollTimer) {
    clearInterval(pollTimer)
  }
})

function formatTime(timestamp: string) {
  return new Date(timestamp).toLocaleTimeString()
}

async function scrollToBottom() {
  await nextTick()
  if (logContainer.value) {
    logContainer.value.scrollTop = logContainer.value.scrollHeight
  }
}

async function handleDeploy() {
  logs.value = []
  results.value = []
  taskStatus.value = 'running'
  deploying.value = true

  try {
    const response = await fetch(`${API_BASE}/deploy`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        servers: enabledServers.value,
        config: config.value
      })
    })

    if (!response.ok) {
      const error = await response.json()
      throw new Error(error.error || '部署请求失败')
    }

    const { taskId } = await response.json()
    ElMessage.success('部署任务已启动')

    // 轮询获取状态
    pollTimer = window.setInterval(async () => {
      try {
        const statusRes = await fetch(`${API_BASE}/deploy/${taskId}`)
        const task = await statusRes.json()

        logs.value = task.logs
        results.value = task.results
        taskStatus.value = task.status
        scrollToBottom()

        if (task.status !== 'running') {
          if (pollTimer) clearInterval(pollTimer)
          deploying.value = false

          if (task.status === 'completed') {
            ElMessage.success('部署完成')
          } else {
            ElMessage.error('部署失败')
          }
        }
      } catch (err) {
        console.error('获取状态失败:', err)
      }
    }, 1000)
  } catch (err) {
    const error = err instanceof Error ? err.message : String(err)
    ElMessage.error(error)
    deploying.value = false
    taskStatus.value = 'failed'
  }
}

function handleExportConfig() {
  const exportData = {
    app: config.value.app,
    servers: enabledServers.value.map(s => ({
      id: s.id,
      name: s.name,
      host: s.host,
      port: s.port,
      username: s.username,
      password: s.password,
      enabled: s.enabled
    })),
    concurrency: config.value.concurrency
  }

  const content = `module.exports = ${JSON.stringify(exportData, null, 2)};`
  const blob = new Blob([content], { type: 'text/javascript' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = 'deploy.config.js'
  a.click()
  URL.revokeObjectURL(url)

  ElMessage.success('配置已导出')
}
</script>

<style scoped>
.deploy-execute {
  padding: 20px;
}
.deploy-execute h2 {
  margin-bottom: 20px;
}
.config-summary,
.server-list,
.log-card,
.result-card {
  margin-bottom: 20px;
}
.actions {
  display: flex;
  gap: 12px;
  margin-bottom: 20px;
}
.log-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
}
.log-container {
  max-height: 400px;
  overflow-y: auto;
  font-family: monospace;
  font-size: 13px;
  background: #1e1e1e;
  padding: 12px;
  border-radius: 4px;
}
.log-item {
  padding: 2px 0;
  color: #d4d4d4;
}
.log-info {
  color: #d4d4d4;
}
.log-warn {
  color: #dcdcaa;
}
.log-error {
  color: #f48771;
}
.log-time {
  color: #6a9955;
  margin-right: 8px;
}
.log-server {
  color: #569cd6;
  margin-right: 8px;
}
.error-text {
  color: #f56c6c;
}
</style>
