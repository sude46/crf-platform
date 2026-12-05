import type { AuthUser } from '@crf/shared';
import { defineStore } from 'pinia';
import { computed, ref } from 'vue';
import { fetchProfile, login as loginApi } from '@/api/auth';
import { TOKEN_KEY } from '@/api/http';

export const useAuthStore = defineStore('auth', () => {
  const token = ref(localStorage.getItem(TOKEN_KEY) ?? '');
  const user = ref<AuthUser | null>(null);

  const isAuthenticated = computed(() => token.value.length > 0);

  async function login(email: string, password: string): Promise<void> {
    const result = await loginApi(email, password);
    token.value = result.accessToken;
    user.value = result.user;
    localStorage.setItem(TOKEN_KEY, result.accessToken);
  }

  async function loadProfile(): Promise<void> {
    if (!token.value) {
      return;
    }
    user.value = await fetchProfile();
  }

  function logout(): void {
    token.value = '';
    user.value = null;
    localStorage.removeItem(TOKEN_KEY);
  }

  return {
    token,
    user,
    isAuthenticated,
    login,
    loadProfile,
    logout,
  };
});
