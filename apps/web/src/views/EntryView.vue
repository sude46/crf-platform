<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { ElMessage, ElMessageBox } from 'element-plus';
import {
  mergeWithSchema,
  STAGES,
  STAGE_LABELS,
  type FieldError,
  type FieldSchema,
  type SectionSchema,
  type StageKey,
} from '@crf/shared';
import { ArrowLeft } from '@element-plus/icons-vue';
import { getErrorMessage } from '@/api/http';
import DynamicForm from '@/components/DynamicForm.vue';
import { usePermission } from '@/composables/usePermission';
import {
  deleteAttachment,
  downloadAttachment,
  listAttachments,
  previewAttachment,
  uploadAttachment,
  type AttachmentItem,
} from '@/api/attachments';
import {
  fetchEntry,
  reopenSubmission,
  saveSubmission,
  submitSubmission,
  type SubmissionDetail,
} from '@/api/submissions';

const route = useRoute();
const router = useRouter();
const { can } = usePermission();

const subjectId = String(route.params.id ?? '');
const stage = String(route.params.stage ?? '') as StageKey;

const loading = ref(false);
const saving = ref(false);
const submitting = ref(false);
const reopening = ref(false);
const loadError = ref('');

const subjectName = ref('');
const subjectNo = ref('');
const templateName = ref('');
const studyLocked = ref(false);
const studyLockReason = ref('');
const sections = ref<SectionSchema[]>([]);
const submission = ref<SubmissionDetail | null>(null);
const data = ref<Record<string, unknown>>({});
const errors = ref<FieldError[]>([]);
const formRef = ref<{ validate: () => FieldError[] } | null>(null);

const submitted = computed(() => submission.value?.status === 'submitted');
const readonly = computed(
  () => submitted.value || studyLocked.value || !can('submission:write'),
);
const configured = computed(() => sections.value.length > 0);

const stageLabel = computed(() =>
  (STAGE_LABELS as Record<string, string>)[stage] ?? '访视',
);

const statusLabel = computed(() => {
  if (!submission.value) {
    return '未录入';
  }
  return submission.value.status === 'submitted' ? '已提交' : '草稿';
});

const statusType = computed<'info' | 'success' | 'warning'>(() => {
  if (!submission.value) {
    return 'info';
  }
  return submission.value.status === 'submitted' ? 'success' : 'warning';
});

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

const attachments = ref<AttachmentItem[]>([]);
const attachmentLoading = ref(false);
const attachmentFieldKey = ref('');
const attachmentFile = ref<File | null>(null);
const attachmentUploading = ref(false);

function collectFileFields(fields: FieldSchema[]): FieldSchema[] {
  const result: FieldSchema[] = [];
  for (const field of fields) {
    if (field.type === 'file' && !field.archived) {
      result.push(field);
    }
    if (field.fields && field.fields.length > 0) {
      result.push(...collectFileFields(field.fields));
    }
  }
  return result;
}

const fileFields = computed(() =>
  sections.value.flatMap((section) => collectFileFields(section.fields)),
);

function formatSize(size: number): string {
  if (size < 1024) {
    return `${size} B`;
  }
  if (size < 1024 * 1024) {
    return `${(size / 1024).toFixed(1)} KB`;
  }
  return `${(size / 1024 / 1024).toFixed(1)} MB`;
}

async function loadAttachments(): Promise<void> {
  attachmentLoading.value = true;
  try {
    attachments.value = await listAttachments({ subjectId, stage });
  } catch {
    attachments.value = [];
  } finally {
    attachmentLoading.value = false;
  }
}

function onAttachmentChange(file: { raw?: File }): void {
  attachmentFile.value = file.raw ?? null;
}

async function uploadAttachmentFile(): Promise<void> {
  if (!attachmentFile.value) {
    ElMessage.warning('请先选择文件');
    return;
  }
  const field = fileFields.value.find(
    (item) => item.key === attachmentFieldKey.value,
  );
  attachmentUploading.value = true;
  try {
    await uploadAttachment({
      subjectId,
      stage,
      fieldKey: attachmentFieldKey.value,
      fieldLabel: field?.label,
      file: attachmentFile.value,
    });
    ElMessage.success('附件已上传');
    attachmentFile.value = null;
    await loadAttachments();
  } catch (error) {
    ElMessage.error(getErrorMessage(error, '附件上传失败'));
  } finally {
    attachmentUploading.value = false;
  }
}

