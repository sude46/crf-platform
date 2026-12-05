<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { useRouter } from 'vue-router';
import { ElMessage } from 'element-plus';
import {
  CircleCheck,
  EditPen,
  Finished,
  User,
} from '@element-plus/icons-vue';
import {
  STAGE_LABELS,
  SUBJECT_SEX_LABELS,
  SUBJECT_STATUS_LABELS,
  type StageKey,
  type SubjectStatus,
  type TemplateStatus,
} from '@crf/shared';
import { getErrorMessage } from '@/api/http';
import { listSubjects, type SubjectSummary } from '@/api/subjects';
import { listSubmissions, type SubmissionDetail } from '@/api/submissions';
import { listTemplates, type TemplateSummary } from '@/api/templates';
import { usePermission } from '@/composables/usePermission';

const router = useRouter();
const { can } = usePermission();

const loading = ref(false);
const subjectTotal = ref(0);
const enrolledTotal = ref(0);
const draftTotal = ref(0);
const submittedTotal = ref(0);
const recentSubjects = ref<SubjectSummary[]>([]);
const drafts = ref<SubmissionDetail[]>([]);
const templates = ref<TemplateSummary[]>([]);

const publishedTemplates = computed(() =>
  templates.value.filter((item) => item.status === 'published'),
);

const statusTypes: Record<SubjectStatus, 'info' | 'success' | 'warning' | 'danger'> = {
  screening: 'info',
  enrolled: 'success',
  completed: 'warning',
  withdrawn: 'danger',
  screen_failed: 'danger',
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
  { label: '受试者总数', value: subjectTotal.value, icon: User, hint: '项目在册人数' },
  { label: '已入组', value: enrolledTotal.value, icon: CircleCheck, hint: '状态为已入组' },
  { label: '待提交录入', value: draftTotal.value, icon: EditPen, hint: '已保存草稿' },
  { label: '已提交记录', value: submittedTotal.value, icon: Finished, hint: '已完成阶段' },
]);

const workflow = [
  {
    title: '配置表单模板',
    description: '设计分组、字段与显示规则，发布表单版本。',
    action: '前往表单模板',
    to: '/templates',
  },
  {
    title: '登记受试者',
    description: '选择已发布的模板，建立受试者档案。',
    action: '新建受试者',
    to: '/subjects?create=1',
  },
  {
    title: '按访视录入',
    description: '按入院、术前、术中、术后与随访逐阶段填写。',
    action: '进入受试者',
    to: '/subjects',
  },
  {
    title: '查看与导出',
    description: '在数据管理中筛选、核对并导出 CSV。',
    action: '打开数据管理',
    to: '/data',
  },
];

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
    const [all, enrolled, draftList, submitted, recent, templateList] =
      await Promise.all([
        listSubjects({ page: 1, pageSize: 1 }),
        listSubjects({ status: 'enrolled', page: 1, pageSize: 1 }),
        listSubmissions({ status: 'draft', page: 1, pageSize: 5 }),
        listSubmissions({ status: 'submitted', page: 1, pageSize: 1 }),
        listSubjects({ page: 1, pageSize: 6 }),
        listTemplates(),
      ]);
    subjectTotal.value = all.total;
    enrolledTotal.value = enrolled.total;
    draftTotal.value = draftList.total;
    submittedTotal.value = submitted.total;
    drafts.value = draftList.items;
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

function openDraft(row: SubmissionDetail): void {
  void router.push(`/subjects/${row.subjectId}/stages/${row.stage}`);
}

function createSubject(): void {
  if (!can('subject:write')) {
    return;
  }
  void router.push({ path: '/subjects', query: { create: '1' } });
}

function openTemplate(template: { id: string }): void {
  if (!can('template:write')) {
    return;
  }
  void router.push(`/designer/${template.id}`);
}

onMounted(load);
</script>

