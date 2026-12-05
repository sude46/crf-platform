<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { useRouter } from 'vue-router';
import { USER_ROLE_LABELS } from '@crf/shared';
import { ElMessage } from 'element-plus';
import { getErrorMessage } from '@/api/http';
import { useAuthStore } from '@/stores/auth';

const auth = useAuthStore();
const router = useRouter();
const loading = ref(false);

const roleLabel = computed(() =>
  auth.user ? USER_ROLE_LABELS[auth.user.role] : '',
);

const navItems = [
  { label: '概览', active: true },
  { label: '表单模板', active: false },
  { label: '受试者', active: false },
  { label: '数据管理', active: false },
  { label: 'AI 录入', active: false },
];

const milestones = [
  {
    name: 'M1 工程骨架与登录',
    status: '已完成',
    detail: 'monorepo、共享类型、JWT 登录闭环',
  },
  {
    name: 'M2 表单设计器',
    status: '待开发',
    detail: '拖拽字段、属性配置、规则配置、预览发布',
  },
  {
    name: 'M3 数据持久化',
    status: '待开发',
    detail: '模板、受试者、提交记录 CRUD 与动态列',
  },
  {
    name: 'M4 规则与权限',
    status: '待开发',
    detail: '版本兼容、条件联动、RBAC、导出',
  },
  {
    name: 'M5 AI 与交付',
    status: '待开发',
    detail: 'OCR、语音录入、部署、演示材料',
  },
];

onMounted(async () => {
  if (auth.user) {
    return;
  }
  loading.value = true;
  try {
    await auth.loadProfile();
  } catch (error) {
    ElMessage.error(getErrorMessage(error, '获取用户信息失败'));
    auth.logout();
    await router.replace('/login');
  } finally {
    loading.value = false;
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
          <strong>CRF 平台</strong>
          <small>临床研究表单</small>
        </div>
      </div>

      <nav class="nav">
        <button
          v-for="item in navItems"
          :key="item.label"
          class="nav-item"
          :class="{ active: item.active }"
          :disabled="!item.active"
          type="button"
        >
          {{ item.label }}
          <span v-if="!item.active" class="nav-badge">待开发</span>
        </button>
      </nav>

      <div class="sidebar-footer">v0.1.0 · M1</div>
    </aside>

    <div class="main">
      <header class="topbar">
        <div>
          <h2>系统概览</h2>
          <p>可自定义 CRF 表单录入平台</p>
        </div>
        <div class="user-area">
          <div class="user-info">
            <strong>{{ auth.user?.name ?? '加载中' }}</strong>
            <span>{{ roleLabel || auth.user?.email }}</span>
          </div>
          <el-button plain size="small" @click="logout">退出登录</el-button>
        </div>
      </header>

      <main class="content">
        <section class="hero">
          <div>
            <p class="hero-kicker">当前阶段 · M1</p>
            <h1>登录闭环已打通</h1>
            <p class="hero-desc">
              前后端工程、共享 Schema 类型、MongoDB 连接与 JWT 认证均已就绪，
              下一步开始表单设计器。
            </p>
          </div>
          <div class="hero-badge">
            <span>API</span>
            <strong>ONLINE</strong>
          </div>
        </section>

        <section class="stats">
          <article class="stat-card">
            <span>表单模板</span>
            <strong>0</strong>
            <small>待 M2 接入</small>
          </article>
          <article class="stat-card">
            <span>受试者</span>
            <strong>0</strong>
            <small>待 M3 接入</small>
          </article>
          <article class="stat-card">
            <span>提交记录</span>
            <strong>0</strong>
            <small>待 M3 接入</small>
          </article>
        </section>

        <section class="panel">
          <div class="panel-header">
            <h3>里程碑</h3>
            <span>按模块持续推进</span>
          </div>
          <ul class="milestones">
            <li v-for="item in milestones" :key="item.name">
              <div>
                <strong>{{ item.name }}</strong>
                <p>{{ item.detail }}</p>
              </div>
              <el-tag
                :type="item.status === '已完成' ? 'success' : 'info'"
                effect="light"
              >
                {{ item.status }}
              </el-tag>
            </li>
          </ul>
        </section>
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
  font-size: 16px;
}

.logo small {
  color: rgba(219, 231, 247, 0.6);
  font-size: 12px;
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
  opacity: 0.65;
}

.nav-badge {
  font-size: 11px;
  color: rgba(219, 231, 247, 0.5);
}

.sidebar-footer {
  margin-top: auto;
  padding: 0 6px;
  color: rgba(219, 231, 247, 0.4);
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
  padding: 20px 32px;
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
  display: grid;
  gap: 20px;
  padding: 28px 32px 40px;
}

.hero {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 24px;
  padding: 32px;
  border-radius: 20px;
  color: #eaf2ff;
  background:
    radial-gradient(circle at 85% 15%, rgba(96, 165, 250, 0.4), transparent 46%),
    linear-gradient(135deg, #0f2a52, #17457c);
}

.hero-kicker {
  margin: 0 0 10px;
  color: #9cc3f5;
  font-size: 13px;
  letter-spacing: 0.5px;
}

.hero h1 {
  margin: 0 0 12px;
  font-size: 28px;
}

.hero-desc {
  max-width: 620px;
  margin: 0;
  color: rgba(234, 242, 255, 0.78);
  font-size: 14px;
  line-height: 1.8;
}

.hero-badge {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 6px;
  padding: 18px 22px;
  border: 1px solid rgba(234, 242, 255, 0.2);
  border-radius: 16px;
  background: rgba(255, 255, 255, 0.08);
}

.hero-badge span {
  font-size: 12px;
  color: rgba(234, 242, 255, 0.65);
}

.hero-badge strong {
  font-size: 16px;
  color: #7ee2b8;
}

.stats {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 16px;
}

.stat-card {
  display: grid;
  gap: 6px;
  padding: 20px 22px;
  border: 1px solid #e6edf6;
  border-radius: 16px;
  background: #ffffff;
}

.stat-card span {
  color: #6b7c93;
  font-size: 13px;
}

.stat-card strong {
  font-size: 28px;
  color: #10233f;
}

.stat-card small {
  color: #9aa8ba;
  font-size: 12px;
}

.panel {
  padding: 24px;
  border: 1px solid #e6edf6;
  border-radius: 18px;
  background: #ffffff;
}

.panel-header {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  margin-bottom: 18px;
}

.panel-header h3 {
  margin: 0;
  font-size: 17px;
  color: #10233f;
}

.panel-header span {
  color: #9aa8ba;
  font-size: 12px;
}

.milestones {
  display: grid;
  gap: 12px;
  margin: 0;
  padding: 0;
  list-style: none;
}

.milestones li {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  padding: 14px 16px;
  border: 1px solid #eef3fa;
  border-radius: 12px;
  background: #fbfdff;
}

.milestones strong {
  font-size: 14px;
  color: #1f2d3d;
}

.milestones p {
  margin: 4px 0 0;
  color: #8a99ad;
  font-size: 12px;
}

@media (max-width: 900px) {
  .sidebar {
    display: none;
  }

  .content {
    padding: 20px;
  }

  .topbar {
    padding: 16px 20px;
  }

  .stats {
    grid-template-columns: 1fr;
  }

  .hero {
    flex-direction: column;
    align-items: flex-start;
  }
}
</style>
