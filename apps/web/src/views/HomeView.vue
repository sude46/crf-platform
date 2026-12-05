<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { useRouter } from 'vue-router';
import { ElMessage } from 'element-plus';
import {
  SUBJECT_SEX_LABELS,
  SUBJECT_STATUS_LABELS,
  type SubjectStatus,
  type TemplateStatus,
} from '@crf/shared';
import { getErrorMessage } from '@/api/http';
import { listSubjects, type SubjectSummary } from '@/api/subjects';
import { listSubmissions } from '@/api/submissions';
import {
  listTemplates,
  type TemplateSummary,
} from '@/api/templates';

const router = useRouter();

const loading = ref(false);
const subjectTotal = ref(0);
const enrolledTotal = ref(0);
const draftTotal = ref(0);
const submittedTotal = ref(0);
const recentSubjects = ref<SubjectSummary[]>([]);
const templates = ref<TemplateSummary[]>([]);

const publishedTemplates = computed(() =>
  templates.value.filter((item) => item.status === 'published'),
);

const statusTypes: Record<SubjectStatus, 'info' | 'success' | 'warning' | 'danger'> = {
  screening: 'info',
  enrolled: 'success',
  completed: 'warning',
  withdrawn: 'danger',
};

const templateStatusLabels: Record<TemplateStatus, string> = {
  draft: '草稿',
  published: '已发布',
  archived: '已归档',
};

const templateStatusTypes: Record<TemplateStatus, 'info' | 'success' | 'warning'> = {
  draft: 'info',
  published: 'success',
  archived: 'warning',
};

const metrics = computed(() => [
  { label: '受试者总数', value: subjectTotal.value },
  { label: '已入组', value: enrolledTotal.value },
  { label: '待提交记录', value: draftTotal.value },
  { label: '已提交记录', value: submittedTotal.value },
]);

