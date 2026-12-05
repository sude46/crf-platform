<script setup lang="ts">
import { computed, onMounted, reactive, ref, watch } from 'vue';
import { useRouter } from 'vue-router';
import { ElMessage } from 'element-plus';
import {
  flattenFields,
  getByPath,
  mergeWithSchema,
  STAGES,
  STAGE_LABELS,
  type FieldOption,
  type SectionSchema,
  type StageKey,
  type SubmissionStatus,
} from '@crf/shared';
import { Download, RefreshRight } from '@element-plus/icons-vue';
import { getErrorMessage } from '@/api/http';
import { listTemplates, getTemplateVersion, type TemplateSummary } from '@/api/templates';
import {
  downloadSubmissionsCsv,
  listSubmissions,
  type SubmissionDetail,
} from '@/api/submissions';

const router = useRouter();

const templates = ref<TemplateSummary[]>([]);
const sections = ref<SectionSchema[]>([]);
const items = ref<SubmissionDetail[]>([]);
const total = ref(0);
const page = ref(1);
const pageSize = ref(20);
const loading = ref(false);
const exporting = ref(false);

const filters = reactive({
  templateId: '',
  stage: '' as StageKey | '',
  status: '' as SubmissionStatus | '',
  keyword: '',
});

const publishedTemplates = computed(() =>
  templates.value.filter((item) => item.status === 'published'),
);

const scopedSections = computed(() => {
  if (!filters.stage) {
    return sections.value;
  }
  return sections.value.filter((section) =>
    section.stageScope.includes(filters.stage as StageKey),
  );
});

const columns = computed(() => {
  const flat = flattenFields(scopedSections.value);
  const counts = new Map<string, number>();
  for (const label of ['受试者编号', '姓名', '访视阶段', '状态', '更新时间', '操作']) {
    counts.set(label, 1);
  }
  for (const field of flat) {
    counts.set(field.label, (counts.get(field.label) ?? 0) + 1);
  }
  return flat.map((field) => ({
    ...field,
    displayLabel:
      (counts.get(field.label) ?? 0) > 1
        ? `${field.sectionTitle}·${field.label}`
        : field.label,
  }));
});

const rows = computed(() =>
  items.value.map((item) => {
    const merged = mergeWithSchema(scopedSections.value, item.data ?? {});
    const values: Record<string, string> = {};
    for (const field of columns.value) {
      values[field.path] = formatValue(
        getByPath(merged, field.path),
        field.options,
      );
    }
    return { ...item, values };
  }),
);

const selectedTemplate = computed(() =>
  publishedTemplates.value.find((item) => item.id === filters.templateId),
);

