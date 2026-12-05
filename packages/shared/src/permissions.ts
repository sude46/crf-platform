import type { UserRole } from './types';

/**
 * 权限点定义。后端按权限点做接口授权，前端按同一份矩阵控制入口显隐，
 * 保证前后端对角色能力的理解一致。
 */
export const PERMISSIONS = [
  'subject:read',
  'subject:write',
  'subject:delete',
  'submission:read',
  'submission:write',
  'submission:submit',
  'submission:reopen',
  'query:read',
  'query:write',
  'query:resolve',
  'study:read',
  'study:write',
  'study:delete',
  'template:read',
  'template:write',
  'template:publish',
  'audit:read',
  'user:read',
  'user:write',
] as const;

export type Permission = (typeof PERMISSIONS)[number];

export const PERMISSION_LABELS: Record<Permission, string> = {
  'subject:read': '查看受试者',
  'subject:write': '维护受试者',
  'subject:delete': '删除受试者',
  'submission:read': '查看录入数据',
  'submission:write': '保存录入数据',
  'submission:submit': '提交阶段数据',
  'submission:reopen': '撤回已提交数据',
  'query:read': '查看数据质疑',
  'query:write': '发起数据质疑',
  'query:resolve': '处理数据质疑',
  'study:read': '查看研究项目',
  'study:write': '维护研究项目',
  'study:delete': '删除研究项目',
  'template:read': '查看表单模板',
  'template:write': '设计表单模板',
  'template:publish': '发布模板版本',
  'audit:read': '查看操作记录',
  'user:read': '查看账号',
  'user:write': '管理账号与角色',
};

const ROLE_PERMISSIONS: Record<UserRole, readonly Permission[]> = {
  admin: PERMISSIONS,
  designer: [
    'subject:read',
    'submission:read',
    'query:read',
    'study:read',
    'template:read',
    'template:write',
    'template:publish',
  ],
  recorder: [
    'subject:read',
    'subject:write',
    'submission:read',
    'submission:write',
    'submission:submit',
    'submission:reopen',
    'query:read',
    'query:write',
    'query:resolve',
    'study:read',
    'template:read',
  ],
  viewer: [
    'subject:read',
    'submission:read',
    'query:read',
    'study:read',
    'template:read',
    'audit:read',
  ],
};

export function getRolePermissions(role: UserRole | null | undefined): readonly Permission[] {
  if (!role) {
    return [];
  }
  return ROLE_PERMISSIONS[role] ?? [];
}

export function hasPermission(
  role: UserRole | null | undefined,
  permission: Permission,
): boolean {
  return getRolePermissions(role).includes(permission);
}

export function hasAnyPermission(
  role: UserRole | null | undefined,
  permissions: readonly Permission[],
): boolean {
  const granted = getRolePermissions(role);
  return permissions.some((permission) => granted.includes(permission));
}
