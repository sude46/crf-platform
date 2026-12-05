<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { useRouter } from 'vue-router';
import { ElMessage } from 'element-plus';
import {
  DATA_QUERY_STATUS_LABELS,
  STAGE_LABELS,
  type DataQueryStatus,
  type StageKey,
} from '@crf/shared';
import { getErrorMessage } from '@/api/http';
import {
  getDataQuerySummary,
  listDataQueries,
  type DataQueryItem,
  type DataQuerySummary,
} from '@/api/queries';

const router = useRouter();

const loading = ref(false);
const items = ref<DataQueryItem[]>([]);
const summary = ref<DataQuerySummary>({ openCount: 0, total: 0 });
const statusFilter = ref<DataQueryStatus | ''>('open');

const statusTypes: Record<DataQueryStatus, 'warning' | 'success'> = {
  open: 'warning',
  resolved: 'success',
};

const pendingCount = computed(
  () => items.value.filter((item) => item.status === 'open').length,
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

async function load(): Promise<void> {
  loading.value = true;
  try {
    const [list, counts] = await Promise.all([
      listDataQueries({
        status: statusFilter.value || undefined,
      }),
      getDataQuerySummary(),
    ]);
    items.value = list;
    summary.value = counts;
  } catch (error) {
    ElMessage.error(getErrorMessage(error, '数据质疑加载失败'));
  } finally {
    loading.value = false;
  }
}

function openSubject(row: DataQueryItem): void {
  void router.push(`/subjects/${row.subjectId}`);
}

onMounted(load);
</script>

<template>
  <div class="page">
    <div class="page-toolbar">
      <p class="page-desc">
        共 {{ summary.total }} 条质疑，其中 {{ summary.openCount }} 条待处理。点击行进入受试者详情处理。
      </p>
      <el-radio-group v-model="statusFilter" @change="load">
        <el-radio-button value="open">待处理</el-radio-button>
        <el-radio-button value="">全部</el-radio-button>
        <el-radio-button value="resolved">已解决</el-radio-button>
      </el-radio-group>
    </div>

    <div class="panel">
      <el-table
        v-loading="loading"
        :data="items"
        class="query-table"
        @row-click="openSubject"
      >
        <el-table-column label="受试者编号" width="132">
          <template #default="{ row }">
            <span class="mono">{{ row.subjectNo || '—' }}</span>
          </template>
        </el-table-column>
        <el-table-column label="姓名" width="110">
          <template #default="{ row }">
            {{ row.subjectName || '—' }}
          </template>
        </el-table-column>
        <el-table-column label="访视阶段" width="100">
          <template #default="{ row }">
            {{ STAGE_LABELS[row.stage as StageKey] }}
          </template>
        </el-table-column>
        <el-table-column label="关联字段" width="130">
          <template #default="{ row }">
            <span :class="{ muted: !row.fieldLabel }">
              {{ row.fieldLabel || '—' }}
            </span>
          </template>
        </el-table-column>
        <el-table-column label="质疑内容" min-width="240">
          <template #default="{ row }">
            <span class="query-message">{{ row.message }}</span>
            <span
              v-if="row.status === 'resolved' && row.resolution"
              class="query-resolution"
            >
              处理：{{ row.resolution }}
            </span>
          </template>
        </el-table-column>
        <el-table-column label="状态" width="96">
          <template #default="{ row }">
            <el-tag
              size="small"
              :type="statusTypes[row.status as DataQueryStatus]"
              effect="light"
            >
              {{ DATA_QUERY_STATUS_LABELS[row.status as DataQueryStatus] }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="发起人" width="110">
          <template #default="{ row }">
            {{ row.createdByName || '系统' }}
          </template>
        </el-table-column>
        <el-table-column label="发起时间" width="160">
          <template #default="{ row }">
            <span class="muted">{{ formatDate(row.createdAt) }}</span>
          </template>
        </el-table-column>
        <el-table-column label="操作" width="80" fixed="right">
          <template #default="{ row }">
            <el-button text type="primary" size="small" @click.stop="openSubject(row)">
              查看
            </el-button>
          </template>
        </el-table-column>
        <template #empty>
          <el-empty
            :description="
              statusFilter === 'open' ? '暂无待处理的质疑' : '暂无数据质疑'
            "
            :image-size="80"
          />
        </template>
      </el-table>

      <div v-if="statusFilter === 'open'" class="pending-hint">
        当前列表 {{ pendingCount }} 条待处理。
      </div>
    </div>
  </div>
</template>

<style scoped>
.query-table {
  width: 100%;
  cursor: pointer;
}

.query-message {
  display: block;
  color: var(--text);
  font-size: 13px;
  line-height: 1.5;
}

.query-resolution {
  display: block;
  margin-top: 3px;
  color: var(--text-muted);
  font-size: 12px;
  line-height: 1.5;
}

.pending-hint {
  padding: 12px 16px;
  border-top: 1px solid var(--border);
  color: var(--text-muted);
  font-size: 12px;
}
</style>
