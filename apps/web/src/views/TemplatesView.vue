<script setup lang="ts">
import { onMounted, reactive, ref } from 'vue';
import { useRouter } from 'vue-router';
import type { SectionSchema, TemplateStatus } from '@crf/shared';
import { ElMessage } from 'element-plus';
import { getErrorMessage } from '@/api/http';
import {
  createTemplate,
  listTemplates,
  type TemplateSummary,
} from '@/api/templates';
import { usePermission } from '@/composables/usePermission';

const router = useRouter();
const { can } = usePermission();
const templates = ref<TemplateSummary[]>([]);
const loading = ref(false);
const dialogVisible = ref(false);
const creating = ref(false);

const form = reactive({
  name: '',
  description: '',
});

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

const starterSections: SectionSchema[] = [
  {
    key: 'basic',
    title: '基本信息',
    description: '受试者基础资料',
    stageScope: ['admission'],
    fields: [
      { key: 'subjectName', label: '姓名', type: 'text', required: true },
      {
        key: 'sex',
        label: '性别',
        type: 'radio',
        options: [
          { label: '男', value: 1 },
          { label: '女', value: 2 },
        ],
      },
    ],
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
    templates.value = await listTemplates();
  } catch (error) {
    ElMessage.error(getErrorMessage(error, '模板加载失败'));
  } finally {
    loading.value = false;
  }
}

function openCreate(): void {
  form.name = '';
  form.description = '';
  dialogVisible.value = true;
}

async function submitCreate(): Promise<void> {
  if (!form.name.trim()) {
    ElMessage.warning('请输入模板名称');
    return;
  }
  creating.value = true;
  try {
    const created = await createTemplate({
      name: form.name.trim(),
      description: form.description.trim(),
      sections: starterSections,
    });
    ElMessage.success('模板已创建');
    dialogVisible.value = false;
    await router.push(`/designer/${created.id}`);
  } catch (error) {
    ElMessage.error(getErrorMessage(error, '创建模板失败'));
  } finally {
    creating.value = false;
  }
}

function openDesigner(template: TemplateSummary): void {
  if (!can('template:write')) {
    return;
  }
  void router.push(`/designer/${template.id}`);
}

onMounted(load);
</script>

<template>
  <div class="page">
    <div class="page-toolbar">
      <p class="page-desc">
        共 {{ templates.length }} 个模板。配置分组与字段后发布版本，发布后即可用于受试者录入。
      </p>
      <el-button v-if="can('template:write')" type="primary" @click="openCreate">
        新建模板
      </el-button>
    </div>

    <div class="panel">
      <el-table v-loading="loading" :data="templates" @row-click="openDesigner">
        <el-table-column label="模板名称" min-width="220">
          <template #default="{ row }">
            <div class="template-name">{{ row.name }}</div>
            <div class="template-desc">{{ row.description || '暂无说明' }}</div>
          </template>
        </el-table-column>
        <el-table-column label="状态" width="120">
          <template #default="{ row }">
            <el-tag
              size="small"
              :type="statusTypes[row.status as TemplateStatus]"
              effect="light"
            >
              {{ statusLabels[row.status as TemplateStatus] }}
            </el-tag>
            <span
              v-if="row.hasUnpublishedChanges"
              class="draft-hint"
            >有未发布修改</span>
          </template>
        </el-table-column>
        <el-table-column label="当前版本" width="96">
          <template #default="{ row }">
            v{{ row.currentVersion }}
          </template>
        </el-table-column>
        <el-table-column prop="sectionCount" label="分组" width="80" />
        <el-table-column prop="fieldCount" label="字段" width="80" />
        <el-table-column label="更新时间" width="170">
          <template #default="{ row }">
            <span class="muted">{{ formatDate(row.updatedAt) }}</span>
          </template>
        </el-table-column>
        <el-table-column
          v-if="can('template:write')"
          label="操作"
          width="100"
          fixed="right"
        >
          <template #default="{ row }">
            <el-button
              text
              type="primary"
              size="small"
              @click.stop="openDesigner(row)"
            >
              进入设计
            </el-button>
          </template>
        </el-table-column>
        <template #empty>
          <el-empty description="还没有表单模板" :image-size="80">
            <el-button
              v-if="can('template:write')"
              type="primary"
              size="small"
              @click="openCreate"
            >
              新建模板
            </el-button>
          </el-empty>
        </template>
      </el-table>
    </div>

    <el-dialog v-model="dialogVisible" title="新建模板" width="480px">
      <el-form label-position="top">
        <el-form-item label="模板名称" required>
          <el-input
            v-model="form.name"
            placeholder="例如：ERCP 临床研究 CRF"
            maxlength="100"
            show-word-limit
          />
        </el-form-item>
        <el-form-item label="模板说明">
          <el-input
            v-model="form.description"
            type="textarea"
            :rows="3"
            placeholder="简要说明该模板的用途"
            maxlength="500"
            show-word-limit
          />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="dialogVisible = false">取消</el-button>
        <el-button type="primary" :loading="creating" @click="submitCreate">
          创建并设计
        </el-button>
      </template>
    </el-dialog>
  </div>
</template>

<style scoped>
.template-name {
  font-size: 13px;
  font-weight: 500;
  color: var(--text);
}

.template-desc {
  margin-top: 3px;
  color: var(--text-muted);
  font-size: 12px;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

:deep(.el-table__row) {
  cursor: pointer;
}

.draft-hint {
  display: block;
  margin-top: 4px;
  color: var(--warning);
  font-size: 11px;
}
</style>
