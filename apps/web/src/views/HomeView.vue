<script setup lang="ts">
import { onMounted, ref } from 'vue';
import { useRouter } from 'vue-router';
import { ElMessage } from 'element-plus';
import { getErrorMessage } from '@/api/http';
import { listTemplates } from '@/api/templates';

const router = useRouter();
const loading = ref(false);
const templateCount = ref(0);
const fieldCount = ref(0);

const capabilities = [
  {
    title: '表单设计',
    description: '可视化配置分组、字段、选项与显示规则，支持字段排序与多阶段归属。',
  },
  {
    title: '版本管理',
    description: '每次发布保留历史版本，后续新增字段不会改变已录入数据。',
  },
  {
    title: '重复分组',
    description: '并发症、检查等场景可按多条记录录入，适配复杂临床表单。',
  },
];

onMounted(async () => {
  loading.value = true;
  try {
    const templates = await listTemplates();
    templateCount.value = templates.length;
    fieldCount.value = templates.reduce(
      (total, item) => total + item.fieldCount,
      0,
    );
  } catch (error) {
    ElMessage.error(getErrorMessage(error, '概览数据加载失败'));
  } finally {
    loading.value = false;
  }
});

function goTemplates(): void {
  void router.push('/templates');
}
</script>

<template>
  <div v-loading="loading" class="home">
    <section class="hero">
      <div class="hero-main">
        <p class="hero-kicker">临床研究表单平台</p>
        <h1>把纸质 CRF 变成可维护的电子表单</h1>
        <p class="hero-desc">
          自定义分组与字段、配置显示规则、按访视阶段采集数据。
          新增字段不会影响已录入的历史记录。
        </p>
        <div class="hero-actions">
          <el-button type="primary" size="large" @click="goTemplates">
            管理表单模板
          </el-button>
          <el-button size="large" plain @click="goTemplates">
            查看模板
          </el-button>
        </div>
      </div>
      <div class="hero-badge">
        <span>访视阶段</span>
        <strong>7</strong>
        <small>入院至随访</small>
      </div>
    </section>

    <section class="stats">
      <article class="stat-card">
        <span>表单模板</span>
        <strong>{{ templateCount }}</strong>
        <small>已创建模板数量</small>
      </article>
      <article class="stat-card">
        <span>配置字段</span>
        <strong>{{ fieldCount }}</strong>
        <small>全部模板字段合计</small>
      </article>
      <article class="stat-card">
        <span>录入记录</span>
        <strong>0</strong>
        <small>数据采集功能即将开放</small>
      </article>
    </section>

    <section class="panel">
      <div class="panel-header">
        <h3>平台能力</h3>
        <span>围绕临床研究表单设计</span>
      </div>
      <div class="capability-grid">
        <article
          v-for="item in capabilities"
          :key="item.title"
          class="capability-card"
        >
          <h4>{{ item.title }}</h4>
          <p>{{ item.description }}</p>
        </article>
      </div>
    </section>

    <section class="panel quick-panel">
      <div>
        <h3>从模板开始</h3>
        <p>创建模板、配置字段，然后按访视阶段录入受试者数据。</p>
      </div>
      <el-button type="primary" @click="goTemplates">新建模板</el-button>
    </section>
  </div>
</template>

<style scoped>
.home {
  display: grid;
  gap: 20px;
}

.hero {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 28px;
  padding: 34px;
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
  margin: 0 0 14px;
  font-size: 28px;
  line-height: 1.35;
}

.hero-desc {
  max-width: 640px;
  margin: 0;
  color: rgba(234, 242, 255, 0.78);
  font-size: 14px;
  line-height: 1.8;
}

.hero-actions {
  display: flex;
  gap: 10px;
  margin-top: 22px;
}

.hero-badge {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 4px;
  min-width: 120px;
  padding: 20px 24px;
  border: 1px solid rgba(234, 242, 255, 0.2);
  border-radius: 16px;
  background: rgba(255, 255, 255, 0.08);
}

.hero-badge span,
.hero-badge small {
  color: rgba(234, 242, 255, 0.62);
  font-size: 11px;
}

.hero-badge strong {
  font-size: 32px;
  color: #ffffff;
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

.capability-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 14px;
}

.capability-card {
  padding: 18px;
  border: 1px solid #eef3fa;
  border-radius: 14px;
  background: #fbfdff;
}

.capability-card h4 {
  margin: 0 0 8px;
  color: #10233f;
  font-size: 14px;
}

.capability-card p {
  margin: 0;
  color: #6b7c93;
  font-size: 12px;
  line-height: 1.7;
}

.quick-panel {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 24px;
}

.quick-panel h3 {
  margin: 0 0 6px;
  color: #10233f;
  font-size: 16px;
}

.quick-panel p {
  margin: 0;
  color: #8a99ad;
  font-size: 13px;
}

@media (max-width: 900px) {
  .hero {
    flex-direction: column;
    align-items: flex-start;
  }

  .stats,
  .capability-grid {
    grid-template-columns: 1fr;
  }

  .quick-panel {
    flex-direction: column;
    align-items: flex-start;
  }
}
</style>
