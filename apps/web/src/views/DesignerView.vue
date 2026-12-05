<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import {
  createEmptyData,
  STAGES,
  STAGE_LABELS,
  type FieldError,
  type FieldSchema,
  type SectionSchema,
  type StageKey,
  type TemplateStatus,
} from '@crf/shared';
import { ElMessage, ElMessageBox } from 'element-plus';
import { getErrorMessage } from '@/api/http';
import {
  getTemplate,
  getTemplateVersion,
  listTemplateVersions,
  publishTemplate,
  updateTemplate,
  type TemplateDetail,
  type TemplateVersionDetail,
  type TemplateVersionSummary,
} from '@/api/templates';
import DynamicForm from '@/components/DynamicForm.vue';
import FieldEditor from '@/components/designer/FieldEditor.vue';

const route = useRoute();
const router = useRouter();
const templateId = String(route.params.id ?? '');

const template = ref<TemplateDetail | null>(null);
const sections = ref<SectionSchema[]>([]);
const loading = ref(false);
const saving = ref(false);
const publishing = ref(false);

const activeSectionIndex = ref<number | null>(null);
const activeFieldIndex = ref<number | null>(null);

const previewStage = ref<StageKey | 'all'>('all');
const previewData = ref<Record<string, unknown>>({});
const previewRef = ref<{ validate: () => FieldError[] } | null>(null);

const versionsVisible = ref(false);
const versions = ref<TemplateVersionSummary[]>([]);
const versionsLoading = ref(false);

const publishDialogVisible = ref(false);
const publishNote = ref('');

const settingsVisible = ref(false);
const settingsForm = reactive({ name: '', description: '' });

const versionPreviewVisible = ref(false);
const selectedVersion = ref<TemplateVersionDetail | null>(null);
const versionPreviewData = ref<Record<string, unknown>>({});

const dragState = ref<{ sectionIndex: number; fieldIndex: number } | null>(null);

const statusLabels: Record<TemplateStatus, string> = {
  draft: '草稿',
  published: '已发布',
  archived: '已归档',
};

const statusTypes: Record<TemplateStatus, 'info' | 'success' | 'warning'> = {
  draft: 'info',
  published: 'success',
  archived: 'warning',
};

const typeLabels: Record<string, string> = {
  text: '文本',
  textarea: '多行文本',
  number: '数字',
  date: '日期',
  datetime: '日期时间',
  radio: '单选',
  checkbox: '多选',
  select: '下拉',
};

const totalFields = computed(() =>
  sections.value.reduce((total, section) => total + section.fields.length, 0),
);

const selectedSection = computed<any>(() => {
  if (activeSectionIndex.value === null) {
    return null;
  }
  return sections.value[activeSectionIndex.value] ?? null;
});

const selectedField = computed<any>(() => {
  if (activeSectionIndex.value === null || activeFieldIndex.value === null) {
    return null;
  }
  return sections.value[activeSectionIndex.value]?.fields[activeFieldIndex.value] ?? null;
});

function formatDate(value: string | null): string {
  if (!value) {
    return '—';
  }
  return new Date(value).toLocaleString('zh-CN', { hour12: false });
}

function selectSection(index: number): void {
  activeSectionIndex.value = index;
  activeFieldIndex.value = null;
}

function selectField(sectionIndex: number, fieldIndex: number): void {
  activeSectionIndex.value = sectionIndex;
  activeFieldIndex.value = fieldIndex;
}

function isSectionActive(index: number): boolean {
  return activeSectionIndex.value === index && activeFieldIndex.value === null;
}

function isFieldActive(sectionIndex: number, fieldIndex: number): boolean {
  return (
    activeSectionIndex.value === sectionIndex &&
    activeFieldIndex.value === fieldIndex
  );
}

async function loadTemplate(showLoading = true): Promise<void> {
  if (showLoading) {
    loading.value = true;
  }
  try {
    const detail = await getTemplate(templateId);
    template.value = detail;
    sections.value = JSON.parse(JSON.stringify(detail.draftSections)) as SectionSchema[];
    previewData.value = createEmptyData(sections.value);
    activeSectionIndex.value = sections.value.length > 0 ? 0 : null;
    activeFieldIndex.value = null;
  } catch (error) {
    ElMessage.error(getErrorMessage(error, '模板加载失败'));
  } finally {
    loading.value = false;
  }
}

function addSection(): void {
  const section: SectionSchema = {
    key: `section_${Date.now().toString(36)}`,
    title: `分组${sections.value.length + 1}`,
    description: '',
    stageScope: ['admission'],
    fields: [],
  };
  sections.value.push(section);
  selectSection(sections.value.length - 1);
}

