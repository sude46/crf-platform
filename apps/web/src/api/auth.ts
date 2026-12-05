import type { AuthUser } from '@crf/shared';
import http from './http';

export interface LoginResponse {
  accessToken: string;
  user: AuthUser;
}

export async function login(email: string, password: string): Promise<LoginResponse> {
  const { data } = await http.post<LoginResponse>('/auth/login', {
    email,
    password,
  });
  return data;
}

export async function fetchProfile(): Promise<AuthUser> {
  const { data } = await http.get<AuthUser>('/auth/profile');
  return data;
}

export async function logout(): Promise<void> {
  await http.post('/auth/logout');
}

export async function changePassword(
  currentPassword: string,
  newPassword: string,
): Promise<void> {
  await http.post('/auth/change-password', { currentPassword, newPassword });
}
