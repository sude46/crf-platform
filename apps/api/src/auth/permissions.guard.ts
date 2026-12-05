import {
  hasPermission,
  type AuthUser,
  type Permission,
} from '@crf/shared';
import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { PERMISSIONS_KEY } from './permissions.decorator';

interface RequestWithUser {
  user?: AuthUser;
}

/**
 * 按角色权限矩阵校验接口访问。必须与 JwtAuthGuard 同时使用，
 * 且 JwtAuthGuard 先执行以填充 request.user。
 */
@Injectable()
export class PermissionsGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const required =
      this.reflector.getAllAndOverride<Permission[]>(PERMISSIONS_KEY, [
        context.getHandler(),
        context.getClass(),
      ]) ?? [];

    if (required.length === 0) {
      return true;
    }

    const request = context.switchToHttp().getRequest<RequestWithUser>();
    const user = request.user;
    if (!user) {
      throw new UnauthorizedException('登录状态已失效');
    }

    const allowed = required.every((permission) =>
      hasPermission(user.role, permission),
    );
    if (!allowed) {
      throw new ForbiddenException('当前角色无权执行该操作');
    }
    return true;
  }
}
