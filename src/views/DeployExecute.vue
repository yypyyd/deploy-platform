<template>
  <div class="deploy-console">
    <div class="page-header">
      <h1>部署平台</h1>
      <div class="header-actions">
        <el-button @click="triggerImportConfig">
          <el-icon><UploadFilled /></el-icon>
          导入配置
        </el-button>
        <el-button @click="handleExportConfig">
          <el-icon><Download /></el-icon>
          导出配置
        </el-button>
      </div>
    </div>

    <div class="top-grid">
      <el-card class="section-card">
        <template #header>
          <span>部署参数</span>
        </template>

        <el-form :model="config" label-width="112px" class="config-form">
          <el-form-item label="应用名称">
            <el-input v-model="config.app.name" placeholder="请输入应用名称" />
          </el-form-item>
          <el-form-item label="构建目录">
            <el-input v-model="config.app.buildDir" placeholder="本地构建目录路径" />
          </el-form-item>
          <el-form-item label="部署目录">
            <el-input v-model="config.app.deployDir" placeholder="服务器部署目录路径" />
          </el-form-item>
          <el-form-item label="备份目录">
            <el-input v-model="config.app.backupDir" placeholder="服务器备份目录路径" />
          </el-form-item>

          <div class="form-row">
            <el-form-item label="最大备份数">
              <el-input-number v-model="config.app.maxBackups" :min="1" :max="20" />
            </el-form-item>
            <el-form-item label="最大并发数">
              <el-input-number v-model="config.concurrency.maxParallel" :min="1" :max="9" />
            </el-form-item>
          </div>

          <el-form-item label="超时时间(ms)">
            <el-input-number v-model="config.concurrency.timeout" :min="30000" :max="600000" :step="10000" />
          </el-form-item>

          <el-form-item>
            <el-button type="primary" @click="handleSaveConfig">保存配置</el-button>
            <el-button @click="handleResetConfig">恢复已保存</el-button>
          </el-form-item>
        </el-form>
      </el-card>

      <el-card class="section-card run-card">
        <template #header>
          <span>执行确认</span>
        </template>

        <el-descriptions :column="1" border>
          <el-descriptions-item label="应用名称">{{ config.app.name || '-' }}</el-descriptions-item>
          <el-descriptions-item label="构建目录">{{ config.app.buildDir || '-' }}</el-descriptions-item>
          <el-descriptions-item label="部署目录">{{ config.app.deployDir || '-' }}</el-descriptions-item>
          <el-descriptions-item label="备份目录">{{ config.app.backupDir || '-' }}</el-descriptions-item>
          <el-descriptions-item label="目标服务器">{{ enabledServers.length }} 台</el-descriptions-item>
          <el-descriptions-item label="最大并发">{{ config.concurrency.maxParallel }}</el-descriptions-item>
        </el-descriptions>

        <el-button
          class="deploy-button"
          type="primary"
          size="large"
          :loading="deploying"
          :disabled="enabledServers.length === 0"
          @click="handleDeploy"
        >
          <el-icon v-if="!deploying"><Upload /></el-icon>
          {{ deploying ? '部署中...' : '开始部署' }}
        </el-button>
      </el-card>
    </div>

    <el-card class="section-card">
      <template #header>
        <div class="card-header">
          <span>服务器管理</span>
          <div class="server-actions">
            <el-tag>{{ enabledServers.length }} / {{ servers.length }} 台启用</el-tag>
            <el-button type="primary" @click="handleAddServer">
              <el-icon><Plus /></el-icon>
              添加服务器
            </el-button>
          </div>
        </div>
      </template>

      <el-table :data="servers" stripe style="width: 100%">
        <el-table-column prop="name" label="名称" min-width="140" />
        <el-table-column prop="host" label="主机" min-width="160" />
        <el-table-column prop="port" label="端口" width="90" />
        <el-table-column prop="username" label="用户名" min-width="120" />
        <el-table-column label="密码" width="120">
          <template #default="{ row }">
            {{ row.password ? '******' : '-' }}
          </template>
        </el-table-column>
        <el-table-column label="状态" width="100">
          <template #default="{ row }">
            <el-switch v-model="row.enabled" @change="handleToggleServer(row)" />
          </template>
        </el-table-column>
        <el-table-column label="操作" width="170">
          <template #default="{ row }">
            <el-button size="small" @click="handleEditServer(row)">
              <el-icon><Edit /></el-icon>
              编辑
            </el-button>
            <el-button size="small" type="danger" @click="handleDeleteServer(row)">
              <el-icon><Delete /></el-icon>
              删除
            </el-button>
          </template>
        </el-table-column>
      </el-table>
      <el-empty v-if="servers.length === 0" description="暂无服务器配置" />
    </el-card>

    <el-card v-if="logs.length > 0" class="section-card">
      <template #header>
        <div class="card-header">
          <span>部署日志</span>
          <el-tag :type="statusType">{{ statusText }}</el-tag>
        </div>
      </template>
      <div ref="logContainer" class="log-container">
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

    <el-card v-if="results.length > 0" class="section-card">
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

    <el-dialog v-model="serverDialogVisible" :title="isEditingServer ? '编辑服务器' : '添加服务器'" width="520px">
      <el-form :model="serverForm" label-width="86px">
        <el-form-item label="名称">
          <el-input v-model="serverForm.name" placeholder="请输入服务器名称" />
        </el-form-item>
        <el-form-item label="主机">
          <el-input v-model="serverForm.host" placeholder="请输入主机地址" />
        </el-form-item>
        <el-form-item label="端口">
          <el-input-number v-model="serverForm.port" :min="1" :max="65535" />
        </el-form-item>
        <el-form-item label="用户名">
          <el-input v-model="serverForm.username" placeholder="请输入用户名" />
        </el-form-item>
        <el-form-item label="密码">
          <el-input v-model="serverForm.password" type="password" placeholder="请输入密码" show-password />
        </el-form-item>
        <el-form-item label="启用">
          <el-switch v-model="serverForm.enabled" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="serverDialogVisible = false">取消</el-button>
        <el-button type="primary" @click="handleSaveServer">保存</el-button>
      </template>
    </el-dialog>

    <input
      ref="importInput"
      class="import-input"
      type="file"
      hidden
      accept=".js,.json,application/json,text/javascript"
      @change="handleImportConfig"
    />

    <el-dialog v-model="previewVisible" title="导入配置预览" width="860px">
      <template v-if="importPreview">
        <el-alert
          title="导入后会覆盖当前部署配置和服务器列表，请确认下面的数据。"
          type="warning"
          show-icon
          :closable="false"
          class="preview-alert"
        />

        <el-descriptions :column="2" border class="preview-block">
          <el-descriptions-item label="应用名称">{{ importPreview.config.app.name }}</el-descriptions-item>
          <el-descriptions-item label="构建目录">{{ importPreview.config.app.buildDir }}</el-descriptions-item>
          <el-descriptions-item label="部署目录">{{ importPreview.config.app.deployDir }}</el-descriptions-item>
          <el-descriptions-item label="备份目录">{{ importPreview.config.app.backupDir }}</el-descriptions-item>
          <el-descriptions-item label="最大备份">{{ importPreview.config.app.maxBackups }}</el-descriptions-item>
          <el-descriptions-item label="最大并发">{{ importPreview.config.concurrency.maxParallel }}</el-descriptions-item>
          <el-descriptions-item label="超时时间">{{ importPreview.config.concurrency.timeout }} ms</el-descriptions-item>
          <el-descriptions-item label="服务器数量">{{ importPreview.servers.length }} 台</el-descriptions-item>
        </el-descriptions>

        <el-table :data="importPreview.servers" stripe max-height="260">
          <el-table-column prop="name" label="名称" min-width="140" />
          <el-table-column prop="host" label="主机" min-width="160" />
          <el-table-column prop="port" label="端口" width="90" />
          <el-table-column prop="username" label="用户名" min-width="120" />
          <el-table-column label="密码" width="120">
            <template #default="{ row }">
              {{ row.password ? '******' : '-' }}
            </template>
          </el-table-column>
          <el-table-column label="状态" width="100">
            <template #default="{ row }">
              <el-tag :type="row.enabled ? 'success' : 'info'">
                {{ row.enabled ? '启用' : '停用' }}
              </el-tag>
            </template>
          </el-table-column>
        </el-table>
      </template>

      <template #footer>
        <el-button @click="cancelImport">取消</el-button>
        <el-button type="primary" @click="confirmImport">确认导入并覆盖</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, ref } from 'vue'
