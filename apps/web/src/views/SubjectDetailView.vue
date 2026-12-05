<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { ElMessage } from 'element-plus';
import {
  STAGES,
  STAGE_LABELS,
  SUBJECT_SEX_LABELS,
  SUBJECT_STATUS_LABELS,
  type SectionSchema,
  type SubjectSex,
  type SubjectStatus,
} from '@crf/shared';
import { ArrowLeft } from '@element-plus/icons-vue';
import { getErrorMessage } from '@/api/http';
import { getSubject, type SubjectDetail } from '@/api/subjects';
import { getTemplateVersion } from '@/api/templates';

const route = useRoute();
const router = useRouter();
const subjectId = String(route.params.id ?? '');

const loading = ref(false);
const subject = ref<SubjectDetail | null>(null);
const sections = ref<SectionSchema[]>([]);

const statusTypes: Record<SubjectStatus, 'info' | 'success' | 'warning' | 'danger'> = {
  screening: 'info',
  enrolled: 'success',
  completed: 'warning',
  withdrawn: 'danger',
};

const submittedCount = computed(
  () => subject.value?.stages.filter((stage) => stage.status === 'submitted').length ?? 0,
);

const progressPercent = computed(() =>
  Math.round((submittedCount.value / STAGES.length) * 100),
);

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

function stageFieldCount(stage: string): number {
  return sections.value
    .filter((section) => section.stageScope.includes(stage as never))
    .reduce((total, section) => total + section.fields.length, 0);
}

function stageStatusText(status: string, configured: boolean): string {
  if (!configured) {
    return '未配置';
  }
  if (status === 'submitted') {
    return '已提交';
  }
  if (status === 'draft') {
    return '草稿';
  }
  return '未录入';
}

function stageStatusType(
  status: string,
  configured: boolean,
): 'info' | 'success' | 'warning' {
  if (!configured) {
    return 'info';
  }
  if (status === 'submitted') {
    return 'success';
  }
  if (status === 'draft') {
    return 'warning';
  }
  return 'info';
}

function openEntry(stage: string): void {
  void router.push(`/subjects/${subjectId}/stages/${stage}`);
}

async function load(): Promise<void> {
  loading.value = true;
  try {
    const detail = await getSubject(subjectId);
    subject.value = detail;
    try {
      const version = await getTemplateVersion(
        detail.templateId,
        detail.templateVersion,
      );
      sections.value = version.sections;
    } catch {
      sections.value = [];
    }
  } catch (error) {
    ElMessage.error(getErrorMessage(error, '受试者加载失败'));
  } finally {
    loading.value = false;
  }
}

onMounted(load);
</script>

