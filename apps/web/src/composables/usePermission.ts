import { hasPermission, type Permission } from '@crf/shared';
import { useAuthStore } from '@/stores/auth';

/**
 * 前端权限判断。与后端共用同一份角色权限矩阵，用于控制入口显隐，
 * 真正的访问控制仍由后端权限守卫保证。
 */
export function usePermission() {
  const auth = useAuthStore();

  function can(permission: Permission): boolean {
    return hasPermission(auth.user?.role, permission);
  }

  return { can };
}