import { Delete, Download, Edit, Plus, Upload, UploadFilled } from '@element-plus/icons-vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import type { DeployConfig, Server } from '../types'
import { getConfig, getServers, saveConfig, saveServers } from '../utils/storage'

const API_BASE = '/api'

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

const defaultConfig = (): DeployConfig => ({
  app: {
    name: '',
    buildDir: '',
    deployDir: '',
    backupDir: '',
    maxBackups: 5
  },
  concurrency: {
    maxParallel: 2,
    timeout: 300000
  }
})

const defaultServerForm = (): Server => ({
  id: '',
  name: '',
  host: '',
  port: 22,
  username: '',
  password: '',
  enabled: true
})

const servers = ref<Server[]>([])
const config = ref<DeployConfig>(defaultConfig())
const deploying = ref(false)
const logs = ref<LogEntry[]>([])
const results = ref<DeployResult[]>([])
const taskStatus = ref<'running' | 'completed' | 'failed' | ''>('')
const logContainer = ref<HTMLElement | null>(null)
const importInput = ref<HTMLInputElement | null>(null)
const previewVisible = ref(false)
const importPreview = ref<{ config: DeployConfig; servers: Server[] } | null>(null)
const serverDialogVisible = ref(false)
const isEditingServer = ref(false)
const editingServerId = ref('')
const serverForm = ref<Server>(defaultServerForm())
let pollTimer: number | null = null

