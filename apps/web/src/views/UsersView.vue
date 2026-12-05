<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue';
import {
  ElMessage,
  type FormInstance,
  type FormRules,
} from 'element-plus';
import {
  PASSWORD_PATTERN,
  PASSWORD_RULE_MESSAGE,
  USER_ROLES,
  USER_ROLE_LABELS,
  type UserAccount,
  type UserRole,
} from '@crf/shared';
import { getErrorMessage } from '@/api/http';
import { createUser, listUsers, updateUser } from '@/api/users';
import { usePermission } from '@/composables/usePermission';
import { useAuthStore } from '@/stores/auth';

const { can } = usePermission();
const auth = useAuthStore();

const loading = ref(false);
const users = ref<UserAccount[]>([]);

const drawerVisible = ref(false);
const editingId = ref<string | null>(null);
const saving = ref(false);
const formRef = ref<FormInstance>();

const form = reactive({
  email: '',
  name: '',
  role: 'recorder' as UserRole,
  password: '',
  active: true,
});

const isSelf = computed(() => editingId.value === auth.user?.id);

const rules: FormRules = {
  email: [
    { required: true, message: '请输入登录邮箱', trigger: 'blur' },
    { type: 'email', message: '邮箱格式不正确', trigger: 'blur' },
  ],
  name: [{ required: true, message: '请输入姓名', trigger: 'blur' }],
  password: [
    {
      validator: (_rule, value: string, callback) => {
        if (!editingId.value && !value) {
          callback(new Error('请设置初始密码'));
          return;
        }
        if (value && !PASSWORD_PATTERN.test(value)) {
          callback(new Error(PASSWORD_RULE_MESSAGE));
          return;
        }
        callback();
      },
      trigger: 'blur',
    },
  ],
};

const roleTypes: Record<UserRole, 'danger' | 'warning' | 'success' | 'info'> = {
  admin: 'danger',
  designer: 'warning',
  recorder: 'success',
  viewer: 'info',
};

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
    users.value = await listUsers();
  } catch (error) {
    ElMessage.error(getErrorMessage(error, '账号加载失败'));
  } finally {
    loading.value = false;
  }
}

function openCreate(): void {
  editingId.value = null;
  form.email = '';
  form.name = '';
  form.role = 'recorder';
  form.password = '';
  form.active = true;
  drawerVisible.value = true;
}

function openEdit(user: UserAccount): void {
  editingId.value = user.id;
  form.email = user.email;
  form.name = user.name;
  form.role = user.role;
  form.password = '';
  form.active = user.active;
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
    if (editingId.value) {
      await updateUser(editingId.value, {
        name: form.name.trim(),
        role: form.role,
        active: form.active,
        password: form.password ? form.password : undefined,
      });
      ElMessage.success('账号已更新');
    } else {
      await createUser({
        email: form.email.trim(),
        name: form.name.trim(),
        role: form.role,
        password: form.password,
      });
      ElMessage.success('账号已创建');
    }
    drawerVisible.value = false;
    await load();
  } catch (error) {
    ElMessage.error(getErrorMessage(error, '保存账号失败'));
  } finally {
    saving.value = false;
  }
}

onMounted(load);
</script>

<template>
  <div class="page">
    <div class="page-toolbar">
      <p class="page-desc">
        共 {{ users.length }} 个账号。角色决定可访问的功能与数据类型，停用后账号立即无法登录。
      </p>
      <el-button v-if="can('user:write')" type="primary" @click="openCreate">
        新建账号
      </el-button>
    </div>

    <div class="panel">
      <el-table v-loading="loading" :data="users">
        <el-table-column prop="name" label="姓名" width="140">
          <template #default="{ row }">
            <div class="user-name">
              {{ row.name }}
              <el-tag v-if="row.id === auth.user?.id" size="small" effect="plain">
                当前账号
              </el-tag>
            </div>
          </template>
        </el-table-column>
        <el-table-column prop="email" label="登录邮箱" min-width="200" />
        <el-table-column label="角色" width="140">
          <template #default="{ row }">
            <el-tag
              size="small"
              :type="roleTypes[row.role as UserRole]"
              effect="light"
            >
              {{ USER_ROLE_LABELS[row.role as UserRole] }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="状态" width="100">
          <template #default="{ row }">
            <el-tag
              size="small"
              :type="row.active ? 'success' : 'info'"
              effect="light"
            >
              {{ row.active ? '启用' : '已停用' }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="创建时间" width="170">
          <template #default="{ row }">
            <span class="muted">{{ formatDate(row.createdAt) }}</span>
          </template>
        </el-table-column>
        <el-table-column
          v-if="can('user:write')"
          label="操作"
          width="100"
          fixed="right"
        >
          <template #default="{ row }">
            <el-button text type="primary" size="small" @click="openEdit(row)">
              编辑
            </el-button>
          </template>
        </el-table-column>
        <template #empty>
          <el-empty description="暂无账号" :image-size="80" />
        </template>
      </el-table>
    </div>

    <el-drawer
      v-model="drawerVisible"
      :title="editingId ? '编辑账号' : '新建账号'"
      size="420px"
    >
      <el-form ref="formRef" :model="form" :rules="rules" label-position="top">
        <el-form-item label="登录邮箱" prop="email">
          <el-input
            v-model="form.email"
            placeholder="name@crf.local"
            :disabled="Boolean(editingId)"
            maxlength="100"
          />
        </el-form-item>
        <el-form-item label="姓名" prop="name">
          <el-input v-model="form.name" placeholder="请输入姓名" maxlength="50" />
        </el-form-item>
        <el-form-item label="角色">
          <el-select
            v-model="form.role"
            class="full-width"
            :disabled="isSelf"
          >
            <el-option
              v-for="role in USER_ROLES"
              :key="role"
              :label="USER_ROLE_LABELS[role]"
              :value="role"
            />
          </el-select>
          <p v-if="isSelf" class="form-tip">当前账号不可修改自己的角色。</p>
          <p v-else class="form-hint">
            管理员可管理账号与全部数据；设计者维护模板；录入员填写数据；只读用户仅可查看。
          </p>
        </el-form-item>
        <el-form-item
          :label="editingId ? '重置密码（留空则不修改）' : '初始密码'"
          prop="password"
        >
          <el-input
            v-model="form.password"
            type="password"
            show-password
            placeholder="至少 10 位，含大小写和数字"
            maxlength="64"
          />
        </el-form-item>
        <el-form-item v-if="editingId" label="账号状态">
          <el-switch
            v-model="form.active"
            :disabled="isSelf"
            active-text="启用"
            inactive-text="停用"
          />
          <p v-if="isSelf" class="form-tip">当前账号不可停用。</p>
        </el-form-item>
      </el-form>

      <template #footer>
        <el-button @click="drawerVisible = false">取消</el-button>
        <el-button type="primary" :loading="saving" @click="submit">
          保存
        </el-button>
      </template>
    </el-drawer>
  </div>
</template>

<style scoped>
.user-name {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 13px;
  color: var(--text);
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

.form-hint {
  margin: 6px 0 0;
  color: var(--text-muted);
  font-size: 12px;
  line-height: 1.5;
}
</style>
