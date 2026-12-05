<script setup lang="ts">
import { reactive, ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { ElMessage, type FormInstance, type FormRules } from 'element-plus';
import { getErrorMessage } from '@/api/http';
import { useAuthStore } from '@/stores/auth';

const router = useRouter();
const route = useRoute();
const auth = useAuthStore();

const formRef = ref<FormInstance>();
const loading = ref(false);
const form = reactive({
  email: 'admin@crf.local',
  password: '',
});

const rules: FormRules = {
  email: [
    { required: true, message: '请输入邮箱', trigger: 'blur' },
    { type: 'email', message: '请输入有效邮箱', trigger: 'blur' },
  ],
  password: [
    { required: true, message: '请输入密码', trigger: 'blur' },
    { min: 6, message: '密码至少 6 位', trigger: 'blur' },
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
    await auth.login(form.email, form.password);
    ElMessage.success('登录成功');
    const redirect =
      typeof route.query.redirect === 'string' ? route.query.redirect : '/';
    await router.replace(redirect);
  } catch (error) {
    ElMessage.error(getErrorMessage(error, '登录失败'));
  } finally {
    loading.value = false;
  }
}
</script>

<template>
  <div class="login-page">
    <section class="brand-panel">
      <div class="brand-mark">CRF</div>
      <h1>临床研究表单平台</h1>
      <p class="brand-desc">
        自定义表单模板、动态字段、版本兼容与数据联动，
        面向复杂临床研究场景的录入系统。
      </p>
      <ul class="feature-list">
        <li>表单模板与录入数据分离</li>
        <li>新增字段不影响历史数据</li>
        <li>条件显隐与数据域校验</li>
        <li>可重复分组与多阶段随访</li>
      </ul>
    </section>

    <section class="form-panel">
      <div class="form-card">
        <h2>登录系统</h2>
        <p class="form-subtitle">使用分配给你的账号登录</p>

        <el-form
          ref="formRef"
          :model="form"
          :rules="rules"
          label-position="top"
          size="large"
          @submit.prevent="submit"
        >
          <el-form-item label="邮箱" prop="email">
            <el-input
              v-model="form.email"
              placeholder="请输入邮箱"
              autocomplete="username"
            />
          </el-form-item>
          <el-form-item label="密码" prop="password">
            <el-input
              v-model="form.password"
              type="password"
              show-password
              placeholder="请输入密码"
              autocomplete="current-password"
              @keyup.enter="submit"
            />
          </el-form-item>
          <el-button
            class="submit-button"
            type="primary"
            native-type="submit"
            :loading="loading"
          >
            登录
          </el-button>
        </el-form>

        <p class="hint">
          首次启动会自动创建管理员账号，账号信息见项目 README。
        </p>
      </div>
    </section>
  </div>
</template>

<style scoped>
.login-page {
  display: grid;
  grid-template-columns: minmax(360px, 1.1fr) minmax(360px, 0.9fr);
  min-height: 100%;
}

.brand-panel {
  display: flex;
  flex-direction: column;
  justify-content: center;
  padding: 64px clamp(32px, 7vw, 96px);
  color: #eaf2ff;
  background:
    radial-gradient(circle at 20% 10%, rgba(96, 165, 250, 0.35), transparent 45%),
    linear-gradient(145deg, #0f2a52 0%, #123b6d 55%, #0b2444 100%);
}

.brand-mark {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 64px;
  height: 64px;
  margin-bottom: 28px;
  border-radius: 16px;
  color: #0f2a52;
  font-size: 22px;
  font-weight: 800;
  letter-spacing: 1px;
  background: #eaf2ff;
}

.brand-panel h1 {
  margin: 0 0 16px;
  font-size: clamp(28px, 3vw, 40px);
  line-height: 1.2;
}

.brand-desc {
  max-width: 460px;
  margin: 0 0 32px;
  color: rgba(234, 242, 255, 0.78);
  font-size: 15px;
  line-height: 1.8;
}

.feature-list {
  display: grid;
  gap: 12px;
  margin: 0;
  padding: 0;
  list-style: none;
}

.feature-list li {
  position: relative;
  padding-left: 20px;
  color: rgba(234, 242, 255, 0.9);
  font-size: 14px;
}

.feature-list li::before {
  content: '';
  position: absolute;
  top: 7px;
  left: 0;
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: #60a5fa;
}

.form-panel {
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 48px 24px;
  background: #f4f7fb;
}

.form-card {
  width: min(420px, 100%);
  padding: 40px 36px;
  border: 1px solid #e6edf6;
  border-radius: 20px;
  background: #ffffff;
  box-shadow: 0 20px 60px rgba(15, 42, 82, 0.08);
}

.form-card h2 {
  margin: 0 0 8px;
  font-size: 26px;
  color: #10233f;
}

.form-subtitle {
  margin: 0 0 28px;
  color: #7a8aa0;
  font-size: 14px;
}

.submit-button {
  width: 100%;
  margin-top: 8px;
}

.hint {
  margin: 20px 0 0;
  color: #9aa8ba;
  font-size: 12px;
  line-height: 1.6;
}

@media (max-width: 900px) {
  .login-page {
    grid-template-columns: 1fr;
  }

  .brand-panel {
    display: none;
  }

  .form-panel {
    min-height: 100vh;
  }
}
</style>
