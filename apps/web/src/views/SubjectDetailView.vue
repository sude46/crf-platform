<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { ElMessage, ElMessageBox } from 'element-plus';
import {
  AE_OUTCOMES,
  AE_OUTCOME_LABELS,
  AE_RELATIONS,
  AE_RELATION_LABELS,
  AE_REPORT_STATUSES,
  AE_REPORT_STATUS_LABELS,
  AE_SEVERITIES,
  AE_SEVERITY_LABELS,
  AUDIT_ACTION_LABELS,
  DATA_QUERY_STATUS_LABELS,
  DEVIATION_STATUS_LABELS,
  DEVIATION_TYPES,
  DEVIATION_TYPE_LABELS,
  FOLLOW_UP_STATUS_LABELS,
  STAGES,
  STAGE_LABELS,
  STUDY_CRITERION_TYPE_LABELS,
  SUBJECT_SEX_LABELS,
  SUBJECT_STATUS_LABELS,
  type AdverseEventItem,
  type AeOutcome,
  type AeRelation,
  type AeReportStatus,
  type AeSeverity,
  type AuditLogItem,
  type DeviationItem,
  type DeviationType,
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
import {
  createDeviation,
  deleteDeviation,
  listDeviations,
  resolveDeviation,
} from '@/api/deviations';
import {
  createAdverseEvent,
  deleteAdverseEvent,
  listAdverseEvents,
  updateAdverseEvent,
} from '@/api/adverse-events';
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
  screen_failed: 'danger',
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

const passedCriterionCount = computed(
  () =>
    subject.value?.criterionResults.filter((item) => item.passed).length ?? 0,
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

const deviations = ref<DeviationItem[]>([]);
const deviationLoading = ref(false);
const deviationDialogVisible = ref(false);
const deviationSaving = ref(false);
const deviationForm = reactive({
  type: 'visit_window' as DeviationType,
  occurredAt: '',
  description: '',
  action: '',
});
const resolveDeviationVisible = ref(false);
const resolvingDeviation = ref<DeviationItem | null>(null);
const deviationHandleNote = ref('');
const deviationResolving = ref(false);

const openDeviationCount = computed(
  () => deviations.value.filter((item) => item.status === 'open').length,
);

function openDeviationDialog(): void {
  deviationForm.type = 'visit_window';
  deviationForm.occurredAt = '';
  deviationForm.description = '';
  deviationForm.action = '';
  deviationDialogVisible.value = true;
}

async function submitDeviation(): Promise<void> {
  if (!deviationForm.description.trim()) {
    ElMessage.warning('请填写偏离情况说明');
    return;
  }
  deviationSaving.value = true;
  try {
    await createDeviation({
      subjectId,
      type: deviationForm.type,
      occurredAt: deviationForm.occurredAt,
      description: deviationForm.description.trim(),
      action: deviationForm.action.trim(),
    });
    ElMessage.success('方案偏离已登记');
    deviationDialogVisible.value = false;
    await loadDeviations();
  } catch (error) {
    ElMessage.error(getErrorMessage(error, '登记方案偏离失败'));
  } finally {
    deviationSaving.value = false;
  }
}

function openResolveDeviation(item: DeviationItem): void {
  resolvingDeviation.value = item;
  deviationHandleNote.value = '';
  resolveDeviationVisible.value = true;
}

async function submitResolveDeviation(): Promise<void> {
  if (!resolvingDeviation.value) {
    return;
  }
  if (!deviationHandleNote.value.trim()) {
    ElMessage.warning('请填写处理说明');
    return;
  }
  deviationResolving.value = true;
  try {
    await resolveDeviation(
      resolvingDeviation.value.id,
      deviationHandleNote.value.trim(),
    );
    ElMessage.success('方案偏离已处理');
    resolveDeviationVisible.value = false;
    await loadDeviations();
  } catch (error) {
    ElMessage.error(getErrorMessage(error, '处理方案偏离失败'));
  } finally {
    deviationResolving.value = false;
  }
}

async function removeDeviation(item: DeviationItem): Promise<void> {
  try {
    await ElMessageBox.confirm('删除后该方案偏离记录不可恢复，确认删除？', '删除方案偏离', {
      type: 'warning',
      confirmButtonText: '删除',
      cancelButtonText: '取消',
    });
  } catch {
    return;
  }
  try {
    await deleteDeviation(item.id);
    ElMessage.success('方案偏离已删除');
    await loadDeviations();
  } catch (error) {
    ElMessage.error(getErrorMessage(error, '删除失败'));
  }
}

async function loadDeviations(): Promise<void> {
  deviationLoading.value = true;
  try {
    deviations.value = await listDeviations(subjectId);
  } catch {
    deviations.value = [];
  } finally {
    deviationLoading.value = false;
  }
}

const adverseEvents = ref<AdverseEventItem[]>([]);
const aeLoading = ref(false);
const aeDialogVisible = ref(false);
const aeSaving = ref(false);
const editingAeId = ref<string | null>(null);
const aeForm = reactive({
  term: '',
  startDate: '',
  endDate: '',
  severity: 'mild' as AeSeverity,
  serious: false,
  relation: 'unrelated' as AeRelation,
  treatment: '',
  outcome: 'ongoing' as AeOutcome,
  reportStatus: 'not_reported' as AeReportStatus,
  reportNote: '',
});

const seriousAeCount = computed(
  () => adverseEvents.value.filter((item) => item.serious).length,
);

function resetAeForm(): void {
  aeForm.term = '';
  aeForm.startDate = '';
  aeForm.endDate = '';
  aeForm.severity = 'mild';
  aeForm.serious = false;
  aeForm.relation = 'unrelated';
  aeForm.treatment = '';
  aeForm.outcome = 'ongoing';
  aeForm.reportStatus = 'not_reported';
  aeForm.reportNote = '';
}

function openAeDialog(item?: AdverseEventItem): void {
  resetAeForm();
  if (item) {
    editingAeId.value = item.id;
    aeForm.term = item.term;
    aeForm.startDate = item.startDate;
    aeForm.endDate = item.endDate;
    aeForm.severity = item.severity;
    aeForm.serious = item.serious;
    aeForm.relation = item.relation;
    aeForm.treatment = item.treatment;
    aeForm.outcome = item.outcome;
    aeForm.reportStatus = item.reportStatus;
    aeForm.reportNote = item.reportNote;
  } else {
    editingAeId.value = null;
  }
  aeDialogVisible.value = true;
}

async function submitAe(): Promise<void> {
  if (!aeForm.term.trim()) {
    ElMessage.warning('请填写不良事件名称');
    return;
  }
  aeSaving.value = true;
  try {
    const payload = {
      term: aeForm.term.trim(),
      startDate: aeForm.startDate,
      endDate: aeForm.endDate,
      severity: aeForm.severity,
      serious: aeForm.serious,
      relation: aeForm.relation,
      treatment: aeForm.treatment.trim(),
      outcome: aeForm.outcome,
      reportStatus: aeForm.reportStatus,
      reportNote: aeForm.reportNote.trim(),
    };
    if (editingAeId.value) {
      await updateAdverseEvent(editingAeId.value, payload);
      ElMessage.success('不良事件已更新');
    } else {
      await createAdverseEvent({ subjectId, ...payload });
      ElMessage.success('不良事件已登记');
    }
    aeDialogVisible.value = false;
    await loadAdverseEvents();
  } catch (error) {
    ElMessage.error(getErrorMessage(error, '保存不良事件失败'));
  } finally {
    aeSaving.value = false;
  }
}

async function removeAe(item: AdverseEventItem): Promise<void> {
  try {
    await ElMessageBox.confirm(
      `删除不良事件「${item.term}」后不可恢复，确认删除？`,
      '删除不良事件',
      {
        type: 'warning',
        confirmButtonText: '删除',
        cancelButtonText: '取消',
      },
    );
  } catch {
    return;
  }
  try {
    await deleteAdverseEvent(item.id);
    ElMessage.success('不良事件已删除');
    await loadAdverseEvents();
  } catch (error) {
    ElMessage.error(getErrorMessage(error, '删除失败'));
  }
}

async function loadAdverseEvents(): Promise<void> {
  aeLoading.value = true;
  try {
    adverseEvents.value = await listAdverseEvents(subjectId);
  } catch {
    adverseEvents.value = [];
  } finally {
    aeLoading.value = false;
  }
}

function severityType(value: AeSeverity): 'info' | 'warning' | 'danger' {
  if (value === 'severe') {
    return 'danger';
  }
  return value === 'moderate' ? 'warning' : 'info';
}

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
    await loadDeviations();
    await loadAdverseEvents();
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

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (char) => {
    const map: Record<string, string> = {
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#39;',
    };
    return map[char] ?? char;
  });
}

