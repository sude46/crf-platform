<script setup lang="ts">
import { computed, onMounted, reactive, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { ElMessage, ElMessageBox, type FormInstance, type FormRules } from 'element-plus';
import {
  STAGES,
  STAGE_LABELS,
  STUDY_CRITERION_TYPE_LABELS,
  SUBJECT_SEXES,
  SUBJECT_SEX_LABELS,
  SUBJECT_STATUSES,
  SUBJECT_STATUS_LABELS,
  type StageKey,
  type StudyCriterionType,
  type SubjectSex,
  type SubjectStatus,
} from '@crf/shared';
import { getErrorMessage } from '@/api/http';
import {
  createSubject,
  deleteSubject,
  downloadImportTemplate,
  exportSubjectsExcel,
  getDynamicTable,
  getSubject,
  importSubjectsExcel,
  listSubjects,
  updateSubject,
  type DynamicTableColumn,
  type DynamicTableRow,
  type ImportSubjectsResult,
  type SubjectSummary,
} from '@/api/subjects';
import { listTemplates, type TemplateSummary } from '@/api/templates';
import { listStudies, type StudySummary } from '@/api/studies';
import { usePermission } from '@/composables/usePermission';

const route = useRoute();
const router = useRouter();
const { can } = usePermission();

const loading = ref(false);
const items = ref<SubjectSummary[]>([]);
const total = ref(0);
const page = ref(1);
const pageSize = ref(20);

const filters = reactive({
  keyword: '',
  status: '' as SubjectStatus | '',
  templateId: '',
  studyId: '',
});

const templates = ref<TemplateSummary[]>([]);
const studies = ref<StudySummary[]>([]);

const drawerVisible = ref(false);
const editingId = ref<string | null>(null);
const saving = ref(false);
const formRef = ref<FormInstance>();

const importDialogVisible = ref(false);
const importing = ref(false);
const importFile = ref<File | null>(null);
const importResult = ref<ImportSubjectsResult | null>(null);

const dynamicVisible = ref(false);
const dynamicLoading = ref(false);
const dynamicTemplateId = ref('');
const dynamicStage = ref<StageKey>('admission');
const dynamicTemplateName = ref('');
const dynamicColumns = ref<DynamicTableColumn[]>([]);
const dynamicRows = ref<DynamicTableRow[]>([]);

function onImportFileChange(file: { raw?: File }): void {
  importFile.value = file.raw ?? null;
  importResult.value = null;
}

async function handleDownloadTemplate(): Promise<void> {
  try {
    await downloadImportTemplate();
  } catch (error) {
    ElMessage.error(getErrorMessage(error, '模板下载失败'));
  }
}

async function handleExport(): Promise<void> {
  try {
    await exportSubjectsExcel();
  } catch (error) {
    ElMessage.error(getErrorMessage(error, '导出失败'));
  }
}

function openImportDialog(): void {
  importFile.value = null;
  importResult.value = null;
  importDialogVisible.value = true;
}

async function submitImport(): Promise<void> {
  if (!importFile.value) {
    ElMessage.warning('请选择要导入的 Excel 文件');
    return;
  }
  importing.value = true;
  try {
    importResult.value = await importSubjectsExcel(importFile.value);
    if (importResult.value.created > 0) {
      await load();
    }
    if (importResult.value.failed.length === 0) {
      ElMessage.success(`成功导入 ${importResult.value.created} 名受试者`);
    } else {
      ElMessage.warning(
        `导入完成：成功 ${importResult.value.created} 条，失败 ${importResult.value.failed.length} 条`,
      );
    }
  } catch (error) {
    ElMessage.error(getErrorMessage(error, '导入失败'));
  } finally {
    importing.value = false;
  }
}

const form = reactive({
  name: '',
  sex: 'male' as SubjectSex,
  birthDate: '',
  phone: '',
  status: 'screening' as SubjectStatus,
  note: '',
  studyId: '',
  screeningDate: '',
  enrollmentDate: '',
  templateId: '',
  criterionResults: {} as Record<string, boolean>,
  screenFailureReason: '',
});

const rules: FormRules = {
  name: [
    { required: true, message: '请输入受试者姓名', trigger: 'blur' },
    { max: 50, message: '姓名最多 50 个字符', trigger: 'blur' },
  ],
  templateId: [{ required: true, message: '请选择表单模板', trigger: 'change' }],
};

const statusTypes: Record<SubjectStatus, 'info' | 'success' | 'warning' | 'danger'> = {
  screening: 'info',
  enrolled: 'success',
  completed: 'warning',
  withdrawn: 'danger',
  screen_failed: 'danger',
};

const selectedStudy = computed(() =>
  studies.value.find((item) => item.id === form.studyId),
);

const studyCriteria = computed(() => {
  const study = selectedStudy.value;
  if (!study) {
    return [] as Array<{ id: string; type: StudyCriterionType; text: string }>;
  }
  const build = (type: StudyCriterionType, texts: string[]) =>
    texts.map((text, index) => ({
      id: `${type}-${index}`,
      type,
      text,
    }));
  return [
    ...build('inclusion', study.inclusionCriteria ?? []),
    ...build('exclusion', study.exclusionCriteria ?? []),
  ];
});

const criteriaFailed = computed(() =>
  studyCriteria.value.filter((item) => !form.criterionResults[item.id]),
);

function initCriteriaMap(
  results?: Array<{ criterionId: string; passed: boolean }>,
): void {
  const map: Record<string, boolean> = {};
  for (const item of results ?? []) {
    map[item.criterionId] = item.passed;
  }
  form.criterionResults = map;
}

const drawerTitle = computed(() =>
  editingId.value ? '编辑受试者' : '新建受试者',
);

const publishedTemplates = computed(() =>
  templates.value.filter((item) => item.status === 'published'),
);

async function loadDynamicTable(): Promise<void> {
  if (!dynamicTemplateId.value) {
    ElMessage.warning('请先选择表单模板');
    return;
  }
  dynamicLoading.value = true;
  try {
    const result = await getDynamicTable({
      templateId: dynamicTemplateId.value,
      stage: dynamicStage.value,
      studyId: filters.studyId || undefined,
    });
    dynamicTemplateName.value = result.templateName;
    dynamicColumns.value = result.columns;
    dynamicRows.value = result.rows;
  } catch (error) {
    ElMessage.error(getErrorMessage(error, '动态数据加载失败'));
  } finally {
    dynamicLoading.value = false;
  }
}

function openDynamicTable(): void {
  if (publishedTemplates.value.length === 0) {
    ElMessage.warning('暂无已发布模板，请先发布表单模板');
    return;
  }
  const preferred = publishedTemplates.value.find(
    (template) => template.id === filters.templateId,
  );
  dynamicTemplateId.value =
    preferred?.id || publishedTemplates.value[0]?.id || '';
  dynamicStage.value = 'admission';
  dynamicColumns.value = [];
  dynamicRows.value = [];
  dynamicVisible.value = true;
  void loadDynamicTable();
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

async function loadTemplates(): Promise<void> {
  try {
    templates.value = await listTemplates();
  } catch (error) {
    ElMessage.error(getErrorMessage(error, '表单模板加载失败'));
  }
}

async function loadStudies(): Promise<void> {
  try {
    studies.value = await listStudies();
  } catch (error) {
    ElMessage.error(getErrorMessage(error, '研究项目加载失败'));
  }
}

async function load(): Promise<void> {
  loading.value = true;
  try {
    const result = await listSubjects({
      keyword: filters.keyword.trim() || undefined,
      status: filters.status || undefined,
      templateId: filters.templateId || undefined,
      studyId: filters.studyId || undefined,
      page: page.value,
      pageSize: pageSize.value,
    });
    items.value = result.items;
    total.value = result.total;
  } catch (error) {
    ElMessage.error(getErrorMessage(error, '受试者加载失败'));
  } finally {
    loading.value = false;
  }
}

function search(): void {
  page.value = 1;
  void load();
}

function resetFilters(): void {
  filters.keyword = '';
  filters.status = '';
  filters.templateId = '';
  filters.studyId = '';
  page.value = 1;
  void load();
}

function resetForm(): void {
  form.name = '';
  form.sex = 'male';
  form.birthDate = '';
  form.phone = '';
  form.status = 'screening';
  form.note = '';
  form.studyId = studies.value.find((item) => item.status === 'active')?.id ?? '';
  form.screeningDate = '';
  form.enrollmentDate = '';
  form.templateId = publishedTemplates.value[0]?.id ?? '';
  form.criterionResults = {};
  form.screenFailureReason = '';
}

function onStudyChange(): void {
  form.criterionResults = {};
  form.screenFailureReason = '';
}

function openCreate(): void {
  editingId.value = null;
  resetForm();
  drawerVisible.value = true;
}

function openEdit(row: SubjectSummary): void {
  editingId.value = row.id;
  form.name = row.name;
  form.sex = row.sex;
  form.birthDate = row.birthDate || '';
  form.phone = row.phone;
  form.status = row.status;
  form.note = row.note;
  form.studyId = row.studyId;
  form.screeningDate = row.screeningDate || '';
  form.enrollmentDate = row.enrollmentDate || '';
  form.templateId = row.templateId;
  initCriteriaMap(row.criterionResults);
  form.screenFailureReason = row.screenFailureReason;
  drawerVisible.value = true;
}

async function submit(): Promise<void> {
  if (!formRef.value) {
    return;
  }
  const valid = await formRef.value.validate().catch(() => false);
  if (!valid) {
    return;
  }

  const criteriaResults = studyCriteria.value.map((item) => ({
    criterionId: item.id,
    passed: Boolean(form.criterionResults[item.id]),
  }));
  const hasUnmetCriteria = criteriaResults.some((item) => !item.passed);
  const status: SubjectStatus = hasUnmetCriteria ? 'screen_failed' : form.status;
  const screenFailureReason = form.screenFailureReason.trim();
  if (status === 'screen_failed' && !screenFailureReason) {
    ElMessage.warning('筛选失败时必须填写筛选失败原因');
    return;
  }

  saving.value = true;
  try {
    const payload = {
      name: form.name.trim(),
      sex: form.sex,
      birthDate: form.birthDate,
      phone: form.phone.trim(),
      status,
      note: form.note.trim(),
      studyId: form.studyId,
      screeningDate: form.screeningDate,
      enrollmentDate: form.enrollmentDate,
      criteriaResults,
      screenFailureReason,
    };
    if (editingId.value) {
      await updateSubject(editingId.value, payload);
      ElMessage.success('受试者信息已更新');
      drawerVisible.value = false;
      await load();
    } else {
      const created = await createSubject({
        ...payload,
        templateId: form.templateId,
      });
      ElMessage.success(`已创建受试者 ${created.subjectNo}`);
      drawerVisible.value = false;
      await router.push(`/subjects/${created.id}`);
    }
  } catch (error) {
    ElMessage.error(getErrorMessage(error, '保存受试者失败'));
  } finally {
    saving.value = false;
  }
}

async function remove(row: SubjectSummary): Promise<void> {
  try {
    await ElMessageBox.confirm(
      `删除受试者 ${row.subjectNo} 会同时删除其全部录入数据，确认删除？`,
      '删除受试者',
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
    await deleteSubject(row.id);
    ElMessage.success('受试者已删除');
    if (items.value.length === 1 && page.value > 1) {
      page.value -= 1;
    }
    await load();
  } catch (error) {
    ElMessage.error(getErrorMessage(error, '删除失败'));
  }
}

function openDetail(row: SubjectSummary): void {
  void router.push(`/subjects/${row.id}`);
}

watch(page, () => void load());
watch(pageSize, () => {
  page.value = 1;
  void load();
});

onMounted(async () => {
  await Promise.all([loadTemplates(), loadStudies()]);
  await load();
  if (route.query.create === '1' && can('subject:write')) {
    openCreate();
  }
  if (typeof route.query.edit === 'string' && can('subject:write')) {
    try {
      const detail = await getSubject(route.query.edit);
      openEdit(detail);
    } catch (error) {
      ElMessage.error(getErrorMessage(error, '受试者加载失败'));
    }
  }
});
</script>

<template>
  <div class="page">
    <div class="page-toolbar">
      <p class="page-desc">
        共 {{ total }} 名受试者。创建受试者后按访视阶段录入表单数据。
      </p>
      <div class="toolbar-actions">
        <el-button v-if="can('subject:write')" @click="handleDownloadTemplate">
          下载导入模板
        </el-button>
        <el-button v-if="can('subject:write')" @click="openImportDialog">
          Excel 导入
        </el-button>
        <el-button @click="handleExport">导出 Excel</el-button>
        <el-button @click="openDynamicTable">动态数据视图</el-button>
        <el-button
          v-if="can('subject:write')"
          type="primary"
          @click="openCreate"
        >
          新建受试者
        </el-button>
      </div>
    </div>

    <div class="panel filters">
      <el-input
        v-model="filters.keyword"
        placeholder="搜索编号或姓名"
        clearable
        class="filter-keyword"
        @keyup.enter="search"
        @clear="search"
      />
      <el-select
        v-model="filters.studyId"
        placeholder="全部项目"
        clearable
        class="filter-select"
        @change="search"
      >
        <el-option
          v-for="study in studies"
          :key="study.id"
          :label="study.name"
          :value="study.id"
        />
      </el-select>
      <el-select
        v-model="filters.status"
        placeholder="全部状态"
        clearable
        class="filter-select"
        @change="search"
      >
        <el-option
          v-for="status in SUBJECT_STATUSES"
          :key="status"
          :label="SUBJECT_STATUS_LABELS[status]"
          :value="status"
        />
      </el-select>
      <el-select
        v-model="filters.templateId"
        placeholder="全部模板"
        clearable
        class="filter-select"
        @change="search"
      >
        <el-option
          v-for="template in publishedTemplates"
          :key="template.id"
          :label="template.name"
          :value="template.id"
        />
      </el-select>
      <el-button type="primary" plain @click="search">查询</el-button>
      <el-button @click="resetFilters">重置</el-button>
    </div>

    <div class="panel">
      <el-table v-loading="loading" :data="items">
        <el-table-column label="受试者编号" width="132">
          <template #default="{ row }">
            <span class="mono">{{ row.subjectNo }}</span>
          </template>
        </el-table-column>
        <el-table-column prop="name" label="姓名" width="110" />
        <el-table-column label="性别" width="72">
          <template #default="{ row }">
            {{ SUBJECT_SEX_LABELS[row.sex as SubjectSex] }}
          </template>
        </el-table-column>
        <el-table-column label="出生日期" width="120">
          <template #default="{ row }">
            {{ row.birthDate || '—' }}
          </template>
        </el-table-column>
        <el-table-column label="状态" width="100">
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
          prop="studyName"
          label="研究项目"
          min-width="150"
          show-overflow-tooltip
        >
          <template #default="{ row }">
            <span :class="{ muted: !row.studyName }">{{ row.studyName || '未关联' }}</span>
          </template>
        </el-table-column>
        <el-table-column
          prop="templateName"
          label="表单模板"
          min-width="160"
          show-overflow-tooltip
        />
        <el-table-column label="更新时间" width="160">
          <template #default="{ row }">
            <span class="muted">{{ formatDate(row.updatedAt) }}</span>
          </template>
        </el-table-column>
        <el-table-column label="操作" width="190" fixed="right">
          <template #default="{ row }">
            <div class="row-actions">
              <el-button text type="primary" size="small" @click="openDetail(row)">
                查看
              </el-button>
              <el-button
                v-if="can('subject:write')"
                text
                type="primary"
                size="small"
                @click="openEdit(row)"
              >
                编辑
              </el-button>
              <el-button
                v-if="can('subject:delete')"
                text
                type="danger"
                size="small"
                @click="remove(row)"
              >
                删除
              </el-button>
            </div>
          </template>
        </el-table-column>
        <template #empty>
          <el-empty description="没有符合条件的受试者" :image-size="80">
            <el-button
              v-if="can('subject:write')"
              type="primary"
              size="small"
              @click="openCreate"
            >
              新建受试者
            </el-button>
          </el-empty>
        </template>
      </el-table>

      <div class="pagination">
        <el-pagination
          v-model:current-page="page"
          v-model:page-size="pageSize"
          :total="total"
          :page-sizes="[20, 50, 100]"
          layout="total, sizes, prev, pager, next"
          background
        />
      </div>
    </div>

    <el-drawer v-model="drawerVisible" :title="drawerTitle" size="420px">
      <el-form ref="formRef" :model="form" :rules="rules" label-position="top">
        <el-form-item label="姓名" prop="name">
          <el-input v-model="form.name" placeholder="请输入受试者姓名" maxlength="50" />
        </el-form-item>
        <el-form-item label="性别">
          <el-radio-group v-model="form.sex">
            <el-radio
              v-for="sex in SUBJECT_SEXES"
              :key="sex"
              :value="sex"
            >
              {{ SUBJECT_SEX_LABELS[sex] }}
            </el-radio>
          </el-radio-group>
        </el-form-item>
        <el-form-item label="出生日期">
          <el-date-picker
            v-model="form.birthDate"
            type="date"
            value-format="YYYY-MM-DD"
            placeholder="选择出生日期"
            class="full-width"
          />
        </el-form-item>
        <el-form-item label="联系电话">
          <el-input v-model="form.phone" placeholder="选填" maxlength="30" />
        </el-form-item>
        <el-form-item label="状态">
          <el-select v-model="form.status" class="full-width">
            <el-option
              v-for="status in SUBJECT_STATUSES"
              :key="status"
              :label="SUBJECT_STATUS_LABELS[status]"
              :value="status"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="研究项目">
          <el-select
            v-model="form.studyId"
            class="full-width"
            placeholder="选择研究项目"
            clearable
            @change="onStudyChange"
          >
            <el-option
              v-for="study in studies"
              :key="study.id"
              :label="`${study.name}（${study.code}）`"
              :value="study.id"
            />
          </el-select>
          <p v-if="studies.length === 0" class="form-tip">
            暂无研究项目，可先到研究项目中创建。
          </p>
        </el-form-item>
        <el-form-item v-if="studyCriteria.length > 0" label="入排标准核对">
          <div class="criteria-list">
            <label
              v-for="item in studyCriteria"
              :key="item.id"
              class="criteria-item"
            >
              <el-checkbox v-model="form.criterionResults[item.id]" />
              <span class="criteria-type">
                {{ STUDY_CRITERION_TYPE_LABELS[item.type] }}
              </span>
              <span class="criteria-text">{{ item.text }}</span>
            </label>
          </div>
          <p class="form-tip">
            逐条勾选表示符合入选标准或不存在该排除情形；任一条未勾选将记为筛选失败。
          </p>
        </el-form-item>
        <el-form-item
          v-if="criteriaFailed.length > 0 || form.status === 'screen_failed'"
          label="筛选失败原因"
          required
        >
          <el-input
            v-model="form.screenFailureReason"
            type="textarea"
            :rows="3"
            maxlength="500"
            show-word-limit
            placeholder="说明未满足的入排标准及后续处理"
          />
          <p v-if="criteriaFailed.length > 0" class="form-tip">
            未满足：{{ criteriaFailed.map((item) => item.text).join('；') }}
          </p>
        </el-form-item>
        <el-form-item label="筛选日期">
          <el-date-picker
            v-model="form.screeningDate"
            type="date"
            value-format="YYYY-MM-DD"
            placeholder="选择筛选日期"
            class="full-width"
          />
        </el-form-item>
        <el-form-item label="入组日期">
          <el-date-picker
            v-model="form.enrollmentDate"
            type="date"
            value-format="YYYY-MM-DD"
            placeholder="选择入组日期"
            class="full-width"
          />
        </el-form-item>
        <el-form-item label="表单模板" prop="templateId">
          <el-select
            v-model="form.templateId"
            class="full-width"
            placeholder="选择已发布的表单模板"
            :disabled="Boolean(editingId)"
          >
            <el-option
              v-for="template in publishedTemplates"
              :key="template.id"
              :label="`${template.name}（v${template.currentVersion}）`"
              :value="template.id"
            />
          </el-select>
          <p v-if="publishedTemplates.length === 0" class="form-tip">
            暂无已发布的表单模板，请先在表单模板中发布版本。
          </p>
        </el-form-item>
        <el-form-item label="备注">
          <el-input
            v-model="form.note"
            type="textarea"
            :rows="3"
            maxlength="500"
            show-word-limit
            placeholder="选填"
          />
        </el-form-item>
      </el-form>

      <template #footer>
        <el-button @click="drawerVisible = false">取消</el-button>
        <el-button
          type="primary"
          :loading="saving"
          :disabled="!editingId && publishedTemplates.length === 0"
          @click="submit"
        >
          {{ editingId ? '保存' : '创建并进入录入' }}
        </el-button>
      </template>
    </el-drawer>

    <el-dialog
      v-model="importDialogVisible"
      title="Excel 批量导入受试者"
      width="520px"
    >
      <p class="import-hint">
        请使用系统提供的模板，单次最多 500 行。姓名必填，研究项目编号与表单模板名称需与系统一致；导入后状态默认为筛选中。
      </p>
      <div class="import-actions">
        <el-upload
          :auto-upload="false"
          :show-file-list="false"
          accept=".xlsx"
          :on-change="onImportFileChange"
        >
          <el-button>选择 Excel 文件</el-button>
        </el-upload>
        <span class="import-file">{{ importFile?.name || '未选择文件' }}</span>
      </div>
      <div v-if="importResult" class="import-result">
        <p>
          成功 {{ importResult.created }} 条，失败
          {{ importResult.failed.length }} 条。
        </p>
        <ul v-if="importResult.failed.length > 0">
          <li v-for="item in importResult.failed" :key="item.row">
            第 {{ item.row }} 行：{{ item.message }}
          </li>
        </ul>
      </div>
      <template #footer>
        <el-button @click="importDialogVisible = false">关闭</el-button>
        <el-button
          type="primary"
          :disabled="!importFile"
          :loading="importing"
          @click="submitImport"
        >
          开始导入
        </el-button>
      </template>
    </el-dialog>

    <el-dialog
      v-model="dynamicVisible"
      title="动态数据视图"
      width="92%"
      top="5vh"
    >
      <div class="dynamic-toolbar">
        <el-select
          v-model="dynamicTemplateId"
          placeholder="选择表单模板"
          class="dynamic-select"
          @change="loadDynamicTable"
        >
          <el-option
            v-for="template in publishedTemplates"
            :key="template.id"
            :label="`${template.name}（v${template.currentVersion}）`"
            :value="template.id"
          />
        </el-select>
        <el-select
          v-model="dynamicStage"
          class="dynamic-stage"
          @change="loadDynamicTable"
        >
          <el-option
            v-for="stage in STAGES"
            :key="stage"
            :label="STAGE_LABELS[stage]"
            :value="stage"
          />
        </el-select>
        <span class="dynamic-hint">
          {{ dynamicTemplateName }} · 列由模板字段动态生成，仅展示非重复分组字段
        </span>
      </div>
      <el-table
        v-loading="dynamicLoading"
        :data="dynamicRows"
        border
        max-height="60vh"
      >
        <el-table-column label="受试者编号" width="140" fixed>
          <template #default="{ row }">
            <span class="mono">{{ row.subjectNo }}</span>
          </template>
        </el-table-column>
        <el-table-column prop="subjectName" label="姓名" width="100" fixed />
        <el-table-column label="状态" width="100">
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
          v-for="column in dynamicColumns"
          :key="column.key"
          :label="column.label"
          min-width="160"
          show-overflow-tooltip
        >
          <template #default="{ row }">
            {{ row.values[column.key] || '—' }}
          </template>
        </el-table-column>
        <template #empty>
          <el-empty description="当前模板阶段暂无提交数据" :image-size="64" />
        </template>
      </el-table>
      <template #footer>
        <el-button @click="dynamicVisible = false">关闭</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<style scoped>
.filters {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px;
  padding: 14px 16px;
}

.filter-keyword {
  width: 220px;
}

.filter-select {
  width: 170px;
}

.pagination {
  display: flex;
  justify-content: flex-end;
  padding: 14px 16px;
  border-top: 1px solid var(--border);
}

@media (max-width: 720px) {
  .toolbar-actions {
    width: 100%;
  }

  .toolbar-actions :deep(.el-button) {
    flex: 1;
    margin-left: 0;
  }

  .filters {
    align-items: stretch;
  }

  .filter-keyword,
  .filter-select {
    width: 100%;
  }
}

.full-width {
  width: 100%;
}

.form-tip {
  margin: 6px 0 0;
  color: var(--warning);
  font-size: 12px;
  line-height: 1.5;
}

.toolbar-actions {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.import-hint {
  margin: 0 0 14px;
  padding: 10px 12px;
  border-radius: var(--radius-sm);
  color: var(--text-secondary);
  font-size: 12px;
  line-height: 1.6;
  background: var(--surface-muted);
}

.import-actions {
  display: flex;
  align-items: center;
  gap: 10px;
}

.dynamic-toolbar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px;
  margin-bottom: 14px;
}

.dynamic-select {
  width: 260px;
}

.dynamic-stage {
  width: 140px;
}

.dynamic-hint {
  color: var(--text-muted);
  font-size: 12px;
}

.row-actions {
  display: flex;
  align-items: center;
  gap: 2px;
  white-space: nowrap;
}

.row-actions :deep(.el-button) {
  margin-left: 0;
  padding: 0 4px;
}

.import-file {
  color: var(--text-muted);
  font-size: 12px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.import-result {
  margin-top: 14px;
  padding: 10px 12px;
  border: 1px solid var(--border);
  border-radius: var(--radius-sm);
  font-size: 12.5px;
  line-height: 1.6;
}

.import-result p {
  margin: 0;
  color: var(--text-secondary);
}

.import-result ul {
  margin: 8px 0 0;
  padding-left: 18px;
  color: #9c2f22;
  max-height: 180px;
  overflow-y: auto;
}

.criteria-list {
  display: grid;
  gap: 8px;
  width: 100%;
  padding: 10px 12px;
  border: 1px solid var(--border);
  border-radius: var(--radius-sm);
  background: var(--surface-muted);
}

.criteria-item {
  display: flex;
  align-items: flex-start;
  gap: 6px;
  font-size: 12.5px;
  line-height: 1.5;
  cursor: pointer;
}

.criteria-type {
  flex-shrink: 0;
  color: var(--primary);
  font-size: 11px;
}

.criteria-text {
  color: var(--text-secondary);
}
</style>
