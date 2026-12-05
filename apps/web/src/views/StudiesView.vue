<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue';
import {
  ElMessage,
  ElMessageBox,
  type FormInstance,
  type FormRules,
} from 'element-plus';
import {
  STUDY_STATUSES,
  STUDY_STATUS_LABELS,
  type StudyStatus,
} from '@crf/shared';
import { getErrorMessage } from '@/api/http';
import {
  createStudy,
  deleteStudy,
  listStudies,
  lockStudy,
  unlockStudy,
  updateStudy,
  type StudySummary,
} from '@/api/studies';
import { usePermission } from '@/composables/usePermission';

const { can } = usePermission();

const loading = ref(false);
const studies = ref<StudySummary[]>([]);

const drawerVisible = ref(false);
const editingId = ref<string | null>(null);
const saving = ref(false);
const formRef = ref<FormInstance>();

const form = reactive({
  name: '',
  code: '',
  description: '',
  status: 'active' as StudyStatus,
  startDate: '',
  endDate: '',
  followUpDays: [30, 90, 180] as number[],
  inclusionCriteria: '',
  exclusionCriteria: '',
});

const rules: FormRules = {
  name: [{ required: true, message: '请输入研究项目名称', trigger: 'blur' }],
  code: [{ required: true, message: '请输入项目编号', trigger: 'blur' }],
};

const statusTypes: Record<StudyStatus, 'info' | 'success' | 'warning'> = {
  draft: 'info',
  active: 'success',
  completed: 'warning',
  archived: 'info',
};

const drawerTitle = computed(() =>
  editingId.value ? '编辑研究项目' : '新建研究项目',
);

const totalSubjects = computed(() =>
  studies.value.reduce((total, item) => total + item.subjectCount, 0),
);

const lockDialogVisible = ref(false);
const lockSaving = ref(false);
const lockMode = ref<'lock' | 'unlock'>('lock');
const lockReason = ref('');
const lockingStudy = ref<StudySummary | null>(null);

function openLockDialog(study: StudySummary): void {
  lockingStudy.value = study;
  lockMode.value = study.dataLocked ? 'unlock' : 'lock';
  lockReason.value = '';
  lockDialogVisible.value = true;
}

async function submitLock(): Promise<void> {
  if (!lockingStudy.value) {
    return;
  }
  if (lockMode.value === 'lock' && !lockReason.value.trim()) {
    ElMessage.warning('请填写锁定原因');
    return;
  }
  lockSaving.value = true;
  try {
    if (lockMode.value === 'lock') {
      await lockStudy(lockingStudy.value.id, lockReason.value.trim());
      ElMessage.success('项目数据已锁定');
    } else {
      await unlockStudy(lockingStudy.value.id, lockReason.value.trim());
      ElMessage.success('项目数据已解锁');
    }
    lockDialogVisible.value = false;
    await load();
  } catch (error) {
    ElMessage.error(getErrorMessage(error, '操作失败'));
  } finally {
    lockSaving.value = false;
  }
}

function formatPeriod(study: StudySummary): string {
  if (study.startDate && study.endDate) {
    return `${study.startDate} 至 ${study.endDate}`;
  }
  return study.startDate || study.endDate || '未设置';
}