async function removeSection(): Promise<void> {
  if (activeSectionIndex.value === null) {
    return;
  }
  try {
    await ElMessageBox.confirm('删除分组会同时删除组内字段，确认删除？', '删除分组', {
      type: 'warning',
      confirmButtonText: '删除',
      cancelButtonText: '取消',
    });
  } catch {
    return;
  }
  sections.value.splice(activeSectionIndex.value, 1);
  activeSectionIndex.value = sections.value.length > 0 ? 0 : null;
  activeFieldIndex.value = null;
}

function addField(sectionIndex: number): void {
  const section = sections.value[sectionIndex];
  if (!section) {
    return;
  }
  const field: FieldSchema = {
    key: `field_${Date.now().toString(36)}`,
    label: `字段${section.fields.length + 1}`,
    type: 'text',
    required: false,
    validators: {},
  };
  section.fields.push(field);
  selectField(sectionIndex, section.fields.length - 1);
}

function removeField(): void {
  if (activeSectionIndex.value === null || activeFieldIndex.value === null) {
    return;
  }
  sections.value[activeSectionIndex.value].fields.splice(
    activeFieldIndex.value,
    1,
  );
  activeFieldIndex.value = null;
}

function onDragStart(
  sectionIndex: number,
  fieldIndex: number,
  event: DragEvent,
): void {
  dragState.value = { sectionIndex, fieldIndex };
  event.dataTransfer?.setData('text/plain', `${sectionIndex}:${fieldIndex}`);
}

function onDrop(sectionIndex: number, fieldIndex: number): void {
  const drag = dragState.value;
  dragState.value = null;
  if (!drag || drag.sectionIndex !== sectionIndex) {
    return;
  }
  const fields = sections.value[sectionIndex].fields;
  const [moved] = fields.splice(drag.fieldIndex, 1);
  if (!moved) {
    return;
  }
  fields.splice(fieldIndex, 0, moved);
  selectField(sectionIndex, fieldIndex);
}

async function saveDraft(showMessage = true): Promise<boolean> {
  if (!template.value) {
    return false;
  }
  saving.value = true;
  try {
    const updated = await updateTemplate(template.value.id, {
      name: template.value.name,
      description: template.value.description,
      sections: sections.value,
    });
    template.value = updated;
    if (showMessage) {
      ElMessage.success('草稿已保存');
    }
    return true;
  } catch (error) {
    ElMessage.error(getErrorMessage(error, '保存失败'));
    return false;
  } finally {
    saving.value = false;
  }
}

function openSettings(): void {
  if (!template.value) {
    return;
  }
  settingsForm.name = template.value.name;
  settingsForm.description = template.value.description;
  settingsVisible.value = true;
}

async function saveSettings(): Promise<void> {
  if (!template.value) {
    return;
  }
  if (!settingsForm.name.trim()) {
    ElMessage.warning('请输入模板名称');
    return;
  }
  template.value.name = settingsForm.name.trim();
  template.value.description = settingsForm.description.trim();
  settingsVisible.value = false;
  await saveDraft();
}

function openPublish(): void {
  if (totalFields.value === 0) {
    ElMessage.warning('至少添加一个字段后才能发布');
    return;
  }
  publishNote.value = '';
  publishDialogVisible.value = true;
}

async function confirmPublish(): Promise<void> {
  if (!template.value) {
    return;
  }
  publishing.value = true;
  try {
    const saved = await saveDraft(false);
    if (!saved) {
      return;
    }
    const version = await publishTemplate(
      template.value.id,
      publishNote.value.trim(),
    );
    ElMessage.success(`已发布版本 v${version.version}`);
    publishDialogVisible.value = false;
    await loadTemplate(false);
    versionsVisible.value = true;
    await loadVersions();
  } catch (error) {
    ElMessage.error(getErrorMessage(error, '发布失败'));
  } finally {
    publishing.value = false;
  }
}

async function loadVersions(): Promise<void> {
  versionsLoading.value = true;
  try {
    versions.value = await listTemplateVersions(templateId);
  } catch (error) {
    ElMessage.error(getErrorMessage(error, '版本加载失败'));
  } finally {
    versionsLoading.value = false;
  }
}

async function openVersions(): Promise<void> {
  versionsVisible.value = true;
  await loadVersions();
}

async function previewVersion(version: number): Promise<void> {
  try {
    selectedVersion.value = await getTemplateVersion(templateId, version);
    versionPreviewData.value = {};
    versionPreviewVisible.value = true;
  } catch (error) {
    ElMessage.error(getErrorMessage(error, '版本加载失败'));
  }
}