async function handlePreview(item: AttachmentItem): Promise<void> {
  try {
    if (
      item.mimeType.startsWith('image/') ||
      item.mimeType === 'application/pdf'
    ) {
      await previewAttachment(item.id);
      return;
    }
    await downloadAttachment(item.id, item.originalName);
  } catch (error) {
    ElMessage.error(getErrorMessage(error, '附件打开失败'));
  }
}

async function handleDownload(item: AttachmentItem): Promise<void> {
  try {
    await downloadAttachment(item.id, item.originalName);
  } catch (error) {
    ElMessage.error(getErrorMessage(error, '附件下载失败'));
  }
}

async function removeAttachment(item: AttachmentItem): Promise<void> {
  try {
    await ElMessageBox.confirm(`确认删除附件「${item.originalName}」？`, '删除附件', {
      type: 'warning',
      confirmButtonText: '删除',
      cancelButtonText: '取消',
    });
  } catch {
    return;
  }
  try {
    await deleteAttachment(item.id);
    ElMessage.success('附件已删除');
    await loadAttachments();
  } catch (error) {
    ElMessage.error(getErrorMessage(error, '删除失败'));
  }
}

async function load(): Promise<void> {
  loading.value = true;
  loadError.value = '';
  try {
    const result = await fetchEntry(subjectId, stage);
    subjectName.value = result.subject.name;
    subjectNo.value = result.subject.subjectNo;
    templateName.value = result.subject.templateName;
    studyLocked.value = result.studyLocked;
    studyLockReason.value = result.studyLockReason;
    sections.value = result.sections;
    submission.value = result.submission;
    data.value = mergeWithSchema(
      result.sections,
      result.submission?.data ?? {},
    );
    await loadAttachments();
  } catch (error) {
    loadError.value = getErrorMessage(error, '录入数据加载失败');
    ElMessage.error(loadError.value);
  } finally {
    loading.value = false;
  }
}

function collectErrors(): FieldError[] {
  return formRef.value?.validate() ?? [];
}

async function saveDraft(): Promise<void> {
  saving.value = true;
  try {
    const saved = await saveSubmission({
      subjectId,
      stage,
      data: data.value,
    });
    submission.value = saved;
    ElMessage.success('草稿已保存');
  } catch (error) {
    ElMessage.error(getErrorMessage(error, '保存失败'));
  } finally {
    saving.value = false;
  }
}

async function submit(): Promise<void> {
  const validationErrors = collectErrors();
  errors.value = validationErrors;
  if (validationErrors.length > 0) {
    ElMessage.warning('请先补全必填或格式有误的字段');
    return;
  }

  let password = '';
  try {
    const result = await ElMessageBox.prompt(
      '提交后该阶段数据将锁定。请输入登录密码完成电子签名，签名人与时间会写入稽查轨迹。',
      '电子签名确认',
      {
        confirmButtonText: '签名并提交',
        cancelButtonText: '取消',
        inputType: 'password',
        inputPlaceholder: '请输入登录密码',
        inputValidator: (value) =>
          Boolean(value && value.length >= 6) || '请输入登录密码',
      },
    );
    password = result.value;
  } catch {
    return;
  }

  submitting.value = true;
  try {
    const saved = await saveSubmission({
      subjectId,
      stage,
      data: data.value,
    });
    const submitted = await submitSubmission(saved.id, password);
    submission.value = submitted;
    errors.value = [];
    ElMessage.success('阶段数据已提交并完成电子签名');
  } catch (error) {
    ElMessage.error(getErrorMessage(error, '提交失败'));
  } finally {
    submitting.value = false;
  }
}

async function reopen(): Promise<void> {
  if (!submission.value) {
    return;
  }
  let reason = '';
  try {
    const result = await ElMessageBox.prompt(
      '撤回后该阶段可继续修改。撤回原因将记录在操作日志中，请如实填写。',
      '撤回提交',
      {
        confirmButtonText: '确认撤回',
        cancelButtonText: '取消',
        inputType: 'textarea',
        inputPlaceholder: '例如：随访数据录入有误，需更正后重新提交',
        inputValidator: (value) =>
          Boolean(value && value.trim().length >= 2) ||
          '请填写至少 2 个字的撤回原因',
      },
    );
    reason = result.value.trim();
  } catch {
    return;
  }
  reopening.value = true;
  try {
    const result = await reopenSubmission(submission.value.id, reason);
    submission.value = result;
    ElMessage.success('已撤回，可继续修改');
  } catch (error) {
    ElMessage.error(getErrorMessage(error, '撤回失败'));
  } finally {
    reopening.value = false;
  }
}

