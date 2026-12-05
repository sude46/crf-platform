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

const router = useRouter();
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
  return new Date(value).toLocaleString('zh-CN', { hour12: false });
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
  void router.push(`/designer/${template.id}`);
}

onMounted(load);
</script>

<template>
  <div class="page">
    <header class="page-header">
      <p class="page-desc">
        创建模板、配置字段与规则，发布后用于数据采集。
      </p>
      <el-button type="primary" size="large" @click="openCreate">
        新建模板
      </el-button>
    </header>

    <div v-loading="loading" class="template-grid">
      <article
        v-for="template in templates"
        :key="template.id"
        class="template-card"
      >
        <div class="card-top">
          <div>
            <h3>{{ template.name }}</h3>
            <p>{{ template.description || '暂无模板说明' }}</p>
          </div>
          <el-tag :type="statusTypes[template.status]" effect="light">
            {{ statusLabels[template.status] }}
          </el-tag>
        </div>

        <div class="card-meta">
          <span>版本 v{{ template.currentVersion }}</span>
          <span>{{ template.sectionCount }} 个分组</span>
          <span>{{ template.fieldCount }} 个字段</span>
        </div>

        <div v-if="template.hasUnpublishedChanges" class="draft-hint">
          草稿有未发布的修改
        </div>

        <footer class="card-footer">
          <span>更新于 {{ formatDate(template.updatedAt) }}</span>
          <el-button text type="primary" @click="openDesigner(template)">
            进入设计
          </el-button>
        </footer>
      </article>

      <el-empty
        v-if="!loading && templates.length === 0"
        description="还没有模板，先创建一个吧"
      >
        <el-button type="primary" @click="openCreate">新建模板</el-button>
      </el-empty>
    </div>

    <el-dialog v-model="dialogVisible" title="新建模板" width="460px">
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
.page {
  padding: 0;
}

.page-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 24px;
  margin-bottom: 20px;
}

.page-desc {
  margin: 0;
  color: #8a99ad;
  font-size: 13px;
}

.template-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(320px, 1fr));
  gap: 18px;
  min-height: 200px;
}

.template-card {
  display: flex;
  flex-direction: column;
  padding: 22px;
  border: 1px solid #e6edf6;
  border-radius: 18px;
  background: #ffffff;
  transition: box-shadow 0.2s ease, transform 0.2s ease;
}

.template-card:hover {
  transform: translateY(-2px);
  box-shadow: 0 14px 36px rgba(15, 42, 82, 0.08);
}

.card-top {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 14px;
}

.card-top h3 {
  margin: 0 0 8px;
  font-size: 17px;
  color: #10233f;
}

.card-top p {
  margin: 0;
  color: #8a99ad;
  font-size: 13px;
  line-height: 1.6;
}

.card-meta {
  display: flex;
  flex-wrap: wrap;
  gap: 8px 16px;
  margin: 18px 0 6px;
  color: #6b7c93;
  font-size: 12px;
}

.draft-hint {
  margin-top: 6px;
  color: #b88230;
  font-size: 12px;
}

.card-footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  margin-top: auto;
  padding-top: 16px;
  color: #9aa8ba;
  font-size: 12px;
}

@media (max-width: 900px) {
  .page-header {
    flex-direction: column;
    align-items: flex-start;
  }
}
</style>