<template>
  <div v-loading="loading" class="page">
    <div class="page-toolbar">
      <p class="page-desc">
        汇总项目受试者、录入进度与待办事项，按流程完成数据采集。
      </p>
      <div class="toolbar-actions">
        <el-button @click="router.push('/data')">数据管理</el-button>
        <el-button v-if="can('subject:write')" type="primary" @click="createSubject">
          新建受试者
        </el-button>
      </div>
    </div>

    <section class="metrics">
      <div v-for="item in metrics" :key="item.label" class="metric">
        <div class="metric-icon">
          <el-icon><component :is="item.icon" /></el-icon>
        </div>
        <div class="metric-body">
          <span class="metric-label">{{ item.label }}</span>
          <strong class="metric-value">{{ item.value }}</strong>
          <span class="metric-hint">{{ item.hint }}</span>
        </div>
      </div>
    </section>

    <section class="panel">
      <header class="panel-header">
        <h3>使用流程</h3>
        <span class="muted">从表单配置到数据导出的完整路径</span>
      </header>
      <div class="workflow">
        <button
          v-for="(step, index) in workflow"
          :key="step.title"
          type="button"
          class="workflow-step"
          @click="router.push(step.to)"
        >
          <span class="step-index">{{ index + 1 }}</span>
          <span class="step-body">
            <strong>{{ step.title }}</strong>
            <span class="step-desc">{{ step.description }}</span>
            <span class="step-link">{{ step.action }}</span>
          </span>
        </button>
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
          @row-click="openSubject"
        >
          <el-table-column prop="subjectNo" label="受试者编号" width="132">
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
              <span>还没有受试者，先创建一名受试者开始录入。</span>
              <el-button
                v-if="can('subject:write')"
                type="primary"
                size="small"
                @click="createSubject"
              >
                新建受试者
              </el-button>
            </div>
          </template>
        </el-table>
      </section>

      <div class="side-stack">
        <section class="panel">
          <header class="panel-header">
            <h3>待办录入</h3>
            <span class="muted">{{ draftTotal }} 条草稿</span>
          </header>
          <div v-if="drafts.length > 0" class="draft-list">
            <div
              v-for="item in drafts"
              :key="item.id"
              class="draft-row"
              @click="openDraft(item)"
            >
              <div class="draft-main">
                <strong>{{ item.subjectName || item.subjectNo }}</strong>
                <span>
                  {{ STAGE_LABELS[item.stage as StageKey] }} · 更新于
                  {{ formatDate(item.updatedAt) }}
                </span>
              </div>
              <el-button text type="primary" size="small">继续</el-button>
            </div>
          </div>
          <div v-else class="draft-empty">暂无待提交的录入</div>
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
              @click="openTemplate(template)"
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
              :image-size="60"
            >
              <el-button
                v-if="can('template:write')"
                size="small"
                type="primary"
                @click="router.push('/templates')"
              >
                创建模板
              </el-button>
            </el-empty>
          </div>
        </section>
      </div>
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
  overflow: hidden;
  border: 1px solid var(--border);
  border-radius: var(--radius);
  background: var(--surface);
  box-shadow: var(--shadow-sm);
}

.metric {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 18px 20px;
  border-right: 1px solid var(--border);
  transition: background-color 0.16s ease;
}

.metric:hover {
  background: var(--surface-muted);
}

.metric:last-child {
  border-right: 0;
}

.metric-icon {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 36px;
  height: 36px;
  flex-shrink: 0;
  border-radius: 6px;
  color: var(--primary);
  font-size: 18px;
  background: var(--primary-weak);
  transition:
    background-color 0.16s ease,
    color 0.16s ease;
}

.metric:hover .metric-icon {
  color: var(--primary-hover);
  background: #dfeaf9;
}

.metric-body {
  display: grid;
  gap: 1px;
  min-width: 0;
}

.metric-label {
  color: var(--text-secondary);
  font-size: 12px;
}

.metric-value {
  font-size: 22px;
  font-weight: 600;
  line-height: 1.2;
  color: var(--text);
  font-variant-numeric: tabular-nums;
}

.metric-hint {
  color: var(--text-muted);
  font-size: 11px;
}

.workflow {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
}

.workflow-step {
  display: flex;
  gap: 12px;
  padding: 18px 20px;
  margin: 0;
  border: 0;
  border-right: 1px solid var(--border);
  font: inherit;
  text-align: left;
  background: transparent;
  cursor: pointer;
  transition: background-color 0.16s ease;
}

.workflow-step:last-child {
  border-right: 0;
}

.workflow-step:hover {
  background: var(--surface-muted);
}

.workflow-step:hover .step-index {
  color: #ffffff;
  background: var(--primary);
}

.workflow-step:hover .step-link {
  text-decoration: underline;
}

.step-index {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 22px;
  height: 22px;
  flex-shrink: 0;
  border-radius: 50%;
  color: var(--primary);
  font-size: 12px;
  font-weight: 600;
  background: var(--primary-weak);
  transition:
    background-color 0.16s ease,
    color 0.16s ease;
}

.step-body {
  display: grid;
  gap: 4px;
  min-width: 0;
}

.step-body strong {
  font-size: 13px;
  font-weight: 600;
  color: var(--text);
}

.step-desc {
  color: var(--text-secondary);
  font-size: 12px;
  line-height: 1.5;
}

.step-link {
  color: var(--primary);
  font-size: 12px;
}

.overview-grid {
  display: grid;
  grid-template-columns: minmax(0, 1.9fr) minmax(300px, 1fr);
  gap: 16px;
  align-items: start;
}

.side-stack {
  display: grid;
  gap: 16px;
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

.draft-list {
  padding: 6px 0;
}

.draft-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 10px 18px;
  border-bottom: 1px solid #f0f3f7;
  cursor: pointer;
}

.draft-row:last-child {
  border-bottom: 0;
}

.draft-row:hover {
  background: var(--surface-muted);
}

.draft-main {
  min-width: 0;
}

.draft-main strong {
  display: block;
  font-size: 13px;
  font-weight: 500;
  color: var(--text);
}

.draft-main span {
  display: block;
  margin-top: 3px;
  color: var(--text-muted);
  font-size: 12px;
}

.draft-empty {
  padding: 24px 18px;
  color: var(--text-muted);
  font-size: 13px;
  text-align: center;
}

.template-list {
  padding: 6px 0;
}

.template-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 11px 18px;
  border-bottom: 1px solid #f0f3f7;
  cursor: pointer;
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

  .workflow {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  .workflow-step:nth-child(2) {
    border-right: 0;
  }

  .workflow-step:nth-child(1),
  .workflow-step:nth-child(2) {
    border-bottom: 1px solid var(--border);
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

  .workflow {
    grid-template-columns: 1fr;
  }

  .workflow-step {
    border-right: 0;
    border-bottom: 1px solid var(--border);
  }
}
</style>
