import type { AuthUser } from '@crf/shared';
import { defineStore } from 'pinia';
import { computed, ref } from 'vue';
import {
  fetchProfile,
  login as loginApi,
  logout as logoutApi,
} from '@/api/auth';
import { ensureSession, setAccessToken } from '@/api/http';

export const useAuthStore = defineStore('auth', () => {
  const user = ref<AuthUser | null>(null);

  const isAuthenticated = computed(() => user.value !== null);

  async function login(email: string, password: string): Promise<AuthUser> {
    const result = await loginApi(email, password);
    setAccessToken(result.accessToken);
    user.value = result.user;
    return result.user;
  }

  /**
   * 页面刷新后通过 httpOnly 刷新令牌恢复会话，并加载当前用户。
   * 服务端已校验令牌版本与强制改密状态。
   */
  async function ensureAuthenticated(): Promise<boolean> {
    const restored = await ensureSession();
    if (!restored) {
      user.value = null;
      return false;
    }
    if (!user.value) {
      try {
        user.value = await fetchProfile();
      } catch {
        user.value = null;
        return false;
      }
    }
    return true;
  }

  async function loadProfile(): Promise<void> {
    user.value = await fetchProfile();
  }

  async function logout(): Promise<void> {
    try {
      await logoutApi();
    } catch {
      // 退出接口失败也要清理本地状态
    } finally {
      setAccessToken(null);
      user.value = null;
    }
  }

  return {
    user,
    isAuthenticated,
    login,
    ensureAuthenticated,
    loadProfile,
    logout,
  };
});
