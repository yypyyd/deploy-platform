<template>
  <div class="deploy-config">
    <h2>部署配置</h2>

    <el-form :model="config" label-width="120px" style="max-width: 600px">
      <el-divider content-position="left">应用配置</el-divider>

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
      <el-form-item label="最大备份数">
        <el-input-number v-model="config.app.maxBackups" :min="1" :max="20" />
      </el-form-item>

      <el-divider content-position="left">并发配置</el-divider>

      <el-form-item label="最大并发数">
        <el-input-number v-model="config.concurrency.maxParallel" :min="1" :max="9" />
      </el-form-item>
      <el-form-item label="超时时间(ms)">
        <el-input-number v-model="config.concurrency.timeout" :min="30000" :max="600000" :step="10000" />
      </el-form-item>

      <el-form-item>
        <el-button type="primary" @click="handleSave">保存配置</el-button>
        <el-button @click="handleReset">重置</el-button>
      </el-form-item>
    </el-form>
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted } from 'vue'
import { ElMessage } from 'element-plus'
import type { DeployConfig } from '../types'
import { getConfig, saveConfig } from '../utils/storage'

const config = ref<DeployConfig>({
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

onMounted(() => {
  config.value = getConfig()
})

function handleSave() {
  saveConfig(config.value)
  ElMessage.success('配置已保存')
}

function handleReset() {
  config.value = getConfig()
  ElMessage.info('已重置为上次保存的配置')
}
</script>

<style scoped>
.deploy-config {
  padding: 20px;
}
.deploy-config h2 {
  margin-bottom: 20px;
}
</style>
