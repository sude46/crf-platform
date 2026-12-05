<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { ElMessage, ElMessageBox } from 'element-plus';
import {
  AUDIT_ACTION_LABELS,
  DATA_QUERY_STATUS_LABELS,
  FOLLOW_UP_STATUS_LABELS,
  STAGES,
  STAGE_LABELS,
  SUBJECT_SEX_LABELS,
  SUBJECT_STATUS_LABELS,
  type AuditLogItem,
  type FollowUpPlanItem,
  type SectionSchema,
  type StageKey,
  type SubjectSex,
  type SubjectStatus,
} from '@crf/shared';
import { ArrowLeft } from '@element-plus/icons-vue';
import { getErrorMessage } from '@/api/http';
import { downloadAuditCsv, listAuditLogs } from '@/api/audit';
import { getSubject, type SubjectDetail } from '@/api/subjects';
import { getTemplateVersion } from '@/api/templates';
import {
  createDataQuery,
  reopenDataQuery,
  resolveDataQuery,
  type DataQueryItem,
} from '@/api/queries';
import { usePermission } from '@/composables/usePermission';

const route = useRoute();
const router = useRouter();
const { can } = usePermission();
const subjectId = String(route.params.id ?? '');

const loading = ref(false);
const subject = ref<SubjectDetail | null>(null);
const sections = ref<SectionSchema[]>([]);
const auditLogs = ref<AuditLogItem[]>([]);
const auditLoading = ref(false);
const auditExporting = ref(false);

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

const followUpPlanMap = computed(() => {
  const map = new Map<string, FollowUpPlanItem>();
  for (const item of subject.value?.followUpPlan ?? []) {
    map.set(item.stage, item);
  }
  return map;
});

const openQueryCount = computed(
  () => subject.value?.queries.filter((item) => item.status === 'open').length ?? 0,
);

const screeningDays = computed(() => {
  const screening = subject.value?.screeningDate;
  const enrollment = subject.value?.enrollmentDate;
  if (!screening || !enrollment) {
    return null;
  }
  const start = new Date(`${screening}T00:00:00`);
  const end = new Date(`${enrollment}T00:00:00`);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) {
    return null;
  }
  return Math.max(
    0,
    Math.round((end.getTime() - start.getTime()) / (24 * 60 * 60 * 1000)),
  );
});

const queryDialogVisible = ref(false);
const querySaving = ref(false);
const queryForm = reactive({
  stage: 'admission' as StageKey,
  fieldLabel: '',
  message: '',
});

const resolveDialogVisible = ref(false);
const resolveSaving = ref(false);
const resolvingQuery = ref<DataQueryItem | null>(null);
const resolveForm = reactive({ resolution: '' });

function followUpPlanFor(stage: string): FollowUpPlanItem | undefined {
  return followUpPlanMap.value.get(stage);
}

function followUpStatusLabel(stage: string): string {
  const plan = followUpPlanFor(stage);
  return plan ? FOLLOW_UP_STATUS_LABELS[plan.status] : '';
}

function openQueryDialog(): void {
  const first =
    subject.value?.stages.find((stage) => stage.status !== 'empty') ??
    subject.value?.stages[0];
  queryForm.stage = (first?.stage ?? 'admission') as StageKey;
  queryForm.fieldLabel = '';
  queryForm.message = '';
  queryDialogVisible.value = true;
}

async function submitQuery(): Promise<void> {
  if (!subject.value) {
    return;
  }
  if (!queryForm.message.trim()) {
    ElMessage.warning('请填写质疑内容');
    return;
  }
  querySaving.value = true;
  try {
    await createDataQuery({
      subjectId: subject.value.id,
      stage: queryForm.stage,
      fieldLabel: queryForm.fieldLabel.trim(),
      message: queryForm.message.trim(),
    });
    ElMessage.success('数据质疑已发起');
    queryDialogVisible.value = false;
    await load();
  } catch (error) {
    ElMessage.error(getErrorMessage(error, '发起质疑失败'));
  } finally {
    querySaving.value = false;
  }
}

function openResolveDialog(query: DataQueryItem): void {
  resolvingQuery.value = query;
  resolveForm.resolution = '';
  resolveDialogVisible.value = true;
}

async function submitResolve(): Promise<void> {
  if (!resolvingQuery.value) {
    return;
  }
  if (!resolveForm.resolution.trim()) {
    ElMessage.warning('请填写处理说明');
    return;
  }
  resolveSaving.value = true;
  try {
    await resolveDataQuery(
      resolvingQuery.value.id,
      resolveForm.resolution.trim(),
    );
    ElMessage.success('质疑已标记为解决');
    resolveDialogVisible.value = false;
    await load();
  } catch (error) {
    ElMessage.error(getErrorMessage(error, '处理质疑失败'));
  } finally {
    resolveSaving.value = false;
  }
}