<template>
  <div v-loading="loading" class="page">
    <div class="page-toolbar">
      <div class="identity">
        <el-button text class="back-button" @click="router.push('/subjects')">
          <el-icon><ArrowLeft /></el-icon>
          返回
        </el-button>
        <template v-if="subject">
          <h2 class="subject-name">{{ subject.name }}</h2>
          <span class="mono subject-no">{{ subject.subjectNo }}</span>
          <el-tag
            size="small"
            :type="statusTypes[subject.status]"
            effect="light"
          >
            {{ SUBJECT_STATUS_LABELS[subject.status] }}
          </el-tag>
        </template>
      </div>
      <el-button
        v-if="subject"
        @click="router.push({ path: '/subjects', query: { edit: subject.id } })"
      >
        编辑信息
      </el-button>
    </div>

    <template v-if="subject">
      <section class="panel">
        <header class="panel-header">
          <h3>基本信息</h3>
          <span class="muted">
            入组时间 {{ formatDate(subject.createdAt) }}
          </span>
        </header>
        <div class="panel-body">
          <el-descriptions :column="3" border size="small">
            <el-descriptions-item label="姓名">
              {{ subject.name }}
            </el-descriptions-item>
            <el-descriptions-item label="性别">
              {{ SUBJECT_SEX_LABELS[subject.sex as SubjectSex] }}
            </el-descriptions-item>
            <el-descriptions-item label="出生日期">
              {{ subject.birthDate || '—' }}
            </el-descriptions-item>
            <el-descriptions-item label="联系电话">
              {{ subject.phone || '—' }}
            </el-descriptions-item>
            <el-descriptions-item label="表单模板">
              {{ subject.templateName }}（v{{ subject.templateVersion }}）
            </el-descriptions-item>
            <el-descriptions-item label="状态">
              {{ SUBJECT_STATUS_LABELS[subject.status] }}
            </el-descriptions-item>
            <el-descriptions-item label="备注" :span="3">
              {{ subject.note || '—' }}
            </el-descriptions-item>
          </el-descriptions>
        </div>
      </section>

      <section class="panel">
        <header class="panel-header">
          <h3>访视阶段</h3>
          <div class="stage-progress">
            <span class="progress-text">
              已完成 {{ submittedCount }} / {{ STAGES.length }} 个阶段
            </span>
            <el-progress
              class="progress-bar"
              :percentage="progressPercent"
              :stroke-width="6"
              :show-text="false"
            />
          </div>
        </header>

        <ul class="stage-list">
          <li
            v-for="(stage, index) in subject.stages"
            :key="stage.stage"
            class="stage-item"
            :class="[
              `is-${stageStatusType(stage.status, stageFieldCount(stage.stage) > 0)}`,
              { 'is-last': index === STAGES.length - 1 },
            ]"
          >
            <div class="stage-index">
              <span>{{ index + 1 }}</span>
            </div>
            <div class="stage-body">
              <div class="stage-title">
                <strong>{{ STAGE_LABELS[stage.stage as keyof typeof STAGE_LABELS] }}</strong>
                <el-tag
                  size="small"
                  :type="stageStatusType(stage.status, stageFieldCount(stage.stage) > 0)"
                  effect="light"
                >
                  {{
                    stageStatusText(
                      stage.status,
                      stageFieldCount(stage.stage) > 0,
                    )
                  }}
                </el-tag>
              </div>
              <div class="stage-meta">
                <template v-if="stageFieldCount(stage.stage) > 0">
                  <span>{{ stageFieldCount(stage.stage) }} 个字段</span>
                  <span>最近更新 {{ formatDate(stage.updatedAt) }}</span>
                  <span v-if="stage.submittedAt">
                    提交于 {{ formatDate(stage.submittedAt) }}
                  </span>
                </template>
                <span v-else>该阶段暂无表单字段</span>
              </div>
            </div>
            <div class="stage-action">
              <el-button
                v-if="stageFieldCount(stage.stage) > 0 && stage.status === 'empty'"
                type="primary"
                plain
                size="small"
                @click="openEntry(stage.stage)"
              >
                开始录入
              </el-button>
              <el-button
                v-else-if="stageFieldCount(stage.stage) > 0 && stage.status === 'draft'"
                type="primary"
                size="small"
                @click="openEntry(stage.stage)"
              >
                继续录入
              </el-button>
              <el-button
                v-else-if="stageFieldCount(stage.stage) > 0"
                size="small"
                @click="openEntry(stage.stage)"
              >
                查看数据
              </el-button>
            </div>
          </li>
        </ul>
      </section>
    </template>
  </div>
</template>

<style scoped>
.identity {
  display: flex;
  align-items: center;
  gap: 12px;
  min-width: 0;
}

.back-button {
  color: var(--text-secondary);
}

.subject-name {
  margin: 0;
  font-size: 18px;
  font-weight: 600;
}

.subject-no {
  color: var(--text-muted);
}

.stage-progress {
  display: flex;
  align-items: center;
  gap: 12px;
}

.progress-text {
  color: var(--text-muted);
  font-size: 12px;
  white-space: nowrap;
}

.progress-bar {
  width: 140px;
}

.stage-list {
  margin: 0;
  padding: 6px 0;
  list-style: none;
}

.stage-item {
  position: relative;
  display: flex;
  align-items: center;
  gap: 16px;
  padding: 14px 22px;
  transition: background-color 0.15s ease;
}

.stage-item:hover {
  background: var(--surface-muted);
}

.stage-item:not(.is-last)::after {
  content: '';
  position: absolute;
  top: 34px;
  bottom: -14px;
  left: 35px;
  width: 1px;
  background: var(--border);
}

.stage-item.is-success:not(.is-last)::after {
  background: #cfe9dc;
}

.stage-index {
  position: relative;
  z-index: 1;
  display: flex;
  align-items: center;
  justify-content: center;
  width: 26px;
  height: 26px;
  flex-shrink: 0;
  border: 1px solid var(--border-strong);
  border-radius: 50%;
  color: var(--text-muted);
  font-size: 12px;
  background: var(--surface);
  transition:
    border-color 0.15s ease,
    color 0.15s ease,
    background-color 0.15s ease;
}

.stage-item.is-success .stage-index {
  border-color: #8fd3b3;
  color: #177a4f;
  background: #e9f7f0;
}

.stage-item.is-warning .stage-index {
  border-color: #eccf9a;
  color: #99620f;
  background: #fdf5e6;
}

.stage-body {
  flex: 1;
  min-width: 0;
}

.stage-title {
  display: flex;
  align-items: center;
  gap: 10px;
}

.stage-title strong {
  font-size: 14px;
  font-weight: 500;
}

.stage-meta {
  display: flex;
  flex-wrap: wrap;
  gap: 4px 16px;
  margin-top: 5px;
  color: var(--text-muted);
  font-size: 12px;
}

.stage-action {
  flex-shrink: 0;
}
</style>