function checkPreview(): void {
  const errors = previewRef.value?.validate() ?? [];
  if (errors.length === 0) {
    ElMessage.success('当前填写内容校验通过');
    return;
  }
  const first = errors[0];
  ElMessage.warning(
    `发现 ${errors.length} 个问题：${first.label} - ${first.message}`,
  );
}

function backToList(): void {
  void router.push('/templates');
}

onMounted(() => {
  void loadTemplate();
});
</script>

<template>
  <div v-loading="loading" class="designer-shell">
    <header class="designer-header">
      <div class="header-left">
        <el-button text @click="backToList">返回模板</el-button>
        <div class="title-block">
          <div class="title-line">
            <h2>{{ template?.name ?? '模板设计' }}</h2>
            <el-tag
              v-if="template"
              :type="statusTypes[template.status]"
              size="small"
            >
              {{ statusLabels[template.status] }}
            </el-tag>
            <el-tag v-if="template?.hasUnpublishedChanges" type="warning" size="small">
              有未发布修改
            </el-tag>
          </div>
          <p v-if="template">
            v{{ template.currentVersion }} · {{ sections.length }} 个分组 ·
            {{ totalFields }} 个字段
          </p>
        </div>
      </div>

      <div class="header-actions">
        <el-button plain @click="openSettings">模板设置</el-button>
        <el-button plain @click="openVersions">版本历史</el-button>
        <el-button :loading="saving" @click="saveDraft()">保存草稿</el-button>
        <el-button type="primary" @click="openPublish">发布</el-button>
      </div>
    </header>

    <div class="designer-body">
      <aside class="tree-panel">
        <div class="panel-heading">
          <span>表单结构</span>
          <el-button text type="primary" size="small" @click="addSection">
            + 分组
          </el-button>
        </div>

        <div class="tree-scroll">
          <div
            v-for="(section, sectionIndex) in sections"
            :key="section.key"
            class="section-node"
          >
            <div
              class="section-row"
              :class="{ active: isSectionActive(sectionIndex) }"
              @click="selectSection(sectionIndex)"
            >
              <span class="section-title">{{ section.title }}</span>
              <span v-if="section.repeatable" class="repeat-mark">可重复</span>
              <el-button
                text
                size="small"
                class="add-field"
                @click.stop="addField(sectionIndex)"
              >
                + 字段
              </el-button>
            </div>

            <div class="field-list">
              <div
                v-for="(field, fieldIndex) in section.fields"
                :key="field.key"
                class="field-row"
                :class="{ active: isFieldActive(sectionIndex, fieldIndex) }"
                draggable="true"
                @dragstart="onDragStart(sectionIndex, fieldIndex, $event)"
                @dragover.prevent
                @drop.prevent="onDrop(sectionIndex, fieldIndex)"
                @click.stop="selectField(sectionIndex, fieldIndex)"
              >
                <span class="drag-dot">::</span>
                <span class="field-label">{{ field.label }}</span>
                <span class="field-type">{{ typeLabels[field.type] ?? field.type }}</span>
              </div>
              <p v-if="section.fields.length === 0" class="empty-fields">
                暂无字段
              </p>
            </div>
          </div>

          <el-empty
            v-if="sections.length === 0"
            description="还没有分组"
            :image-size="70"
          >
            <el-button size="small" type="primary" @click="addSection">
              新建分组
            </el-button>
          </el-empty>
        </div>
      </aside>

      <main class="preview-panel">
        <div class="preview-toolbar">
          <div class="toolbar-title">
            <strong>实时预览</strong>
            <span>字段修改会立即反映在这里</span>
          </div>
          <div class="toolbar-actions">
            <el-select v-model="previewStage" size="small" class="stage-select">
              <el-option label="全部阶段" value="all" />
              <el-option
                v-for="stage in STAGES"
                :key="stage"
                :label="STAGE_LABELS[stage]"
                :value="stage"
              />
            </el-select>
            <el-button size="small" plain @click="checkPreview">校验</el-button>
          </div>
        </div>

        <div class="preview-canvas">
          <DynamicForm
            ref="previewRef"
            v-model="previewData"
            :sections="sections"
            :stage="previewStage"
          />
        </div>
      </main>

      <aside class="props-panel">
        <template v-if="selectedField">
          <FieldEditor
            :key="selectedField.key"
            :field="selectedField"
            :sections="sections"
            @remove="removeField"
          />
        </template>

        <template v-else-if="selectedSection">
          <div class="section-props">
            <h3>分组设置</h3>
            <el-form label-position="top" size="small">
              <el-form-item label="分组名称">
                <el-input v-model="selectedSection.title" maxlength="50" />
              </el-form-item>
              <el-form-item label="分组说明">
                <el-input v-model="selectedSection.description" type="textarea" :rows="2" />
              </el-form-item>
              <el-form-item label="所属阶段">
                <el-checkbox-group v-model="selectedSection.stageScope">
                  <el-checkbox
                    v-for="stage in STAGES"
                    :key="stage"
                    :value="stage"
                  >
                    {{ STAGE_LABELS[stage] }}
                  </el-checkbox>
                </el-checkbox-group>
              </el-form-item>
              <el-form-item label="可重复分组">
                <el-switch v-model="selectedSection.repeatable" />
                <p class="prop-help">开启后可按多条记录录入，适合并发症等场景。</p>
              </el-form-item>
            </el-form>
            <el-button type="danger" plain class="full" @click="removeSection">
              删除该分组
            </el-button>
          </div>
        </template>

        <el-empty
          v-else
          description="选择左侧分组或字段进行配置"
          :image-size="80"
        />
      </aside>
    </div>

    <el-dialog v-model="settingsVisible" title="模板设置" width="460px">
      <el-form label-position="top">
        <el-form-item label="模板名称" required>
          <el-input v-model="settingsForm.name" maxlength="100" show-word-limit />
        </el-form-item>
        <el-form-item label="模板说明">
          <el-input
            v-model="settingsForm.description"
            type="textarea"
            :rows="3"
            maxlength="500"
            show-word-limit
          />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="settingsVisible = false">取消</el-button>
        <el-button type="primary" @click="saveSettings">保存</el-button>
      </template>
    </el-dialog>

    <el-dialog v-model="publishDialogVisible" title="发布新版本" width="460px">
      <p class="publish-summary">
        本次将发布 {{ sections.length }} 个分组、{{ totalFields }} 个字段。
        发布后已录入的数据仍保留原版本结构。
      </p>
      <el-input
        v-model="publishNote"
        type="textarea"
        :rows="3"
        maxlength="200"
        show-word-limit
        placeholder="填写本次修改说明（可选）"
      />
      <template #footer>
        <el-button @click="publishDialogVisible = false">取消</el-button>
        <el-button type="primary" :loading="publishing" @click="confirmPublish">
          确认发布
        </el-button>
      </template>
    </el-dialog>

    <el-drawer v-model="versionsVisible" title="版本历史" size="420px">
      <div v-loading="versionsLoading" class="version-list">
        <div v-for="version in versions" :key="version.id" class="version-item">
          <div class="version-head">
            <strong>v{{ version.version }}</strong>
            <span>{{ formatDate(version.publishedAt) }}</span>
          </div>
          <p>{{ version.note || '无修改说明' }}</p>
          <div class="version-meta">
            <span>{{ version.sectionCount }} 个分组 · {{ version.fieldCount }} 个字段</span>
            <el-button text type="primary" size="small" @click="previewVersion(version.version)">
              预览
            </el-button>
          </div>
        </div>
        <el-empty v-if="!versionsLoading && versions.length === 0" description="还没有发布版本" />
      </div>
    </el-drawer>

    <el-dialog
      v-model="versionPreviewVisible"
      :title="`版本 v${selectedVersion?.version ?? ''} 预览`"
      width="820px"
      top="6vh"
    >
      <div class="version-preview">
        <DynamicForm
          v-model="versionPreviewData"
          :sections="selectedVersion?.sections ?? []"
          disabled
        />
      </div>
    </el-dialog>
  </div>
