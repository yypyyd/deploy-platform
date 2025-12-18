<template>
  <div class="server-manage">
    <div class="header">
      <h2>服务器管理</h2>
      <el-button type="primary" @click="handleAdd">
        <el-icon><Plus /></el-icon>
        添加服务器
      </el-button>
    </div>

    <el-table :data="servers" stripe style="width: 100%">
      <el-table-column prop="name" label="名称" width="150" />
      <el-table-column prop="host" label="主机" width="150" />
      <el-table-column prop="port" label="端口" width="80" />
      <el-table-column prop="username" label="用户名" width="120" />
      <el-table-column label="状态" width="100">
        <template #default="{ row }">
          <el-switch v-model="row.enabled" @change="handleToggle(row)" />
        </template>
      </el-table-column>
      <el-table-column label="操作" width="150">
        <template #default="{ row }">
          <el-button size="small" @click="handleEdit(row)">编辑</el-button>
          <el-button size="small" type="danger" @click="handleDelete(row)">删除</el-button>
        </template>
      </el-table-column>
    </el-table>

    <el-dialog v-model="dialogVisible" :title="isEdit ? '编辑服务器' : '添加服务器'" width="500">
      <el-form :model="form" label-width="80px">
        <el-form-item label="名称">
          <el-input v-model="form.name" placeholder="请输入服务器名称" />
        </el-form-item>
        <el-form-item label="主机">
          <el-input v-model="form.host" placeholder="请输入主机地址" />
        </el-form-item>
        <el-form-item label="端口">
          <el-input-number v-model="form.port" :min="1" :max="65535" />
        </el-form-item>
        <el-form-item label="用户名">
          <el-input v-model="form.username" placeholder="请输入用户名" />
        </el-form-item>
        <el-form-item label="密码">
          <el-input v-model="form.password" type="password" placeholder="请输入密码" show-password />
        </el-form-item>
        <el-form-item label="启用">
          <el-switch v-model="form.enabled" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="dialogVisible = false">取消</el-button>
        <el-button type="primary" @click="handleSave">保存</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted } from 'vue'
import { Plus } from '@element-plus/icons-vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import type { Server } from '../types'
import { getServers, saveServers } from '../utils/storage'

const servers = ref<Server[]>([])
const dialogVisible = ref(false)
const isEdit = ref(false)
const editingId = ref('')

const defaultForm = (): Server => ({
  id: '',
  name: '',
  host: '',
  port: 22,
  username: '',
  password: '',
  enabled: true
})

const form = ref<Server>(defaultForm())

onMounted(() => {
  servers.value = getServers()
})

function handleAdd() {
  isEdit.value = false
  form.value = defaultForm()
  dialogVisible.value = true
}

function handleEdit(row: Server) {
  isEdit.value = true
  editingId.value = row.id
  form.value = { ...row }
  dialogVisible.value = true
}

function handleSave() {
  if (!form.value.name || !form.value.host || !form.value.username) {
    ElMessage.warning('请填写完整信息')
    return
  }

  if (isEdit.value) {
    const index = servers.value.findIndex(s => s.id === editingId.value)
    if (index !== -1) {
      servers.value[index] = { ...form.value }
    }
  } else {
    form.value.id = Date.now().toString()
    servers.value.push({ ...form.value })
  }

  saveServers(servers.value)
  dialogVisible.value = false
  ElMessage.success(isEdit.value ? '修改成功' : '添加成功')
}

function handleDelete(row: Server) {
  ElMessageBox.confirm('确定要删除该服务器吗？', '提示', {
    type: 'warning'
  }).then(() => {
    servers.value = servers.value.filter(s => s.id !== row.id)
    saveServers(servers.value)
    ElMessage.success('删除成功')
  }).catch(() => {})
}

function handleToggle(row: Server) {
  saveServers(servers.value)
  ElMessage.success(row.enabled ? '已启用' : '已禁用')
}
</script>

<style scoped>
.server-manage {
  padding: 20px;
}
.header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 20px;
}
.header h2 {
  margin: 0;
}
</style>