function printAuditReport(): void {
  const current = subject.value;
  if (!current) {
    return;
  }
  const rows = auditLogs.value
    .map(
      (log) => `<tr>
        <td>${escapeHtml(formatDate(log.createdAt))}</td>
        <td>${escapeHtml(AUDIT_ACTION_LABELS[log.action])}</td>
        <td>${escapeHtml(log.fieldLabel || '—')}</td>
        <td>${escapeHtml(log.oldValue || '空')}</td>
        <td>${escapeHtml(log.newValue || '空')}</td>
        <td>${escapeHtml(log.reason || '')}</td>
        <td>${escapeHtml(log.operatorName || '系统')}</td>
      </tr>`,
    )
    .join('');
  const generatedAt = new Date().toLocaleString('zh-CN', { hour12: false });
  const win = window.open('', '_blank', 'width=1024,height=768');
  if (!win) {
    ElMessage.warning('浏览器拦截了打印窗口，请允许弹窗后重试');
    return;
  }
  win.document.write(`<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8" />
<title>稽查报告 ${escapeHtml(current.subjectNo)}</title>
<style>
  body { font-family: "Microsoft YaHei", "PingFang SC", Arial, sans-serif; color: #1f2937; margin: 32px; }
  h1 { font-size: 22px; margin: 0 0 6px; }
  .sub { color: #6b7280; font-size: 12px; margin-bottom: 18px; }
  .info { display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px 18px; font-size: 13px; margin-bottom: 22px; }
  .info span { color: #6b7280; }
  .info strong { color: #111827; font-weight: 500; }
  table { width: 100%; border-collapse: collapse; font-size: 11.5px; }
  th, td { border: 1px solid #d6dde6; padding: 6px 8px; text-align: left; vertical-align: top; }
  th { background: #f3f6fa; font-weight: 600; }
  tr:nth-child(even) td { background: #fafbfd; }
  .footer { margin-top: 18px; color: #6b7280; font-size: 11px; }
  @media print { body { margin: 12mm; } }
</style>
</head>
<body>
  <h1>临床试验稽查报告</h1>
  <div class="sub">由 CRF 数据采集平台生成 · 生成时间 ${escapeHtml(generatedAt)}</div>
  <div class="info">
    <div><span>受试者编号</span><br /><strong>${escapeHtml(current.subjectNo)}</strong></div>
    <div><span>姓名</span><br /><strong>${escapeHtml(current.name)}</strong></div>
    <div><span>研究项目</span><br /><strong>${escapeHtml(current.studyName || '未关联')}</strong></div>
    <div><span>受试者状态</span><br /><strong>${escapeHtml(SUBJECT_STATUS_LABELS[current.status])}</strong></div>
    <div><span>筛选日期</span><br /><strong>${escapeHtml(current.screeningDate || '—')}</strong></div>
    <div><span>入组日期</span><br /><strong>${escapeHtml(current.enrollmentDate || '—')}</strong></div>
  </div>
  <table>
    <thead>
      <tr><th>时间</th><th>操作</th><th>字段</th><th>旧值</th><th>新值</th><th>原因</th><th>操作人</th></tr>
    </thead>
    <tbody>${rows || '<tr><td colspan="7">暂无操作记录</td></tr>'}</tbody>
  </table>
  <div class="footer">本报告包含最近 ${auditLogs.value.length} 条字段级变更记录，完整轨迹可通过系统导出 CSV 获取。</div>
</body>
</html>`);
  win.document.close();
  win.focus();
  setTimeout(() => win.print(), 400);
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
        :disabled="subject.studyLocked"
        @click="router.push({ path: '/subjects', query: { edit: subject.id } })"
      >
        编辑信息
      </el-button>
    </div>

    <template v-if="subject">
      <el-alert
        v-if="subject.studyLocked"
        class="lock-alert"
        type="warning"
        :closable="false"
        show-icon
        title="该研究项目数据已锁定"
        :description="`锁定原因：${subject.studyLockReason || '未填写'}。解锁前无法录入、提交、撤回或处理质疑。`"
      />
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

      <section
        v-if="
          subject.criterionResults.length > 0 || subject.screenFailureReason
        "
        class="panel"
      >
        <header class="panel-header">
          <h3>入排标准与筛选</h3>
          <span class="muted">
            {{ passedCriterionCount }} / {{ subject.criterionResults.length }} 条符合
          </span>
        </header>
        <div class="panel-body">
          <ul class="criteria-result-list">
            <li
              v-for="item in subject.criterionResults"
              :key="item.criterionId"
              :class="{ 'is-failed': !item.passed }"
            >
              <el-tag
                size="small"
                :type="item.passed ? 'success' : 'danger'"
                effect="light"
              >
                {{ item.passed ? '符合' : '不符合' }}
              </el-tag>
              <span class="criteria-result-type">
                {{ STUDY_CRITERION_TYPE_LABELS[item.type] }}
              </span>
              <span class="criteria-result-text">{{ item.text }}</span>
            </li>
          </ul>
          <p v-if="subject.screenFailureReason" class="criteria-failure">
            筛选失败原因：{{ subject.screenFailureReason }}
          </p>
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
                :disabled="subject.studyLocked"
                @click="openEntry(stage.stage)"
              >
                开始录入
              </el-button>
              <el-button
                v-else-if="stageFieldCount(stage.stage) > 0 && stage.status === 'draft'"
                type="primary"
                size="small"
                :disabled="subject.studyLocked"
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
            :disabled="subject.studyLocked"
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
                v-if="can('query:resolve') && query.status === 'open' && !subject.studyLocked"
                text
                type="primary"
                size="small"
                @click="openResolveDialog(query)"
              >
                标记解决
              </el-button>
              <el-button
                v-else-if="can('query:resolve') && !subject.studyLocked"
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

      <section v-loading="deviationLoading" class="panel">
        <header class="panel-header">
          <h3>
            方案偏离
            <span v-if="openDeviationCount > 0" class="query-count">
              {{ openDeviationCount }}
            </span>
          </h3>
          <el-button
            v-if="can('subject:write')"
            size="small"
            type="primary"
            plain
            :disabled="subject.studyLocked"
            @click="openDeviationDialog"
          >
            登记偏离
          </el-button>
        </header>

        <ul v-if="deviations.length > 0" class="deviation-list">
          <li
            v-for="item in deviations"
            :key="item.id"
            class="deviation-item"
            :class="{ 'is-handled': item.status === 'handled' }"
          >
            <div class="query-head">
              <el-tag
                size="small"
                :type="item.status === 'open' ? 'warning' : 'success'"
                effect="light"
              >
                {{ DEVIATION_STATUS_LABELS[item.status] }}
              </el-tag>
              <span class="query-stage">{{ DEVIATION_TYPE_LABELS[item.type] }}</span>
              <span v-if="item.occurredAt" class="query-field">
                发生 {{ item.occurredAt }}
              </span>
              <span class="query-time">{{ formatDate(item.createdAt) }}</span>
            </div>
            <p class="query-message">{{ item.description }}</p>
            <p v-if="item.action" class="deviation-action">
              处理措施：{{ item.action }}
            </p>
            <div class="query-foot">
              <span class="query-meta">
                {{ item.createdByName || '系统' }} 登记
              </span>
              <span v-if="item.handleNote" class="query-resolution">
                处理：{{ item.handleNote }}（{{ item.handledByName || '—' }}）
              </span>
              <el-button
                v-if="can('subject:write') && item.status === 'open' && !subject.studyLocked"
                text
                type="primary"
                size="small"
                @click="openResolveDeviation(item)"
              >
                标记处理
              </el-button>
              <el-button
                v-if="can('subject:write') && !subject.studyLocked"
                text
                type="danger"
                size="small"
                @click="removeDeviation(item)"
              >
                删除
              </el-button>
            </div>
          </li>
        </ul>
        <div v-else class="query-empty">
          暂无方案偏离记录。访视超窗、漏做检查或用药不合规时在此登记。
        </div>
      </section>

      <section v-loading="aeLoading" class="panel">
        <header class="panel-header">
          <h3>
            不良事件 / SAE
            <span v-if="seriousAeCount > 0" class="sae-count">
              {{ seriousAeCount }} 例 SAE
            </span>
          </h3>
          <el-button
            v-if="can('subject:write')"
            size="small"
            type="primary"
            plain
            :disabled="subject.studyLocked"
            @click="openAeDialog()"
          >
            登记不良事件
          </el-button>
        </header>

        <ul v-if="adverseEvents.length > 0" class="deviation-list">
          <li
            v-for="item in adverseEvents"
            :key="item.id"
            class="deviation-item"
            :class="{ 'is-sae': item.serious }"
          >
            <div class="query-head">
              <el-tag v-if="item.serious" type="danger" size="small" effect="dark">
                SAE
              </el-tag>
              <span class="query-stage">{{ item.term }}</span>
              <el-tag
                size="small"
                :type="severityType(item.severity)"
                effect="light"
              >
                {{ AE_SEVERITY_LABELS[item.severity] }}
              </el-tag>
              <span v-if="item.startDate" class="query-field">
                {{ item.startDate }}
                {{ item.endDate ? `至 ${item.endDate}` : '起' }}
              </span>
              <span class="query-time">{{ formatDate(item.createdAt) }}</span>
            </div>
            <p class="query-message">
              与试验相关性：{{ AE_RELATION_LABELS[item.relation] }}；转归：{{
                AE_OUTCOME_LABELS[item.outcome]
              }}
            </p>
            <p v-if="item.treatment" class="deviation-action">
              处理措施：{{ item.treatment }}
            </p>
            <div class="query-foot">
              <span class="query-meta">
                {{ item.createdByName || '系统' }} 登记
              </span>
              <el-tag
                size="small"
                :type="item.reportStatus === 'not_reported' ? 'warning' : 'success'"
                effect="light"
              >
                {{ AE_REPORT_STATUS_LABELS[item.reportStatus] }}
              </el-tag>
              <span v-if="item.reportNote" class="query-resolution">
                {{ item.reportNote }}
              </span>
              <el-button
                v-if="can('subject:write') && !subject.studyLocked"
                text
                type="primary"
                size="small"
                @click="openAeDialog(item)"
              >
                编辑
              </el-button>
              <el-button
                v-if="can('subject:write') && !subject.studyLocked"
                text
                type="danger"
                size="small"
                @click="removeAe(item)"
              >
                删除
              </el-button>
            </div>
          </li>
        </ul>
        <div v-else class="query-empty">
          暂未登记不良事件。发生 SAE 时请及时记录、跟踪转归并上报。
        </div>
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
            <el-button size="small" type="primary" plain @click="printAuditReport">
              打印稽查报告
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

    <el-dialog v-model="deviationDialogVisible" title="登记方案偏离" width="480px">
      <el-form label-position="top">
        <el-form-item label="偏离类型" required>
          <el-select v-model="deviationForm.type" class="full-width">
            <el-option
              v-for="type in DEVIATION_TYPES"
              :key="type"
              :label="DEVIATION_TYPE_LABELS[type]"
              :value="type"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="发生日期">
          <el-date-picker
            v-model="deviationForm.occurredAt"
            type="date"
            value-format="YYYY-MM-DD"
            placeholder="选择发生日期"
            class="full-width"
          />
        </el-form-item>
        <el-form-item label="偏离情况说明" required>
          <el-input
            v-model="deviationForm.description"
            type="textarea"
            :rows="3"
            maxlength="1000"
            show-word-limit
            placeholder="例如：随访2 超出计划窗口 10 天"
          />
        </el-form-item>
        <el-form-item label="已采取的处理措施">
          <el-input
            v-model="deviationForm.action"
            type="textarea"
            :rows="2"
            maxlength="1000"
            show-word-limit
            placeholder="选填，例如：已联系受试者补做检查"
          />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="deviationDialogVisible = false">取消</el-button>
        <el-button
          type="primary"
          :loading="deviationSaving"
          @click="submitDeviation"
        >
          登记偏离
        </el-button>
      </template>
    </el-dialog>

    <el-dialog
      v-model="resolveDeviationVisible"
      title="处理方案偏离"
      width="460px"
    >
      <p v-if="resolvingDeviation" class="resolve-context">
        {{ DEVIATION_TYPE_LABELS[resolvingDeviation.type] }}：{{
          resolvingDeviation.description
        }}
      </p>
      <el-input
        v-model="deviationHandleNote"
        type="textarea"
        :rows="3"
        maxlength="1000"
        show-word-limit
        placeholder="填写处理结论或后续改进措施"
      />
      <template #footer>
        <el-button @click="resolveDeviationVisible = false">取消</el-button>
        <el-button
          type="primary"
          :loading="deviationResolving"
          @click="submitResolveDeviation"
        >
          确认处理
        </el-button>
      </template>
    </el-dialog>

    <el-dialog
      v-model="aeDialogVisible"
      :title="editingAeId ? '编辑不良事件' : '登记不良事件'"
      width="520px"
    >
      <el-form label-position="top">
        <el-form-item label="事件名称" required>
          <el-input
            v-model="aeForm.term"
            placeholder="例如：术后发热"
            maxlength="200"
          />
        </el-form-item>
        <el-form-item label="是否 SAE">
          <el-radio-group v-model="aeForm.serious">
            <el-radio :value="false">一般不良事件</el-radio>
            <el-radio :value="true">严重不良事件（SAE）</el-radio>
          </el-radio-group>
        </el-form-item>
        <div class="ae-row">
          <el-form-item label="严重程度">
            <el-select v-model="aeForm.severity" class="full-width">
              <el-option
                v-for="value in AE_SEVERITIES"
                :key="value"
                :label="AE_SEVERITY_LABELS[value]"
                :value="value"
              />
            </el-select>
          </el-form-item>
          <el-form-item label="与试验相关性">
            <el-select v-model="aeForm.relation" class="full-width">
              <el-option
                v-for="value in AE_RELATIONS"
                :key="value"
                :label="AE_RELATION_LABELS[value]"
                :value="value"
              />
            </el-select>
          </el-form-item>
        </div>
        <div class="ae-row">
          <el-form-item label="开始日期">
            <el-date-picker
              v-model="aeForm.startDate"
              type="date"
              value-format="YYYY-MM-DD"
              placeholder="开始日期"
              class="full-width"
            />
          </el-form-item>
          <el-form-item label="结束日期">
            <el-date-picker
              v-model="aeForm.endDate"
              type="date"
              value-format="YYYY-MM-DD"
              placeholder="结束日期"
              class="full-width"
            />
          </el-form-item>
        </div>
        <el-form-item label="转归">
          <el-select v-model="aeForm.outcome" class="full-width">
            <el-option
              v-for="value in AE_OUTCOMES"
              :key="value"
              :label="AE_OUTCOME_LABELS[value]"
              :value="value"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="处理措施">
          <el-input
            v-model="aeForm.treatment"
            type="textarea"
            :rows="2"
            maxlength="1000"
            show-word-limit
            placeholder="选填，例如：对症处理后缓解"
          />
        </el-form-item>
        <div class="ae-row">
          <el-form-item label="上报状态">
            <el-select v-model="aeForm.reportStatus" class="full-width">
              <el-option
                v-for="value in AE_REPORT_STATUSES"
                :key="value"
                :label="AE_REPORT_STATUS_LABELS[value]"
                :value="value"
              />
            </el-select>
          </el-form-item>
          <el-form-item label="上报说明">
            <el-input
              v-model="aeForm.reportNote"
              placeholder="报告编号或上报日期"
              maxlength="500"
            />
          </el-form-item>
        </div>
      </el-form>
      <template #footer>
        <el-button @click="aeDialogVisible = false">取消</el-button>
        <el-button type="primary" :loading="aeSaving" @click="submitAe">
          {{ editingAeId ? '保存' : '登记' }}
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

.lock-alert {
  margin-bottom: 16px;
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

.criteria-result-list {
  display: grid;
  gap: 8px;
  margin: 0;
  padding: 0;
  list-style: none;
}

.criteria-result-list li {
  display: flex;
  align-items: flex-start;
  gap: 8px;
  font-size: 13px;
  line-height: 1.6;
}

.criteria-result-type {
  flex-shrink: 0;
  color: var(--primary);
  font-size: 11px;
  line-height: 20px;
}

.criteria-result-text {
  color: var(--text-secondary);
}

.criteria-failure {
  margin: 12px 0 0;
  padding: 10px 12px;
  border-radius: var(--radius-sm);
  color: #9c2f22;
  font-size: 12.5px;
  line-height: 1.6;
  background: #fdf0ee;
}

.deviation-list {
  margin: 0;
  padding: 6px 0;
  list-style: none;
}

.deviation-item {
  padding: 12px 18px;
  border-bottom: 1px solid #f0f3f7;
}

.deviation-item:last-child {
  border-bottom: 0;
}

.deviation-item.is-handled {
  background: var(--surface-muted);
}

.deviation-action {
  margin: 4px 0 0;
  color: var(--text-muted);
  font-size: 12px;
  line-height: 1.6;
}

.deviation-item.is-sae {
  border-left: 3px solid var(--danger);
}

.sae-count {
  display: inline-flex;
  align-items: center;
  min-width: 18px;
  height: 18px;
  padding: 0 6px;
  margin-left: 6px;
  border-radius: 9px;
  color: #9c2f22;
  font-size: 11px;
  font-weight: 600;
  background: #fdecea;
  vertical-align: 1px;
}

.ae-row {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px;
}

.ae-row :deep(.el-form-item) {
  margin-bottom: 18px;
}
</style>