</template>

<style scoped>
.designer-shell {
  display: flex;
  flex-direction: column;
  height: 100vh;
  background: var(--app-bg);
}

.designer-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 24px;
  min-height: 60px;
  padding: 12px 24px;
  border-bottom: 1px solid var(--border);
  background: var(--surface);
}

.header-left {
  display: flex;
  align-items: center;
  gap: 12px;
  min-width: 0;
}

.title-block {
  min-width: 0;
}

.title-line {
  display: flex;
  align-items: center;
  gap: 8px;
}

.title-line h2 {
  margin: 0;
  font-size: 18px;
  color: var(--text);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.title-block p {
  margin: 4px 0 0;
  color: var(--text-muted);
  font-size: 12px;
}

.header-actions {
  display: flex;
  gap: 8px;
  flex-shrink: 0;
}

.designer-body {
  display: grid;
  grid-template-columns: 270px minmax(0, 1fr) 330px;
  gap: 0;
  flex: 1;
  min-height: 0;
}

.tree-panel,
.props-panel {
  display: flex;
  flex-direction: column;
  min-height: 0;
  background: #ffffff;
}

.tree-panel {
  border-right: 1px solid var(--border);
}

.props-panel {
  padding: 18px;
  overflow-y: auto;
  border-left: 1px solid var(--border);
}

.panel-heading {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 16px 18px 12px;
  color: var(--text);
  font-size: 13px;
  font-weight: 600;
}

.tree-scroll {
  flex: 1;
  overflow-y: auto;
  padding: 0 12px 20px;
}

.section-node {
  margin-bottom: 12px;
  border: 1px solid var(--border);
  border-radius: var(--radius);
  overflow: hidden;
  transition:
    border-color 0.15s ease,
    box-shadow 0.15s ease;
}

.section-node:has(.section-row.active) {
  border-color: #b9cfe9;
  box-shadow: 0 0 0 2px rgba(31, 95, 191, 0.08);
}

.section-row {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 10px 10px 10px 12px;
  cursor: pointer;
  background: var(--surface-muted);
  transition: background-color 0.15s ease;
}

.section-row:hover {
  background: #f2f6fb;
}

.section-row.active {
  background: var(--primary-weak);
}

.section-title {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  color: var(--text);
  font-size: 13px;
  font-weight: 600;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.repeat-mark {
  padding: 1px 5px;
  border-radius: 4px;
  color: #b88230;
  font-size: 10px;
  background: #fdf4e5;
}

.add-field {
  opacity: 0;
}

.section-row:hover .add-field {
  opacity: 1;
}

.field-list {
  padding: 4px 8px 8px;
}

.field-row {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 7px 8px;
  border-radius: 5px;
  cursor: pointer;
  transition:
    background-color 0.12s ease,
    box-shadow 0.12s ease;
}

.field-row:hover {
  background: var(--surface-hover);
}

.field-row.active {
  background: var(--primary-weak);
  box-shadow: inset 0 0 0 1px #c3d6ee;
}

.drag-dot {
  color: var(--border-strong);
  font-size: 10px;
  letter-spacing: -1px;
  cursor: grab;
}

.field-label {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  color: var(--text-secondary);
  font-size: 12px;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.field-type {
  color: var(--text-muted);
  font-size: 10px;
}

.empty-fields {
  margin: 4px 8px 6px;
  color: var(--text-muted);
  font-size: 11px;
}

.preview-panel {
  display: flex;
  flex-direction: column;
  min-width: 0;
  min-height: 0;
}

.preview-toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  padding: 13px 24px;
  border-bottom: 1px solid var(--border);
  background: var(--surface);
}

.toolbar-title {
  display: flex;
  align-items: baseline;
  gap: 10px;
}

.toolbar-title strong {
  color: var(--text);
  font-size: 14px;
}

.toolbar-title span {
  color: var(--text-muted);
  font-size: 12px;
}

.toolbar-actions {
  display: flex;
  gap: 8px;
}

.stage-select {
  width: 120px;
}

.preview-canvas {
  flex: 1;
  overflow-y: auto;
  padding: 22px 26px 40px;
}

.section-props h3 {
  margin: 0 0 16px;
  font-size: 15px;
  color: var(--text);
}

.full {
  width: 100%;
}

.prop-help {
  width: 100%;
  margin: 6px 0 0;
  color: var(--text-muted);
  font-size: 11px;
  line-height: 1.5;
}

.publish-summary {
  margin: 0 0 14px;
  color: var(--text-secondary);
  font-size: 13px;
  line-height: 1.7;
}

.version-item {
  padding: 14px 16px;
  margin-bottom: 10px;
  border: 1px solid var(--border);
  border-radius: var(--radius);
  background: var(--surface-muted);
}

.version-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  color: var(--text);
  font-size: 14px;
}

.version-head span {
  color: var(--text-muted);
  font-size: 11px;
}

.version-item p {
  margin: 6px 0;
  color: var(--text-secondary);
  font-size: 12px;
}

.version-meta {
  display: flex;
  align-items: center;
  justify-content: space-between;
  color: var(--text-muted);
  font-size: 11px;
}

.version-preview {
  max-height: 68vh;
  overflow-y: auto;
  padding-right: 8px;
}

@media (max-width: 1200px) {
  .designer-body {
    grid-template-columns: 240px minmax(0, 1fr) 300px;
  }
}

@media (max-width: 900px) {
  .designer-body {
    grid-template-columns: 1fr;
  }

  .tree-panel,
  .props-panel {
    display: none;
  }
}
</style>