onMounted(() => {
  if (!(STAGES as readonly string[]).includes(stage)) {
    ElMessage.error('访视阶段无效');
    void router.replace(`/subjects/${subjectId}`);
    return;
  }
  void load();
});
</script>

<template>
  <div v-loading="loading" class="page">
    <div class="page-toolbar">
      <div class="identity">
        <el-button
          text
          class="back-button"
          @click="router.push(`/subjects/${subjectId}`)"
        >
          <el-icon><ArrowLeft /></el-icon>
          返回受试者
        </el-button>
        <h2 class="entry-title">{{ stageLabel }}录入</h2>
        <el-tag size="small" :type="statusType" effect="light">
          {{ statusLabel }}
        </el-tag>
      </div>

      <div v-if="configured" class="entry-actions">
        <template v-if="submitted">
          <el-button
            v-if="can('submission:reopen') && !studyLocked"
            :loading="reopening"
            @click="reopen"
          >
            撤回修改
          </el-button>
        </template>
        <template v-else-if="can('submission:write') && !studyLocked">
          <el-button :loading="saving" @click="saveDraft">保存草稿</el-button>
          <el-button
            v-if="can('submission:submit')"
            type="primary"
            :loading="submitting"
            @click="submit"
          >
            提交
          </el-button>
        </template>
      </div>
    </div>

    <div v-if="subjectName" class="entry-context">
      <span>受试者：{{ subjectName }}</span>
      <span class="mono">{{ subjectNo }}</span>
      <span class="divider">|</span>
      <span>表单：{{ templateName }}</span>
      <span v-if="readonly && submission?.submittedAt" class="divider">|</span>
      <span v-if="readonly && submission?.submittedAt">
        提交时间：{{ formatDate(submission.submittedAt) }}
      </span>
      <span v-if="submitted && submission?.signedByName" class="divider">|</span>
      <span v-if="submitted && submission?.signedByName">
        电子签名：{{ submission.signedByName }} · {{ formatDate(submission.signedAt) }}
      </span>
    </div>

    <el-alert
      v-if="studyLocked"
      type="warning"
      :closable="false"
      show-icon
      title="该研究项目数据已锁定"
      :description="`锁定原因：${studyLockReason || '未填写'}。解锁前无法保存、提交或撤回。`"
    />

    <el-alert
      v-if="submitted"
      type="success"
      :closable="false"
      show-icon
      title="该阶段已提交，数据为只读。如需修改需填写原因后撤回。"
    />

    <el-alert
      v-else-if="!can('submission:write')"
      type="info"
      :closable="false"
      show-icon
      title="当前角色仅可查看录入数据，无法修改。"
    />

    <el-alert
      v-if="!submitted && submission?.lastReopenReason"
      type="warning"
      :closable="false"
      show-icon
      :title="`该阶段于 ${formatDate(submission.lastReopenedAt)} 被 ${submission.lastReopenByName || '—'} 撤回，原因：${submission.lastReopenReason}`"
    />

    <el-alert
      v-if="errors.length > 0"
      type="error"
      :closable="false"
      show-icon
      title="提交前请修正以下问题"
    >
      <ul class="error-list">
        <li v-for="error in errors.slice(0, 8)" :key="error.path">
          {{ error.label }}：{{ error.message }}
        </li>
      </ul>
    </el-alert>

    <el-empty
      v-if="!loading && !loadError && !configured"
      description="该访视阶段暂未配置表单字段"
    >
      <el-button @click="router.push(`/subjects/${subjectId}`)">
        返回受试者详情
      </el-button>
    </el-empty>

    <div v-else-if="configured" class="panel form-panel">
      <DynamicForm
        ref="formRef"
        v-model="data"
        :sections="sections"
        :stage="stage"
        :disabled="readonly"
      />
    </div>

    <section v-if="subjectName" class="panel attachment-panel">
      <header class="panel-header">
        <h3>附件资料</h3>
        <span class="muted">图片、PDF、Word、Excel，单个不超过 10MB</span>
      </header>
      <div
        v-if="can('submission:write') && !readonly"
        class="attachment-toolbar"
      >
        <el-select
          v-model="attachmentFieldKey"
          class="attachment-field"
          placeholder="关联字段（可选）"
          clearable
        >
          <el-option
            v-for="field in fileFields"
            :key="field.key"
            :label="field.label"
            :value="field.key"
          />
        </el-select>
        <el-upload
          :auto-upload="false"
          :show-file-list="false"
          accept=".png,.jpg,.jpeg,.webp,.gif,.pdf,.doc,.docx,.xls,.xlsx"
          :on-change="onAttachmentChange"
        >
          <el-button>选择文件</el-button>
        </el-upload>
        <span class="attachment-selected">
          {{ attachmentFile?.name || '未选择文件' }}
        </span>
        <el-button
          type="primary"
          :disabled="!attachmentFile"
          :loading="attachmentUploading"
          @click="uploadAttachmentFile"
        >
          上传
        </el-button>
      </div>
      <div v-loading="attachmentLoading" class="attachment-body">
        <ul v-if="attachments.length > 0" class="attachment-list">
          <li v-for="item in attachments" :key="item.id">
            <div class="attachment-info">
              <span class="attachment-name">{{ item.originalName }}</span>
              <span class="attachment-meta">
                {{ item.fieldLabel || '未关联字段' }} · {{ formatSize(item.size) }} ·
                {{ item.uploadedByName || '系统' }} · {{ formatDate(item.createdAt) }}
              </span>
            </div>
            <div class="attachment-actions">
              <el-button
                text
                type="primary"
                size="small"
                @click="handlePreview(item)"
              >
                预览
              </el-button>
              <el-button text size="small" @click="handleDownload(item)">
                下载
              </el-button>
              <el-button
                v-if="can('submission:write') && !readonly"
                text
                type="danger"
                size="small"
                @click="removeAttachment(item)"
              >
                删除
              </el-button>
            </div>
          </li>
        </ul>
        <div v-else-if="!attachmentLoading" class="attachment-empty">
          暂未上传附件
        </div>
      </div>
    </section>
  </div>
