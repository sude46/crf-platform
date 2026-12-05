<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { ElMessage } from 'element-plus';
import {
  ArrowDown,
  ChatDotRound,
  DataBoard,
  Document,
  Files,
  FolderOpened,
  Menu,
  User,
  UserFilled,
} from '@element-plus/icons-vue';
import { USER_ROLE_LABELS } from '@crf/shared';
import { getErrorMessage } from '@/api/http';
import { getDataQuerySummary } from '@/api/queries';
import { usePermission } from '@/composables/usePermission';
import { useAuthStore } from '@/stores/auth';

const route = useRoute();
const router = useRouter();
const auth = useAuthStore();
const { can } = usePermission();

const baseNavItems = [
  { label: '概览', to: '/', icon: DataBoard },
  { label: '研究项目', to: '/studies', icon: FolderOpened },
  { label: '受试者', to: '/subjects', icon: User },
  { label: '数据管理', to: '/data', icon: Files },
  { label: '数据质疑', to: '/queries', icon: ChatDotRound },
  { label: '表单模板', to: '/templates', icon: Document },
];

const openQueryCount = ref(0);
const mobileNavVisible = ref(false);

async function loadQueryCount(): Promise<void> {
  try {
    const summary = await getDataQuerySummary();
    openQueryCount.value = summary.openCount;
  } catch {
    openQueryCount.value = 0;
  }
}

const navItems = computed(() =>
  can('user:read')
    ? [...baseNavItems, { label: '用户与权限', to: '/users', icon: UserFilled }]
    : baseNavItems,
);

const pageTitle = computed(() => (route.meta.title as string) ?? '临床研究表单');
const pageSubtitle = computed(() => (route.meta.subtitle as string) ?? '');
const roleLabel = computed(() =>
  auth.user ? USER_ROLE_LABELS[auth.user.role] : '',
);

function isActive(to: string): boolean {
  if (to === '/') {
    return route.path === '/';
  }
  return route.path === to || route.path.startsWith(`${to}/`);
}

onMounted(async () => {
  void loadQueryCount();
  if (auth.user) {
    return;
  }
  try {
    await auth.loadProfile();
  } catch (error) {
    ElMessage.error(getErrorMessage(error, '登录状态已失效'));
    await auth.logout();
    await router.replace('/login');
  }
});

watch(
  () => route.fullPath,
  () => {
    void loadQueryCount();
  },
);

async function onCommand(command: string): Promise<void> {
  if (command === 'change-password') {
    await router.push('/change-password');
    return;
  }
  if (command !== 'logout') {
    return;
  }
  await auth.logout();
  ElMessage.success('已退出登录');
  await router.replace('/login');
}
</script>

<template>
  <div class="app-shell">
    <aside class="sidebar">
      <div class="brand">
        <span class="brand-mark">CRF</span>
        <div class="brand-text">
          <strong>临床研究表单</strong>
          <small>数据采集平台</small>
        </div>
      </div>

      <nav class="nav">
        <p class="nav-group">工作台</p>
        <router-link
          v-for="item in navItems"
          :key="item.to"
          :to="item.to"
          class="nav-item"
          :class="{ active: isActive(item.to) }"
        >
          <el-icon class="nav-icon"><component :is="item.icon" /></el-icon>
          <span>{{ item.label }}</span>
          <el-badge
            v-if="item.to === '/queries' && openQueryCount > 0"
            :value="openQueryCount"
            class="nav-badge"
          />
        </router-link>
      </nav>

      <div class="sidebar-footer">
        <div class="footer-user">{{ auth.user?.name ?? '—' }}</div>
        <div class="footer-role">{{ roleLabel }}</div>
      </div>
    </aside>

    <div class="main">
      <header class="topbar">
        <div class="topbar-left">
          <button
            class="mobile-menu-button"
            type="button"
            aria-label="打开导航"
            @click="mobileNavVisible = true"
          >
            <el-icon><Menu /></el-icon>
          </button>
          <div class="topbar-title">
            <h1>{{ pageTitle }}</h1>
            <span v-if="pageSubtitle">{{ pageSubtitle }}</span>
          </div>
        </div>

        <el-dropdown trigger="click" @command="onCommand">
          <button class="user-trigger" type="button">
            <span class="user-avatar">{{ (auth.user?.name ?? '?').slice(0, 1) }}</span>
            <span class="user-name">{{ auth.user?.name ?? '加载中' }}</span>
            <el-icon><ArrowDown /></el-icon>
          </button>
          <template #dropdown>
            <el-dropdown-menu>
              <el-dropdown-item disabled>
                {{ auth.user?.email ?? '' }}
              </el-dropdown-item>
              <el-dropdown-item command="change-password">
                修改密码
              </el-dropdown-item>
              <el-dropdown-item command="logout" divided>退出登录</el-dropdown-item>
            </el-dropdown-menu>
          </template>
        </el-dropdown>
      </header>

      <main class="content">
        <router-view v-slot="{ Component }">
          <transition name="page-fade" mode="out-in">
            <component :is="Component" />
          </transition>
        </router-view>
      </main>
    </div>

    <el-drawer
      v-model="mobileNavVisible"
      direction="ltr"
      size="240px"
      :with-header="false"
      class="mobile-drawer"
    >
      <div class="brand">
        <span class="brand-mark">CRF</span>
        <div class="brand-text">
          <strong>临床研究表单</strong>
          <small>数据采集平台</small>
        </div>
      </div>
      <nav class="nav">
        <p class="nav-group">工作台</p>
        <router-link
          v-for="item in navItems"
          :key="`mobile-${item.to}`"
          :to="item.to"
          class="nav-item"
          :class="{ active: isActive(item.to) }"
          @click="mobileNavVisible = false"
        >
          <el-icon class="nav-icon"><component :is="item.icon" /></el-icon>
          <span>{{ item.label }}</span>
          <el-badge
            v-if="item.to === '/queries' && openQueryCount > 0"
            :value="openQueryCount"
            class="nav-badge"
          />
        </router-link>
      </nav>
      <div class="sidebar-footer">
        <div class="footer-user">{{ auth.user?.name ?? '—' }}</div>
        <div class="footer-role">{{ roleLabel }}</div>
      </div>
    </el-drawer>
  </div>