function formatDate(value: string | null): string {
  if (!value) {
    return '—';
  }
  return new Date(value).toLocaleString('zh-CN', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
}

async function load(): Promise<void> {
  loading.value = true;
  try {
    const [all, enrolled, drafts, submitted, recent, templateList] =
      await Promise.all([
        listSubjects({ page: 1, pageSize: 1 }),
        listSubjects({ status: 'enrolled', page: 1, pageSize: 1 }),
        listSubmissions({ status: 'draft', page: 1, pageSize: 1 }),
        listSubmissions({ status: 'submitted', page: 1, pageSize: 1 }),
        listSubjects({ page: 1, pageSize: 6 }),
        listTemplates(),
      ]);
    subjectTotal.value = all.total;
    enrolledTotal.value = enrolled.total;
    draftTotal.value = drafts.total;
    submittedTotal.value = submitted.total;
    recentSubjects.value = recent.items;
    templates.value = templateList;
  } catch (error) {
    ElMessage.error(getErrorMessage(error, '概览数据加载失败'));
  } finally {
    loading.value = false;
  }
}

function openSubject(row: SubjectSummary): void {
  void router.push(`/subjects/${row.id}`);
}

function createSubject(): void {
  void router.push({ path: '/subjects', query: { create: '1' } });
}

onMounted(load);
</script>

<template>
  <div v-loading="loading" class="page">
    <div class="page-toolbar">
      <p class="page-desc">
        汇总当前项目的受试者与录入进度，快速进入日常采集工作。
      </p>
      <div class="toolbar-actions">
        <el-button @click="router.push('/templates')">管理表单模板</el-button>
        <el-button type="primary" @click="createSubject">新建受试者</el-button>
      </div>
    </div>

    <section class="metrics">
      <div v-for="item in metrics" :key="item.label" class="metric">
        <span class="metric-label">{{ item.label }}</span>
        <strong class="metric-value">{{ item.value }}</strong>
      </div>
    </section>

    <div class="overview-grid">
      <section class="panel">
        <header class="panel-header">
          <h3>最近受试者</h3>
          <el-button text type="primary" @click="router.push('/subjects')">
            查看全部
          </el-button>
        </header>
        <el-table
          :data="recentSubjects"
          class="recent-table"
          :show-header="true"
          @row-click="openSubject"
        >
          <el-table-column prop="subjectNo" label="受试者编号" width="130">
            <template #default="{ row }">
              <span class="mono">{{ row.subjectNo }}</span>
            </template>
          </el-table-column>
          <el-table-column prop="name" label="姓名" width="100" />
          <el-table-column label="性别" width="70">
            <template #default="{ row }">
              {{ SUBJECT_SEX_LABELS[row.sex as keyof typeof SUBJECT_SEX_LABELS] }}
            </template>
          </el-table-column>
          <el-table-column label="状态" width="96">
            <template #default="{ row }">
              <el-tag
                size="small"
                :type="statusTypes[row.status as SubjectStatus]"
                effect="light"
              >
                {{ SUBJECT_STATUS_LABELS[row.status as SubjectStatus] }}
              </el-tag>
            </template>
          </el-table-column>
          <el-table-column
            prop="templateName"
            label="表单模板"
            min-width="150"
            show-overflow-tooltip
          />
          <el-table-column label="更新时间" width="160">
            <template #default="{ row }">
              <span class="muted">{{ formatDate(row.updatedAt) }}</span>
            </template>
          </el-table-column>
          <template #empty>
            <div class="empty-block">
              <span>暂无受试者，创建后即可开始录入。</span>
              <el-button type="primary" size="small" @click="createSubject">
                新建受试者
              </el-button>
            </div>
          </template>
        </el-table>
      </section>

      <section class="panel">
        <header class="panel-header">
          <h3>表单模板</h3>
          <el-button text type="primary" @click="router.push('/templates')">
            管理
          </el-button>
        </header>
        <div class="template-list">
          <div
            v-for="template in publishedTemplates.slice(0, 4)"
            :key="template.id"
            class="template-row"
            @click="router.push(`/designer/${template.id}`)"
          >
            <div class="template-main">
              <strong>{{ template.name }}</strong>
              <span>
                v{{ template.currentVersion }} · {{ template.fieldCount }} 个字段
              </span>
            </div>
            <el-tag
              size="small"
              :type="templateStatusTypes[template.status]"
              effect="light"
            >
              {{ templateStatusLabels[template.status] }}
            </el-tag>
          </div>

          <el-empty
            v-if="publishedTemplates.length === 0"
            description="还没有已发布的表单模板"
            :image-size="70"
          >
            <el-button size="small" type="primary" @click="router.push('/templates')">
              创建模板
            </el-button>
          </el-empty>
        </div>
      </section>
    </div>
  </div>
</template>

<style scoped>
.toolbar-actions {
  display: flex;
  gap: 8px;
}

.metrics {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  border: 1px solid var(--border);
  border-radius: var(--radius);
  background: var(--surface);
}

.metric {
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 18px 22px;
  border-right: 1px solid var(--border);
}

.metric:last-child {
  border-right: 0;
}

.metric-label {
  color: var(--text-secondary);
  font-size: 12px;
}

.metric-value {
  font-size: 24px;
  font-weight: 600;
  line-height: 1;
  color: var(--text);
}

.overview-grid {
  display: grid;
  grid-template-columns: minmax(0, 2.1fr) minmax(280px, 1fr);
  gap: 16px;
  align-items: start;
}

.recent-table {
  width: 100%;
  cursor: pointer;
}

.empty-block {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 10px;
  padding: 18px 0;
  color: var(--text-muted);
  font-size: 13px;
}

.template-list {
  padding: 8px 0;
}

.template-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 12px 18px;
  cursor: pointer;
  border-bottom: 1px solid #f0f3f7;
}

.template-row:last-child {
  border-bottom: 0;
}

.template-row:hover {
  background: var(--surface-muted);
}

.template-main {
  min-width: 0;
}

.template-main strong {
  display: block;
  font-size: 13px;
  font-weight: 500;
  color: var(--text);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.template-main span {
  display: block;
  margin-top: 3px;
  color: var(--text-muted);
  font-size: 12px;
}

@media (max-width: 1100px) {
  .overview-grid {
    grid-template-columns: 1fr;
  }
}

@media (max-width: 720px) {
  .metrics {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  .metric:nth-child(2) {
    border-right: 0;
  }

  .metric:nth-child(1),
  .metric:nth-child(2) {
    border-bottom: 1px solid var(--border);
  }
}
</style>
