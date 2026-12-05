<script setup lang="ts">
import { onMounted } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { ElMessage } from 'element-plus';
import { getErrorMessage } from '@/api/http';
import { useAuthStore } from '@/stores/auth';

const route = useRoute();
const router = useRouter();
const auth = useAuthStore();

const navItems = [
  { label: '概览', to: '/', enabled: true },
  { label: '表单模板', to: '/templates', enabled: true },
  { label: '受试者', to: '', enabled: false },
  { label: '数据管理', to: '', enabled: false },
  { label: 'AI 录入', to: '', enabled: false },
];

onMounted(async () => {
  if (auth.user) {
    return;
  }
  try {
    await auth.loadProfile();
  } catch (error) {
    ElMessage.error(getErrorMessage(error, '登录状态已失效'));
    auth.logout();
    await router.replace('/login');
  }
});

async function logout(): Promise<void> {
  auth.logout();
  ElMessage.success('已退出登录');
  await router.replace('/login');
}
</script>

<template>
  <div class="app-shell">
    <aside class="sidebar">
      <div class="logo">
        <span class="logo-mark">C</span>
        <div>
          <strong>临床研究表单</strong>
          <small>CRF Platform</small>
        </div>
      </div>

      <nav class="nav">
        <template v-for="item in navItems" :key="item.label">
          <router-link
            v-if="item.enabled"
            :to="item.to"
            class="nav-item"
            active-class="active"
          >
            {{ item.label }}
          </router-link>
          <button v-else class="nav-item" disabled type="button">
            {{ item.label }}
            <span class="nav-badge">即将上线</span>
          </button>
        </template>
      </nav>

      <div class="sidebar-footer">v0.1.0</div>
    </aside>

    <div class="main">
      <header class="topbar">
        <div>
          <h2>{{ route.meta.title ?? '临床研究表单' }}</h2>
          <p>{{ route.meta.subtitle ?? '' }}</p>
        </div>
        <div class="user-area">
          <div class="user-info">
            <strong>{{ auth.user?.name ?? '加载中' }}</strong>
            <span>{{ auth.user?.email ?? '' }}</span>
          </div>
          <el-button plain size="small" @click="logout">退出登录</el-button>
        </div>
      </header>

      <main class="content">
        <router-view />
      </main>
    </div>
  </div>
</template>

<style scoped>
.app-shell {
  display: flex;
  min-height: 100vh;
}

.sidebar {
  display: flex;
  flex-direction: column;
  width: 232px;
  flex-shrink: 0;
  padding: 24px 18px;
  color: #dbe7f7;
  background: #0f2a52;
}

.logo {
  display: flex;
  gap: 12px;
  align-items: center;
  padding: 4px 6px 26px;
}

.logo-mark {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 40px;
  height: 40px;
  border-radius: 12px;
  color: #0f2a52;
  font-weight: 800;
  background: #eaf2ff;
}

.logo strong {
  display: block;
  font-size: 15px;
}

.logo small {
  color: rgba(219, 231, 247, 0.55);
  font-size: 11px;
}

.nav {
  display: grid;
  gap: 6px;
}

.nav-item {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 11px 14px;
  border: 0;
  border-radius: 10px;
  color: rgba(219, 231, 247, 0.75);
  font-size: 14px;
  text-align: left;
  background: transparent;
  cursor: pointer;
}

.nav-item.active {
  color: #ffffff;
  background: rgba(96, 165, 250, 0.22);
}

.nav-item:disabled {
  cursor: not-allowed;
  opacity: 0.55;
}

.nav-badge {
  font-size: 10px;
  color: rgba(219, 231, 247, 0.45);
}

.sidebar-footer {
  margin-top: auto;
  padding: 0 6px;
  color: rgba(219, 231, 247, 0.35);
  font-size: 12px;
}

.main {
  display: flex;
  flex-direction: column;
  flex: 1;
  min-width: 0;
}

.topbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 24px;
  padding: 18px 32px;
  border-bottom: 1px solid #e6edf6;
  background: #ffffff;
}

.topbar h2 {
  margin: 0 0 4px;
  font-size: 20px;
  color: #10233f;
}

.topbar p {
  margin: 0;
  color: #8a99ad;
  font-size: 13px;
}

.user-area {
  display: flex;
  align-items: center;
  gap: 18px;
}

.user-info {
  text-align: right;
}

.user-info strong {
  display: block;
  font-size: 14px;
  color: #1f2d3d;
}

.user-info span {
  color: #8a99ad;
  font-size: 12px;
}

.content {
  flex: 1;
  min-width: 0;
  padding: 24px 32px 40px;
}

@media (max-width: 900px) {
  .sidebar {
    display: none;
  }

  .topbar,
  .content {
    padding-left: 20px;
    padding-right: 20px;
  }
}
</style>