function formatValue(raw: unknown, options?: FieldOption[]): string {
  if (raw === null || raw === undefined || raw === '') {
    return '';
  }
  const list = Array.isArray(raw) ? raw : [raw];
  return list
    .map((item) => {
      if (options?.length) {
        const matched = options.find(
          (option) => String(option.value) === String(item),
        );
        if (matched) {
          return matched.label;
        }
      }
      if (item && typeof item === 'object') {
        return JSON.stringify(item);
      }
      return String(item);
    })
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

async function loadSections(): Promise<void> {
  sections.value = [];
  const template = selectedTemplate.value;
  if (!template || template.currentVersion < 1) {
    return;
  }
  try {
    const version = await getTemplateVersion(template.id, template.currentVersion);
    sections.value = version.sections;
  } catch (error) {
    ElMessage.error(getErrorMessage(error, '表单结构加载失败'));
  }
}

async function load(): Promise<void> {
  if (!filters.templateId) {
    items.value = [];
    total.value = 0;
    return;
  }
  loading.value = true;
  try {
    const result = await listSubmissions({
      templateId: filters.templateId,
      stage: filters.stage || undefined,
      status: filters.status || undefined,
      keyword: filters.keyword.trim() || undefined,
      page: page.value,
      pageSize: pageSize.value,
    });
    items.value = result.items;
    total.value = result.total;
  } catch (error) {
    ElMessage.error(getErrorMessage(error, '数据加载失败'));
  } finally {
    loading.value = false;
  }
}

async function search(): Promise<void> {
  page.value = 1;
  await load();
}

async function onTemplateChange(): Promise<void> {
  page.value = 1;
  await loadSections();
  await load();
}

async function resetFilters(): Promise<void> {
  filters.stage = '';
  filters.status = '';
  filters.keyword = '';
  page.value = 1;
  await load();
}

async function exportCsv(): Promise<void> {
  if (!filters.templateId) {
    ElMessage.warning('请先选择表单模板');
    return;
  }
  exporting.value = true;
  try {
    const blob = await downloadSubmissionsCsv({
      templateId: filters.templateId,
      stage: filters.stage || undefined,
      status: filters.status || undefined,
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    const stageLabel = filters.stage
      ? (STAGE_LABELS as Record<string, string>)[filters.stage]
      : '全部阶段';
    link.href = url;
    link.download = `${selectedTemplate.value?.name ?? '录入数据'}-${stageLabel}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    ElMessage.success('导出文件已开始下载');
  } catch (error) {
    ElMessage.error(getErrorMessage(error, '导出失败'));
  } finally {
    exporting.value = false;
  }
}

function openEntry(row: SubmissionDetail): void {
  void router.push(`/subjects/${row.subjectId}/stages/${row.stage}`);
}

watch(page, () => void load());
watch(pageSize, () => {
  page.value = 1;
  void load();
});

onMounted(async () => {
  try {
    templates.value = await listTemplates();
    if (publishedTemplates.value.length > 0) {
      filters.templateId = publishedTemplates.value[0].id;
      await loadSections();
      await load();
    }
  } catch (error) {
    ElMessage.error(getErrorMessage(error, '表单模板加载失败'));
  }
});
</script>

<template>
  <div class="page">
    <div class="page-toolbar">
      <p class="page-desc">
        按模板与访视阶段查看已录入数据，可导出为 CSV 进行统计分析。
      </p>
      <el-button
        :icon="Download"
        :loading="exporting"
        :disabled="!filters.templateId"
        @click="exportCsv"
      >
        导出 CSV
      </el-button>
    </div>

    <div class="panel filters">
      <el-select
        v-model="filters.templateId"
        placeholder="选择表单模板"
        class="filter-template"
        @change="onTemplateChange"
      >
        <el-option
          v-for="template in publishedTemplates"
          :key="template.id"
          :label="template.name"
          :value="template.id"
        />
      </el-select>
      <el-select
        v-model="filters.stage"
        placeholder="全部阶段"
        clearable
        class="filter-select"
        @change="search"
      >
        <el-option
          v-for="stage in STAGES"
          :key="stage"
          :label="STAGE_LABELS[stage]"
          :value="stage"
        />
      </el-select>
      <el-select
        v-model="filters.status"
        placeholder="全部状态"
        clearable
        class="filter-select"
        @change="search"
      >
        <el-option label="草稿" value="draft" />
        <el-option label="已提交" value="submitted" />
      </el-select>
      <el-input
        v-model="filters.keyword"
        placeholder="搜索受试者编号或姓名"
        clearable
        class="filter-keyword"
        @keyup.enter="search"
        @clear="search"
      />
      <el-button type="primary" plain @click="search">查询</el-button>
      <el-button :icon="RefreshRight" @click="resetFilters">重置</el-button>
    </div>

    <div class="panel">
      <template v-if="publishedTemplates.length === 0">
        <el-empty description="暂无可用于数据查看的已发布表单模板">
          <el-button type="primary" @click="router.push('/templates')">
            去发布模板
          </el-button>
        </el-empty>
      </template>

      <template v-else>
        <div v-loading="loading" class="table-wrap">
          <el-table :data="rows" border>
            <el-table-column label="受试者编号" width="132" fixed="left">
              <template #default="{ row }">
                <span class="mono">{{ row.subjectNo }}</span>
              </template>
            </el-table-column>
            <el-table-column prop="subjectName" label="姓名" width="100" fixed="left" />
            <el-table-column label="访视阶段" width="96">
              <template #default="{ row }">
                {{ STAGE_LABELS[row.stage as StageKey] }}
              </template>
            </el-table-column>
            <el-table-column label="状态" width="88">
              <template #default="{ row }">
                <el-tag
                  size="small"
                  :type="row.status === 'submitted' ? 'success' : 'warning'"
                  effect="light"
                >
                  {{ row.status === 'submitted' ? '已提交' : '草稿' }}
                </el-tag>
              </template>
            </el-table-column>
            <el-table-column
              v-for="field in columns"
              :key="field.path"
              :label="field.unit ? `${field.displayLabel}（${field.unit}）` : field.displayLabel"
              min-width="140"
              show-overflow-tooltip
            >
              <template #default="{ row }">
                <span :class="{ muted: !row.values[field.path] }">
                  {{ row.values[field.path] || '—' }}
                </span>
              </template>
            </el-table-column>
            <el-table-column label="更新时间" width="160" fixed="right">
              <template #default="{ row }">
                <span class="muted">{{ formatDate(row.updatedAt) }}</span>
              </template>
            </el-table-column>
            <el-table-column label="操作" width="90" fixed="right">
              <template #default="{ row }">
                <el-button
                  text
                  type="primary"
                  size="small"
                  @click="openEntry(row)"
                >
                  查看
                </el-button>
              </template>
            </el-table-column>
            <template #empty>
              <el-empty description="当前筛选条件下暂无录入数据" :image-size="80" />
            </template>
          </el-table>
        </div>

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
      </template>
    </div>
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

.filter-template {
  width: 220px;
}

.filter-select {
  width: 150px;
}

.filter-keyword {
  width: 200px;
}

.table-wrap {
  min-height: 120px;
}

.pagination {
  display: flex;
  justify-content: flex-end;
  padding: 14px 16px;
  border-top: 1px solid var(--border);
}
</style>
