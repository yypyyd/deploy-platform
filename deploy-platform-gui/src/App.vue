<template>
  <el-container class="app-container">
    <el-aside width="200px">
      <div class="logo">
        <el-icon><Promotion /></el-icon>
        <span>部署平台</span>
      </div>
      <el-menu
        :default-active="activeMenu"
        @select="handleMenuSelect"
      >
        <el-menu-item index="servers">
          <el-icon><Monitor /></el-icon>
          <span>服务器管理</span>
        </el-menu-item>
        <el-menu-item index="config">
          <el-icon><Setting /></el-icon>
          <span>部署配置</span>
        </el-menu-item>
        <el-menu-item index="deploy">
          <el-icon><Upload /></el-icon>
          <span>执行部署</span>
        </el-menu-item>
      </el-menu>
    </el-aside>
    <el-main>
      <ServerManage v-if="activeMenu === 'servers'" />
      <DeployConfig v-if="activeMenu === 'config'" />
      <DeployExecute v-if="activeMenu === 'deploy'" />
    </el-main>
  </el-container>
</template>

<script setup lang="ts">
import { ref } from 'vue'
import { Monitor, Setting, Promotion, Upload } from '@element-plus/icons-vue'
import ServerManage from './views/ServerManage.vue'
import DeployConfig from './views/DeployConfig.vue'
import DeployExecute from './views/DeployExecute.vue'

const activeMenu = ref('servers')

function handleMenuSelect(index: string) {
  activeMenu.value = index
}
</script>

<style scoped>
.app-container {
  height: 100vh;
}
.el-aside {
  background-color: #304156;
}
.logo {
  height: 60px;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  color: #fff;
  font-size: 18px;
  font-weight: bold;
  border-bottom: 1px solid #3d4a5a;
}
.el-menu {
  border-right: none;
  background-color: #304156;
}
.el-menu-item {
  color: #bfcbd9;
}
.el-menu-item:hover,
.el-menu-item.is-active {
  background-color: #263445;
  color: #409eff;
}
.el-main {
  background-color: #f0f2f5;
  padding: 0;
}
</style>