function formatFollowUp(days: number[]): string {
  return (days.length > 0 ? days : [30, 90, 180])
    .map((day) => `+${day}`)
    .join(' / ');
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

async function load(): Promise<void> {
  loading.value = true;
  try {
    studies.value = await listStudies();
  } catch (error) {
    ElMessage.error(getErrorMessage(error, '研究项目加载失败'));
  } finally {
    loading.value = false;
  }
}

function resetForm(): void {
  form.name = '';
  form.code = '';
  form.description = '';
  form.status = 'active';
  form.startDate = '';
  form.endDate = '';
  form.followUpDays = [30, 90, 180];
  form.inclusionCriteria = '';
  form.exclusionCriteria = '';
}

function splitCriteria(value: string): string[] {
  return value
    .split('\n')
    .map((item) => item.trim())
    .filter((item) => item.length > 0);
}

function openCreate(): void {
  editingId.value = null;
  resetForm();
  drawerVisible.value = true;
}

function openEdit(study: StudySummary): void {
  editingId.value = study.id;
  form.name = study.name;
  form.code = study.code;
  form.description = study.description;
  form.status = study.status;
  form.startDate = study.startDate;
  form.endDate = study.endDate;
  form.followUpDays = [
    study.followUpDays[0] ?? 30,
    study.followUpDays[1] ?? 90,
    study.followUpDays[2] ?? 180,
  ];
  form.inclusionCriteria = (study.inclusionCriteria ?? []).join('\n');
  form.exclusionCriteria = (study.exclusionCriteria ?? []).join('\n');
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
  saving.value = true;
  try {
    const payload = {
      name: form.name.trim(),
      code: form.code.trim(),
      description: form.description.trim(),
      status: form.status,
      startDate: form.startDate,
      endDate: form.endDate,
      followUpDays: form.followUpDays.map((day) => Number(day) || 0),
      inclusionCriteria: splitCriteria(form.inclusionCriteria),
      exclusionCriteria: splitCriteria(form.exclusionCriteria),
    };
    if (editingId.value) {
      await updateStudy(editingId.value, payload);
      ElMessage.success('研究项目已更新');
    } else {
      await createStudy(payload);
      ElMessage.success('研究项目已创建');
    }
    drawerVisible.value = false;
    await load();
  } catch (error) {
    ElMessage.error(getErrorMessage(error, '保存研究项目失败'));
  } finally {
    saving.value = false;
  }
}

async function remove(study: StudySummary): Promise<void> {
  try {
    await ElMessageBox.confirm(
      `确认删除研究项目「${study.name}」？项目下存在受试者时不可删除。`,
      '删除研究项目',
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
    await deleteStudy(study.id);
    ElMessage.success('研究项目已删除');
    await load();
  } catch (error) {
    ElMessage.error(getErrorMessage(error, '删除失败'));
  }
}

onMounted(load);
</script>

<template>
  <div class="page">
    <div class="page-toolbar">
      <p class="page-desc">
        共 {{ studies.length }} 个研究项目、{{ totalSubjects }} 名受试者。随访计划按入组日期自动推算。
      </p>
      <el-button v-if="can('study:write')" type="primary" @click="openCreate">
        新建研究项目
      </el-button>
    </div>

    <div class="panel">
      <el-table v-loading="loading" :data="studies">
        <el-table-column label="项目编号" width="150">
          <template #default="{ row }">
            <span class="mono">{{ row.code }}</span>
          </template>
        </el-table-column>
        <el-table-column label="项目名称" min-width="240">
          <template #default="{ row }">
            <div class="study-name">{{ row.name }}</div>
            <div class="study-desc">{{ row.description || '暂无说明' }}</div>
          </template>
        </el-table-column>
        <el-table-column label="状态" width="100">
          <template #default="{ row }">
            <el-tag
              size="small"
              :type="statusTypes[row.status as StudyStatus]"
              effect="light"
            >
              {{ STUDY_STATUS_LABELS[row.status as StudyStatus] }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="数据锁定" width="100">
          <template #default="{ row }">
            <el-tag
              size="small"
              :type="row.dataLocked ? 'danger' : 'info'"
              effect="plain"
            >
              {{ row.dataLocked ? '已锁定' : '未锁定' }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="研究周期" width="210">
          <template #default="{ row }">
            <span class="text-secondary">{{ formatPeriod(row) }}</span>
          </template>
        </el-table-column>
        <el-table-column label="随访计划" width="150">
          <template #default="{ row }">
            <span class="followup">{{ formatFollowUp(row.followUpDays) }} 天</span>
          </template>
        </el-table-column>
        <el-table-column label="入排标准" width="120">
          <template #default="{ row }">
            <span class="followup">
              {{ row.inclusionCriteria?.length ?? 0 }} 入 /
              {{ row.exclusionCriteria?.length ?? 0 }} 排
            </span>
          </template>
        </el-table-column>
        <el-table-column prop="subjectCount" label="受试者" width="90" />
        <el-table-column label="更新时间" width="160">
          <template #default="{ row }">
            <span class="muted">{{ formatDate(row.updatedAt) }}</span>
          </template>
        </el-table-column>
        <el-table-column
          v-if="can('study:write')"
          label="操作"
          width="200"
          fixed="right"
        >
          <template #default="{ row }">
            <el-button text type="primary" size="small" @click="openEdit(row)">
              编辑
            </el-button>
            <el-button
              text
              :type="row.dataLocked ? 'warning' : 'primary'"
              size="small"
              @click="openLockDialog(row)"
            >
              {{ row.dataLocked ? '解锁' : '锁定' }}
            </el-button>
            <el-button
              v-if="can('study:delete')"
              text
              type="danger"
              size="small"
              @click="remove(row)"
            >
              删除
            </el-button>
          </template>
        </el-table-column>
        <template #empty>
          <el-empty description="还没有研究项目" :image-size="80">
            <el-button
              v-if="can('study:write')"
              type="primary"
              size="small"
              @click="openCreate"
            >
              新建研究项目
            </el-button>
          </el-empty>
        </template>
      </el-table>
    </div>

    <el-drawer v-model="drawerVisible" :title="drawerTitle" size="440px">
      <el-form ref="formRef" :model="form" :rules="rules" label-position="top">
        <el-form-item label="项目名称" prop="name">
          <el-input v-model="form.name" placeholder="例如：ERCP 前瞻性队列研究" maxlength="100" />
        </el-form-item>
        <el-form-item label="项目编号" prop="code">
          <el-input v-model="form.code" placeholder="例如：ERCP-2026" maxlength="40" />
        </el-form-item>
        <el-form-item label="项目状态">
          <el-select v-model="form.status" class="full-width">
            <el-option
              v-for="status in STUDY_STATUSES"
              :key="status"
              :label="STUDY_STATUS_LABELS[status]"
              :value="status"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="研究周期">
          <div class="date-range">
            <el-date-picker
              v-model="form.startDate"
              type="date"
              value-format="YYYY-MM-DD"
              placeholder="开始日期"
            />
            <span class="date-separator">至</span>
            <el-date-picker
              v-model="form.endDate"
              type="date"
              value-format="YYYY-MM-DD"
              placeholder="结束日期"
            />
          </div>
        </el-form-item>
        <el-form-item label="随访计划（入组后天数）">
          <div class="followup-inputs">
            <label>
              <span>随访1</span>
              <el-input-number v-model="form.followUpDays[0]" :min="0" :max="3650" controls-position="right" />
            </label>
            <label>
              <span>随访2</span>
              <el-input-number v-model="form.followUpDays[1]" :min="0" :max="3650" controls-position="right" />
            </label>
            <label>
              <span>随访3</span>
              <el-input-number v-model="form.followUpDays[2]" :min="0" :max="3650" controls-position="right" />
            </label>
          </div>
        </el-form-item>
        <el-form-item label="入选标准（每行一条）">
          <el-input
            v-model="form.inclusionCriteria"
            type="textarea"
            :rows="4"
            maxlength="2000"
            placeholder="例如：年龄 18-75 岁&#10;签署知情同意书"
          />
        </el-form-item>
        <el-form-item label="排除标准（每行一条）">
          <el-input
            v-model="form.exclusionCriteria"
            type="textarea"
            :rows="4"
            maxlength="2000"
            placeholder="例如：既往接受过同类手术&#10;合并严重心肺疾病"
          />
        </el-form-item>
        <el-form-item label="项目说明">
          <el-input
            v-model="form.description"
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
        <el-button type="primary" :loading="saving" @click="submit">
          保存
        </el-button>
      </template>
    </el-drawer>

    <el-dialog
      v-model="lockDialogVisible"
      :title="lockMode === 'lock' ? '锁定项目数据' : '解锁项目数据'"
      width="460px"
    >
      <p class="lock-context">
        {{ lockingStudy?.name }}
        <template v-if="lockingStudy?.dataLocked">
          · 当前锁定原因：{{ lockingStudy.lockReason || '未填写' }}
        </template>
      </p>
      <el-input
        v-model="lockReason"
        type="textarea"
        :rows="3"
        maxlength="500"
        show-word-limit
        :placeholder="
          lockMode === 'lock'
            ? '请填写锁定原因，例如：数据库锁定，等待统计分析'
            : '选填，说明解锁原因'
        "
      />
      <p v-if="lockMode === 'lock'" class="lock-tip">
        锁定后该项目的受试者建档、数据录入、提交与撤回、质疑处理等写操作将全部停止。
      </p>
      <template #footer>
        <el-button @click="lockDialogVisible = false">取消</el-button>
        <el-button
          :type="lockMode === 'lock' ? 'danger' : 'primary'"
          :loading="lockSaving"
          @click="submitLock"
        >
          {{ lockMode === 'lock' ? '确认锁定' : '确认解锁' }}
        </el-button>
      </template>
    </el-dialog>
  </div>
</template>

<style scoped>
.study-name {
  font-size: 13px;
  font-weight: 500;
  color: var(--text);
}

.study-desc {
  margin-top: 3px;
  color: var(--text-muted);
  font-size: 12px;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.followup {
  color: var(--text-secondary);
  font-size: 12px;
  font-variant-numeric: tabular-nums;
}

.full-width {
  width: 100%;
}

.date-range {
  display: flex;
  align-items: center;
  gap: 8px;
  width: 100%;
}

.date-range :deep(.el-date-editor) {
  flex: 1;
  min-width: 0;
}

.date-separator {
  color: var(--text-muted);
  font-size: 12px;
}

.followup-inputs {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 10px;
  width: 100%;
}

.followup-inputs label {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.followup-inputs span {
  color: var(--text-muted);
  font-size: 12px;
}

.followup-inputs :deep(.el-input-number) {
  width: 100%;
}

.lock-context {
  margin: 0 0 12px;
  color: var(--text-secondary);
  font-size: 13px;
  line-height: 1.6;
}

.lock-tip {
  margin: 10px 0 0;
  color: var(--warning);
  font-size: 12px;
  line-height: 1.6;
}
</style>