</template>

<style scoped>
.identity {
  display: flex;
  align-items: center;
  gap: 12px;
}

.back-button {
  color: var(--text-secondary);
}

.attachment-panel {
  margin-top: 16px;
}

.attachment-toolbar {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 14px 18px;
  border-bottom: 1px solid var(--border);
  flex-wrap: wrap;
}

.attachment-field {
  width: 180px;
}

.attachment-selected {
  color: var(--text-muted);
  font-size: 12px;
  max-width: 240px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.attachment-body {
  min-height: 60px;
}

.attachment-list {
  margin: 0;
  padding: 4px 0;
  list-style: none;
}

.attachment-list li {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 10px 18px;
  border-bottom: 1px solid #f0f3f7;
}

.attachment-list li:last-child {
  border-bottom: 0;
}

.attachment-info {
  min-width: 0;
}

.attachment-name {
  display: block;
  color: var(--text);
  font-size: 13px;
  font-weight: 500;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.attachment-meta {
  display: block;
  margin-top: 3px;
  color: var(--text-muted);
  font-size: 12px;
}

.attachment-actions {
  display: flex;
  align-items: center;
  flex-shrink: 0;
}

.attachment-empty {
  padding: 20px 18px;
  color: var(--text-muted);
  font-size: 13px;
  text-align: center;
}

.entry-title {
  margin: 0;
  font-size: 18px;
  font-weight: 600;
}

.entry-actions {
  display: flex;
  gap: 8px;
}

.entry-context {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px 14px;
  padding: 12px 16px;
  border: 1px solid var(--border);
  border-radius: var(--radius);
  background: var(--surface);
  box-shadow: var(--shadow-sm);
  color: var(--text-secondary);
  font-size: 13px;
}

.divider {
  color: var(--border-strong);
}

.error-list {
  margin: 4px 0 0;
  padding-left: 18px;
  font-size: 12px;
  line-height: 1.8;
}

.form-panel {
  padding: 0;
  border: 0;
  background: transparent;
  box-shadow: none;
}
</style>