const enabledServers = computed(() => servers.value.filter((server) => server.enabled))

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
  reloadStoredData()
})

onUnmounted(() => {
  if (pollTimer) {
    clearInterval(pollTimer)
  }
})

function reloadStoredData() {
  servers.value = getServers()
  config.value = getConfig()
}

function handleSaveConfig() {
  saveConfig(config.value)
  ElMessage.success('配置已保存')
}

function handleResetConfig() {
  reloadStoredData()
  ElMessage.info('已恢复为上次保存的配置')
}

function handleAddServer() {
  isEditingServer.value = false
  serverForm.value = defaultServerForm()
  serverDialogVisible.value = true
}

function handleEditServer(row: Server) {
  isEditingServer.value = true
  editingServerId.value = row.id
  serverForm.value = { ...row }
  serverDialogVisible.value = true
}

function handleSaveServer() {
  if (!serverForm.value.name || !serverForm.value.host || !serverForm.value.username || !serverForm.value.password) {
    ElMessage.warning('请填写完整服务器信息')
    return
  }

  if (isEditingServer.value) {
    const index = servers.value.findIndex((server) => server.id === editingServerId.value)
    if (index !== -1) {
      servers.value[index] = { ...serverForm.value }
    }
  } else {
    serverForm.value.id = Date.now().toString()
    servers.value.push({ ...serverForm.value })
  }

  saveServers(servers.value)
  serverDialogVisible.value = false
  ElMessage.success(isEditingServer.value ? '服务器已更新' : '服务器已添加')
}

function handleDeleteServer(row: Server) {
  ElMessageBox.confirm('确定要删除该服务器吗？', '提示', {
    type: 'warning'
  }).then(() => {
    servers.value = servers.value.filter((server) => server.id !== row.id)
    saveServers(servers.value)
    ElMessage.success('服务器已删除')
  }).catch(() => {})
}

function handleToggleServer(_row: Server) {
  saveServers(servers.value)
}

