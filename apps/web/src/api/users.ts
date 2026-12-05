import type { UserAccount, UserRole } from '@crf/shared';
import http from './http';

export interface CreateUserPayload {
  email: string;
  name: string;
  role: UserRole;
  password: string;
}

export interface UpdateUserPayload {
  name?: string;
  role?: UserRole;
  password?: string;
  active?: boolean;
}

export async function listUsers(): Promise<UserAccount[]> {
  const { data } = await http.get<UserAccount[]>('/users');
  return data;
}

export async function createUser(
  payload: CreateUserPayload,
): Promise<UserAccount> {
  const { data } = await http.post<UserAccount>('/users', payload);
  return data;
}

export async function updateUser(
  id: string,
  payload: UpdateUserPayload,
): Promise<UserAccount> {
  const { data } = await http.patch<UserAccount>(`/users/${id}`, payload);
  return data;
}
