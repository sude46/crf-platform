import axios, {
  type InternalAxiosRequestConfig,
} from 'axios';

/**
 * 访问令牌仅保存在内存中，刷新令牌由服务端写入 httpOnly Cookie，
 * 避免令牌落入 localStorage 后被 XSS 直接读取。
 */
let accessToken: string | null = null;

export function setAccessToken(token: string | null): void {
  accessToken = token;
}

export function hasAccessToken(): boolean {
  return Boolean(accessToken);
}

const http = axios.create({
  baseURL: '/api',
  timeout: 15000,
  withCredentials: true,
});

http.interceptors.request.use((config) => {
  if (accessToken) {
    config.headers.Authorization = `Bearer ${accessToken}`;
  }
  return config;
});

let refreshPromise: Promise<string> | null = null;

async function requestRefresh(): Promise<string> {
  if (!refreshPromise) {
    refreshPromise = http
      .post<{ accessToken: string }>('/auth/refresh')
      .then((response) => {
        setAccessToken(response.data.accessToken);
        return response.data.accessToken;
      })
      .finally(() => {
        refreshPromise = null;
      });
  }
  return refreshPromise;
}

/** 应用启动或刷新页面时，用 httpOnly Cookie 恢复会话。 */
export async function ensureSession(): Promise<boolean> {
  if (accessToken) {
    return true;
  }
  try {
    await requestRefresh();
    return true;
  } catch {
    setAccessToken(null);
    return false;
  }
}

function redirectToLogin(): void {
  setAccessToken(null);
  if (window.location.pathname !== '/login') {
    window.location.href = '/login';
  }
}

http.interceptors.response.use(
  (response) => response,
  async (error) => {
    const config = error.config as
      | (InternalAxiosRequestConfig & { _retry?: boolean })
      | undefined;
    const status = error.response?.status;
    const url = String(config?.url ?? '');
    const isAuthEndpoint =
      url.includes('/auth/login') || url.includes('/auth/refresh');

    if (status === 401 && config && !config._retry && !isAuthEndpoint) {
      config._retry = true;
      try {
        const token = await requestRefresh();
        config.headers.Authorization = `Bearer ${token}`;
        return http(config);
      } catch {
        redirectToLogin();
      }
    }

    if (status === 401 && isAuthEndpoint) {
      setAccessToken(null);
    }

    return Promise.reject(error);
  },
);

export function getErrorMessage(error: unknown, fallback = '请求失败'): string {
  if (axios.isAxiosError(error)) {
    const data = error.response?.data as
      | { message?: string | string[] }
      | undefined;
    if (Array.isArray(data?.message)) {
      return data.message.join('；');
    }
    if (data?.message) {
      return data.message;
    }
    return error.message || fallback;
  }
  return fallback;
}

export default http;