</template>

<style scoped>
.app-shell {
  display: flex;
  height: 100vh;
  overflow: hidden;
  background: var(--app-bg);
}

.sidebar {
  display: flex;
  flex-direction: column;
  width: 216px;
  height: 100%;
  flex-shrink: 0;
  overflow-y: auto;
  border-right: 1px solid var(--border);
  background: var(--surface);
}

.brand {
  display: flex;
  align-items: center;
  gap: 10px;
  height: 60px;
  padding: 0 18px;
  border-bottom: 1px solid var(--border);
}

.brand-mark {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 34px;
  height: 34px;
  border-radius: 6px;
  color: #ffffff;
  font-size: 12px;
  font-weight: 700;
  letter-spacing: 0.5px;
  background: var(--primary);
}

.brand-text strong {
  display: block;
  font-size: 14px;
  font-weight: 600;
  color: var(--text);
}

.brand-text small {
  display: block;
  margin-top: 2px;
  color: var(--text-muted);
  font-size: 11px;
}

.nav {
  flex: 1;
  padding: 14px 10px;
}

.nav-group {
  margin: 0 0 8px;
  padding: 0 10px;
  color: var(--text-muted);
  font-size: 11px;
  letter-spacing: 0.5px;
}

.nav-item {
  position: relative;
  display: flex;
  align-items: center;
  gap: 10px;
  height: 38px;
  padding: 0 10px;
  margin-bottom: 2px;
  border-radius: 5px;
  color: var(--text-secondary);
  font-size: 13px;
  transition: background 0.15s ease, color 0.15s ease;
}

.nav-item:hover {
  background: #f5f7fa;
  color: var(--text);
}

.nav-item.active {
  color: var(--primary);
  font-weight: 600;
  background: var(--primary-weak);
}

.nav-item.active::before {
  content: '';
  position: absolute;
  top: 9px;
  bottom: 9px;
  left: -10px;
  width: 3px;
  border-radius: 0 3px 3px 0;
  background: var(--primary);
}

.nav-icon {
  font-size: 16px;
}

.nav-badge {
  margin-left: auto;
}

.nav-badge :deep(.el-badge__content) {
  height: 16px;
  padding: 0 5px;
  border: 0;
  font-size: 10px;
  line-height: 16px;
}

.sidebar-footer {
  padding: 14px 18px;
  border-top: 1px solid var(--border);
}

.footer-user {
  font-size: 13px;
  color: var(--text);
}

.footer-role {
  margin-top: 2px;
  color: var(--text-muted);
  font-size: 11px;
}

.main {
  display: flex;
  flex-direction: column;
  flex: 1;
  min-width: 0;
  height: 100%;
}

.topbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 24px;
  height: 58px;
  flex-shrink: 0;
  padding: 0 24px;
  border-bottom: 1px solid var(--border);
  background: var(--surface);
}

.topbar-title {
  display: flex;
  align-items: baseline;
  gap: 12px;
  min-width: 0;
}

.topbar-title h1 {
  margin: 0;
  font-size: 16px;
  font-weight: 600;
}

.topbar-title span {
  color: var(--text-muted);
  font-size: 12px;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.user-trigger {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 4px 8px;
  border: 1px solid transparent;
  border-radius: 5px;
  background: transparent;
  color: var(--text-secondary);
  font-size: 13px;
  cursor: pointer;
}

.user-trigger:hover {
  border-color: var(--border);
  background: var(--surface-muted);
}

.user-avatar {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 26px;
  height: 26px;
  border-radius: 50%;
  color: var(--primary);
  font-size: 12px;
  font-weight: 600;
  background: var(--primary-weak);
}

.content {
  flex: 1;
  min-width: 0;
  min-height: 0;
  overflow-y: auto;
  padding: 20px 24px 32px;
}

.topbar-left {
  display: flex;
  align-items: center;
  gap: 10px;
  min-width: 0;
}

.mobile-menu-button {
  display: none;
  align-items: center;
  justify-content: center;
  width: 34px;
  height: 34px;
  flex-shrink: 0;
  border: 1px solid var(--border);
  border-radius: 6px;
  color: var(--text-secondary);
  background: var(--surface);
  cursor: pointer;
}

.mobile-menu-button:hover {
  color: var(--primary);
  border-color: var(--primary);
}

.mobile-drawer :deep(.el-drawer__body) {
  display: flex;
  flex-direction: column;
  height: 100%;
  padding: 0;
}

@media (max-width: 900px) {
  .sidebar {
    display: none;
  }

  .mobile-menu-button {
    display: inline-flex;
  }

  .topbar,
  .content {
    padding-left: 16px;
    padding-right: 16px;
  }

  .topbar-title span {
    display: none;
  }
}

@media (max-width: 560px) {
  .topbar {
    padding-left: 12px;
    padding-right: 12px;
    gap: 10px;
  }

  .content {
    padding: 12px 12px 28px;
  }

  .user-name {
    display: none;
  }

  .topbar-title h1 {
    font-size: 15px;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
}
</style>