async function reopenQuery(query: DataQueryItem): Promise<void> {
  try {
    await ElMessageBox.confirm('重新打开后该质疑将回到待处理状态，确认？', '重新打开质疑', {
      type: 'warning',
      confirmButtonText: '重新打开',
      cancelButtonText: '取消',
    });
  } catch {
    return;
  }
  try {
    await reopenDataQuery(query.id);
    ElMessage.success('质疑已重新打开');
    await load();
  } catch (error) {
    ElMessage.error(getErrorMessage(error, '操作失败'));
  }
}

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
    if (can('audit:read')) {
      auditLoading.value = true;
      try {
        const result = await listAuditLogs({ subjectId, pageSize: 50 });
        auditLogs.value = result.items;
      } catch {
        auditLogs.value = [];
      } finally {
        auditLoading.value = false;
      }
    }
  } catch (error) {
    ElMessage.error(getErrorMessage(error, '受试者加载失败'));
  } finally {
    loading.value = false;
  }
}

function stageLabel(stage: string): string {
  return (STAGE_LABELS as Record<string, string>)[stage] ?? stage;
}

async function exportAudit(): Promise<void> {
  auditExporting.value = true;
  try {
    const blob = await downloadAuditCsv({ subjectId });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${subject.value?.subjectNo || 'subject'}-audit-trail.csv`;
    link.click();
    URL.revokeObjectURL(url);
    ElMessage.success('稽查轨迹已导出');
  } catch (error) {
    ElMessage.error(getErrorMessage(error, '导出稽查轨迹失败'));
  } finally {
    auditExporting.value = false;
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
        v-if="subject && can('subject:write')"
        @click="router.push({ path: '/subjects', query: { edit: subject.id } })"
      >
        编辑信息
      </el-button>
    </div>

    <template v-if="subject">
      <section v-if="subject.qualityFlags.length > 0" class="panel quality-panel">
        <header class="panel-header">
          <h3>质控提醒</h3>
          <span class="muted">{{ subject.qualityFlags.length }} 项待关注</span>
        </header>
        <ul class="quality-list">
          <li
            v-for="flag in subject.qualityFlags"
            :key="flag.code"
            :class="`is-${flag.level}`"
          >
            <span class="quality-dot"></span>
            <span>{{ flag.message }}</span>
          </li>
        </ul>
      </section>

      <section class="panel">
        <header class="panel-header">
          <h3>基本信息</h3>
          <span class="muted">
            建档时间 {{ formatDate(subject.createdAt) }}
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
            <el-descriptions-item label="研究项目">
              <span :class="{ muted: !subject.studyName }">
                {{ subject.studyName || '未关联' }}
              </span>
            </el-descriptions-item>
            <el-descriptions-item label="表单模板">
              {{ subject.templateName }}（v{{ subject.templateVersion }}）
            </el-descriptions-item>
            <el-descriptions-item label="状态">
              {{ SUBJECT_STATUS_LABELS[subject.status] }}
            </el-descriptions-item>
            <el-descriptions-item label="筛选日期">
              {{ subject.screeningDate || '—' }}
              <span v-if="screeningDays !== null" class="inline-hint">
                （筛选 {{ screeningDays }} 天）
              </span>
            </el-descriptions-item>
            <el-descriptions-item label="入组日期">
              {{ subject.enrollmentDate || '—' }}
            </el-descriptions-item>
            <el-descriptions-item v-if="subject.withdrawalDate" label="退出日期">
              {{ subject.withdrawalDate }}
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
                  <span
                    v-if="followUpPlanFor(stage.stage)?.plannedDate"
                    class="followup-meta"
                    :class="`is-${followUpPlanFor(stage.stage)?.status}`"
                  >
                    计划随访 {{ followUpPlanFor(stage.stage)?.plannedDate }}（{{
                      followUpStatusLabel(stage.stage)
                    }}）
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

      <section class="panel">
        <header class="panel-header">
          <h3>
            数据质疑
            <span v-if="openQueryCount > 0" class="query-count">
              {{ openQueryCount }}
            </span>
          </h3>
          <el-button
            v-if="can('query:write')"
            size="small"
            type="primary"
            plain
            @click="openQueryDialog"
          >
            发起质疑
          </el-button>
        </header>

        <ul v-if="subject.queries.length > 0" class="query-list">
          <li
            v-for="query in subject.queries"
            :key="query.id"
            class="query-item"
            :class="{ 'is-resolved': query.status === 'resolved' }"
          >
            <div class="query-head">
              <el-tag
                size="small"
                :type="query.status === 'open' ? 'warning' : 'success'"
                effect="light"
              >
                {{ DATA_QUERY_STATUS_LABELS[query.status] }}
              </el-tag>
              <span class="query-stage">{{ STAGE_LABELS[query.stage] }}</span>
              <span v-if="query.fieldLabel" class="query-field">
                {{ query.fieldLabel }}
              </span>
              <span class="query-time">{{ formatDate(query.createdAt) }}</span>
            </div>
            <p class="query-message">{{ query.message }}</p>
            <div class="query-foot">
              <span class="query-meta">
                {{ query.createdByName || '系统' }} 发起
              </span>
              <span v-if="query.resolution" class="query-resolution">
                处理：{{ query.resolution }}（{{ query.resolvedByName || '—' }}）
              </span>
              <el-button
                v-if="can('query:resolve') && query.status === 'open'"
                text
                type="primary"
                size="small"
                @click="openResolveDialog(query)"
              >
                标记解决
              </el-button>
              <el-button
                v-else-if="can('query:resolve')"
                text
                type="primary"
                size="small"
                @click="reopenQuery(query)"
              >
                重新打开
              </el-button>
            </div>
          </li>
        </ul>
        <div v-else class="query-empty">暂无数据质疑，可在核对数据后发起。</div>
      </section>

      <section v-if="can('audit:read')" v-loading="auditLoading" class="panel">
        <header class="panel-header">
          <h3>操作记录</h3>
          <div class="audit-header-actions">
            <span class="muted">字段级变更留痕，最近 {{ auditLogs.length }} 条</span>
            <el-button
              size="small"
              plain
              :loading="auditExporting"
              @click="exportAudit"
            >
              导出稽查轨迹
            </el-button>
          </div>
        </header>

        <ul v-if="auditLogs.length > 0" class="audit-list">
          <li v-for="log in auditLogs" :key="log.id" class="audit-item">
            <div class="audit-head">
              <span class="audit-action">
                {{ AUDIT_ACTION_LABELS[log.action] }}
              </span>
              <span v-if="log.stage" class="audit-stage">
                {{ stageLabel(log.stage) }}
              </span>
              <span class="audit-time">{{ formatDate(log.createdAt) }}</span>
            </div>
            <p class="audit-detail">
              <template v-if="log.fieldLabel">
                {{ log.fieldLabel }}：
                <span class="audit-old">{{ log.oldValue || '空' }}</span>
                <span class="audit-arrow">→</span>
                <span class="audit-new">{{ log.newValue || '空' }}</span>
              </template>
              <template v-else>提交状态或对象整体变更</template>
            </p>
            <p v-if="log.reason" class="audit-reason">
              原因：{{ log.reason }}
            </p>
            <p class="audit-operator">
              {{ log.operatorName || '系统' }} 操作
            </p>
          </li>
        </ul>
        <div v-else class="audit-empty">暂无操作记录。</div>
      </section>
    </template>

    <el-dialog v-model="queryDialogVisible" title="发起数据质疑" width="460px">
      <el-form label-position="top">
        <el-form-item label="访视阶段">
          <el-select v-model="queryForm.stage" class="full-width">
            <el-option
              v-for="stage in STAGES"
              :key="stage"
              :label="STAGE_LABELS[stage]"
              :value="stage"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="关联字段（选填）">
          <el-input
            v-model="queryForm.fieldLabel"
            placeholder="例如：收缩压"
            maxlength="100"
          />
        </el-form-item>
        <el-form-item label="质疑内容" required>
          <el-input
            v-model="queryForm.message"
            type="textarea"
            :rows="3"
            maxlength="500"
            show-word-limit
            placeholder="说明需要核实的问题"
          />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="queryDialogVisible = false">取消</el-button>
        <el-button type="primary" :loading="querySaving" @click="submitQuery">
          发起质疑
        </el-button>
      </template>
    </el-dialog>

    <el-dialog v-model="resolveDialogVisible" title="处理数据质疑" width="460px">
      <p v-if="resolvingQuery" class="resolve-context">
        {{ STAGE_LABELS[resolvingQuery.stage] }}
        <template v-if="resolvingQuery.fieldLabel">
          · {{ resolvingQuery.fieldLabel }}
        </template>
        ：{{ resolvingQuery.message }}
      </p>
      <el-input
        v-model="resolveForm.resolution"
        type="textarea"
        :rows="3"
        maxlength="500"
        show-word-limit
        placeholder="填写核实结果或处理说明"
      />
      <template #footer>
        <el-button @click="resolveDialogVisible = false">取消</el-button>
        <el-button type="primary" :loading="resolveSaving" @click="submitResolve">
          确认解决
        </el-button>
      </template>
    </el-dialog>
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

.inline-hint {
  color: var(--text-muted);
  font-size: 12px;
}

.quality-panel {
  border-color: #f0dfbd;
}

.quality-list {
  display: grid;
  gap: 8px;
  margin: 0;
  padding: 12px 18px 14px;
  list-style: none;
}

.quality-list li {
  display: flex;
  align-items: flex-start;
  gap: 8px;
  color: var(--text-secondary);
  font-size: 13px;
  line-height: 1.6;
}

.quality-list li.is-danger {
  color: #9c2f22;
}

.quality-dot {
  width: 6px;
  height: 6px;
  margin-top: 7px;
  flex-shrink: 0;
  border-radius: 50%;
  background: var(--warning);
}

.quality-list li.is-danger .quality-dot {
  background: var(--danger);
}

.followup-meta.is-submitted {
  color: var(--success);
}

.followup-meta.is-due {
  color: var(--warning);
}

.followup-meta.is-overdue {
  color: var(--danger);
}

.query-count {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 18px;
  height: 18px;
  padding: 0 5px;
  margin-left: 6px;
  border-radius: 9px;
  color: #99620f;
  font-size: 11px;
  font-weight: 600;
  background: #fdf1dd;
  vertical-align: 1px;
}

.query-list {
  margin: 0;
  padding: 6px 0;
  list-style: none;
}

.query-item {
  padding: 12px 18px;
  border-bottom: 1px solid #f0f3f7;
}

.query-item:last-child {
  border-bottom: 0;
}

.query-item.is-resolved {
  background: var(--surface-muted);
}

.query-head {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
}

.query-stage {
  color: var(--text);
  font-size: 12px;
  font-weight: 500;
}

.query-field {
  padding: 1px 6px;
  border-radius: var(--radius-sm);
  color: var(--primary);
  font-size: 11px;
  background: var(--primary-weak);
}

.query-time {
  margin-left: auto;
  color: var(--text-muted);
  font-size: 11px;
}

.query-message {
  margin: 7px 0 0;
  color: var(--text);
  font-size: 13px;
  line-height: 1.6;
}

.query-foot {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px 12px;
  margin-top: 8px;
  color: var(--text-muted);
  font-size: 12px;
}

.query-resolution {
  color: var(--text-secondary);
}

.query-foot .el-button {
  margin-left: auto;
}

.query-empty {
  padding: 22px 18px;
  color: var(--text-muted);
  font-size: 13px;
  text-align: center;
}

.resolve-context {
  margin: 0 0 14px;
  padding: 10px 12px;
  border-radius: 5px;
  background: var(--surface-muted);
  color: var(--text-secondary);
  font-size: 12.5px;
  line-height: 1.6;
}

.full-width {
  width: 100%;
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

.audit-list {
  margin: 0;
  padding: 6px 0;
  list-style: none;
}

.audit-header-actions {
  display: flex;
  align-items: center;
  gap: 12px;
}

.audit-item {
  padding: 12px 18px;
  border-bottom: 1px solid #f0f3f7;
}

.audit-item:last-child {
  border-bottom: 0;
}

.audit-head {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
}

.audit-action {
  color: var(--text);
  font-size: 12.5px;
  font-weight: 500;
}

.audit-stage {
  padding: 1px 6px;
  border-radius: var(--radius-sm);
  color: var(--primary);
  font-size: 11px;
  background: var(--primary-weak);
}

.audit-time {
  margin-left: auto;
  color: var(--text-muted);
  font-size: 11px;
}

.audit-detail {
  margin: 6px 0 0;
  color: var(--text-secondary);
  font-size: 12.5px;
  line-height: 1.6;
  word-break: break-all;
}

.audit-old {
  color: #9c2f22;
  text-decoration: line-through;
}

.audit-arrow {
  margin: 0 4px;
  color: var(--text-muted);
}

.audit-new {
  color: #177a4f;
}

.audit-reason {
  margin: 4px 0 0;
  color: var(--warning);
  font-size: 12px;
  line-height: 1.6;
}

.audit-operator {
  margin: 4px 0 0;
  color: var(--text-muted);
  font-size: 11px;
}

.audit-empty {
  padding: 22px 18px;
  color: var(--text-muted);
  font-size: 13px;
  text-align: center;
}
</style>
