<template>
  <el-container class="app-shell">
    <el-header class="app-header">
      <div class="brand">
        <el-icon><Promotion /></el-icon>
        <span>部署平台</span>
      </div>
    </el-header>
    <el-main>
      <DeployExecute />
    </el-main>
  </el-container>
</template>

<script setup lang="ts">
import { Promotion } from '@element-plus/icons-vue'
import DeployExecute from './views/DeployExecute.vue'
</script>

<style scoped>
.app-shell {
  min-height: 100vh;
  background: #f0f2f5;
}

.app-header {
  display: flex;
  align-items: center;
  padding: 0 24px;
  background: #304156;
  border-bottom: 1px solid #263445;
}

.brand {
  display: flex;
  align-items: center;
  gap: 8px;
  color: #fff;
  font-size: 18px;
  font-weight: 700;
}

.el-main {
  padding: 0;
}
</style>