function handleExportConfig() {
  const exportData = {
    app: config.value.app,
    servers: servers.value,
    concurrency: config.value.concurrency
  }

  const content = `module.exports = ${JSON.stringify(exportData, null, 2)};\n`
  const blob = new Blob([content], { type: 'text/javascript' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = 'deploy.config.js'
  a.click()
  URL.revokeObjectURL(url)

  ElMessage.success(`已导出 ${servers.value.length} 台服务器和当前部署配置`)
}

function triggerImportConfig() {
  importInput.value?.click()
}

function parseImportContent(content: string) {
  const trimmed = content.trim()

  if (trimmed.startsWith('{')) {
    return JSON.parse(trimmed)
  }

  const moduleMatch = trimmed.match(/module\.exports\s*=\s*([\s\S]*?);?\s*$/)
  const exportMatch = trimmed.match(/export\s+default\s+([\s\S]*?);?\s*$/)
  const objectText = moduleMatch?.[1] || exportMatch?.[1]

  if (!objectText) {
    throw new Error('仅支持 JSON 或本平台导出的 deploy.config.js')
  }

  return JSON.parse(objectText)
}

function normalizeImportData(data: unknown): { config: DeployConfig; servers: Server[] } {
  if (!data || typeof data !== 'object') {
    throw new Error('配置文件内容无效')
  }

  const raw = data as {
    app?: Partial<DeployConfig['app']>
    concurrency?: Partial<DeployConfig['concurrency']>
    servers?: Partial<Server>[]
  }

  if (!raw.app || typeof raw.app !== 'object') {
    throw new Error('配置文件缺少 app 配置')
  }

  const app = {
    ...getConfig().app,
    ...raw.app
  }

  if (!app.name || !app.buildDir || !app.deployDir || !app.backupDir) {
    throw new Error('app 配置缺少应用名称、构建目录、部署目录或备份目录')
  }

  app.maxBackups = Number(app.maxBackups)
  if (!Number.isInteger(app.maxBackups) || app.maxBackups < 1) {
    throw new Error('最大备份数必须是大于 0 的整数')
  }

  const importedServers = Array.isArray(raw.servers) ? raw.servers : []
  const normalizedServers = importedServers.map((server, index) => {
    if (!server.host || !server.username || !server.password) {
      throw new Error(`第 ${index + 1} 台服务器缺少主机、用户名或密码`)
    }

    const port = Number(server.port || 22)
    if (!Number.isInteger(port) || port < 1 || port > 65535) {
      throw new Error(`第 ${index + 1} 台服务器端口无效`)
    }

    return {
      id: String(server.id || `server-${Date.now()}-${index}`),
      name: String(server.name || server.host),
      host: String(server.host),
      port,
      username: String(server.username),
      password: String(server.password),
      enabled: typeof server.enabled === 'boolean' ? server.enabled : true
    }
  })

  const concurrency = {
    ...getConfig().concurrency,
    ...raw.concurrency
  }
  concurrency.maxParallel = Number(concurrency.maxParallel)
  concurrency.timeout = Number(concurrency.timeout)

  if (!Number.isInteger(concurrency.maxParallel) || concurrency.maxParallel < 1) {
    throw new Error('最大并发数必须是大于 0 的整数')
  }

  if (!Number.isInteger(concurrency.timeout) || concurrency.timeout < 1000) {
    throw new Error('超时时间必须是有效毫秒数')
  }

  return {
    config: {
      app,
      concurrency
    },
    servers: normalizedServers
  }
}

async function handleImportConfig(event: Event) {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]

  if (!file) return

  try {
    const content = await file.text()
    importPreview.value = normalizeImportData(parseImportContent(content))
    previewVisible.value = true
  } catch (err) {
    const error = err instanceof Error ? err.message : String(err)
    ElMessage.error(error)
  } finally {
    input.value = ''
  }
}

function cancelImport() {
  previewVisible.value = false
  importPreview.value = null
}

function confirmImport() {
  if (!importPreview.value) return

  saveConfig(importPreview.value.config)
  saveServers(importPreview.value.servers)
  config.value = importPreview.value.config
  servers.value = importPreview.value.servers
  previewVisible.value = false
  importPreview.value = null
  ElMessage.success('配置已导入')
}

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
</script>

<style scoped>
.deploy-console {
  width: min(1680px, 100%);
  margin: 0 auto;
  padding: 24px;
}

.page-header,
.card-header,
.server-actions {
  display: flex;
  align-items: center;
}

.page-header {
  justify-content: space-between;
  margin-bottom: 20px;
}

.page-header h1 {
  margin: 0;
  font-size: 26px;
}

.header-actions,
.server-actions {
  gap: 12px;
}

.top-grid {
  display: grid;
  grid-template-columns: minmax(0, 1.35fr) minmax(360px, 0.65fr);
  gap: 20px;
  align-items: start;
}

.section-card {
  margin-bottom: 20px;
}

.card-header {
  justify-content: space-between;
}

.config-form {
  max-width: 760px;
}

.form-row {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px;
}

.run-card {
  position: sticky;
  top: 24px;
}

.deploy-button {
  width: 100%;
  margin-top: 20px;
}

.import-input {
  display: none;
}

.preview-alert,
.preview-block {
  margin-bottom: 16px;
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

@media (max-width: 1100px) {
  .top-grid,
  .form-row {
    grid-template-columns: 1fr;
  }

  .run-card {
    position: static;
  }
}

@media (max-width: 760px) {
  .deploy-console {
    padding: 16px;
  }

  .page-header,
  .card-header {
    align-items: flex-start;
    flex-direction: column;
    gap: 12px;
  }
}
</style>
