<script setup lang="ts">
import { PASSWORD_PATTERN, PASSWORD_RULE_MESSAGE } from '@crf/shared';
import { ElMessage, type FormInstance, type FormRules } from 'element-plus';
import { reactive, ref } from 'vue';
import { useRouter } from 'vue-router';
import { changePassword } from '@/api/auth';
import { getErrorMessage } from '@/api/http';
import { useAuthStore } from '@/stores/auth';

const router = useRouter();
const auth = useAuthStore();

const formRef = ref<FormInstance>();
const loading = ref(false);
const form = reactive({
  currentPassword: '',
  newPassword: '',
  confirmPassword: '',
});

const rules: FormRules = {
  currentPassword: [
    { required: true, message: '请输入当前密码', trigger: 'blur' },
  ],
  newPassword: [
    { required: true, message: '请输入新密码', trigger: 'blur' },
    {
      pattern: PASSWORD_PATTERN,
      message: PASSWORD_RULE_MESSAGE,
      trigger: 'blur',
    },
  ],
  confirmPassword: [
    {
      validator: (_rule, value: string, callback) => {
        if (value !== form.newPassword) {
          callback(new Error('两次输入的新密码不一致'));
          return;
        }
        callback();
      },
      trigger: 'blur',
    },
  ],
};

async function submit(): Promise<void> {
  if (!formRef.value) {
    return;
  }
  const valid = await formRef.value.validate().catch(() => false);
  if (!valid) {
    return;
  }

  loading.value = true;
  try {
    await changePassword(form.currentPassword, form.newPassword);
    ElMessage.success('密码已修改，请使用新密码重新登录');
    await auth.logout();
    await router.replace('/login');
  } catch (error) {
    ElMessage.error(getErrorMessage(error, '修改密码失败'));
  } finally {
    loading.value = false;
  }
}

async function backToLogin(): Promise<void> {
  await auth.logout();
  await router.replace('/login');
}
</script>

<template>
  <div class="page">
    <div class="card">
      <h1>修改密码</h1>
      <p class="desc">
        {{
          auth.user?.mustChangePassword
            ? '当前为初始密码，需修改后才能继续使用系统。'
            : '修改成功后需要使用新密码重新登录。'
        }}
      </p>

      <el-form
        ref="formRef"
        :model="form"
        :rules="rules"
        label-position="top"
        @submit.prevent="submit"
      >
        <el-form-item label="当前密码" prop="currentPassword">
          <el-input
            v-model="form.currentPassword"
            type="password"
            show-password
            autocomplete="current-password"
          />
        </el-form-item>
        <el-form-item label="新密码" prop="newPassword">
          <el-input
            v-model="form.newPassword"
            type="password"
            show-password
            autocomplete="new-password"
          />
        </el-form-item>
        <el-form-item label="确认新密码" prop="confirmPassword">
          <el-input
            v-model="form.confirmPassword"
            type="password"
            show-password
            autocomplete="new-password"
            @keyup.enter="submit"
          />
        </el-form-item>

        <p class="hint">密码至少 10 位，且需包含大写字母、小写字母和数字。</p>

        <div class="actions">
          <el-button @click="backToLogin">返回登录</el-button>
          <el-button type="primary" native-type="submit" :loading="loading">
            确认修改
          </el-button>
        </div>
      </el-form>
    </div>
  </div>
</template>

<style scoped>
.page {
  display: flex;
  align-items: center;
  justify-content: center;
  min-height: 100vh;
  padding: 24px;
  background: var(--app-bg);
}

.card {
  width: 400px;
  max-width: 100%;
  padding: 32px;
  border: 1px solid var(--border);
  border-radius: 10px;
  background: var(--surface);
  box-shadow: var(--shadow-md);
}

h1 {
  margin: 0;
  font-size: 18px;
  font-weight: 600;
}

.desc {
  margin: 12px 0 20px;
  color: var(--text-secondary);
  font-size: 13px;
  line-height: 1.6;
}

.hint {
  margin: 0 0 16px;
  color: var(--text-muted);
  font-size: 12px;
}

.actions {
  display: flex;
  justify-content: flex-end;
  gap: 10px;
}
</style>
