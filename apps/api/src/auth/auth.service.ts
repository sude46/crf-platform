import type { AuthUser } from '@crf/shared';
import {
  BadRequestException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcryptjs';
import { UsersService } from '../users/users.service';
import { ChangePasswordDto } from './dto/change-password.dto';
import { LoginDto } from './dto/login.dto';

export interface LoginResult {
  accessToken: string;
  refreshToken: string;
  user: AuthUser;
}

interface TokenPayload {
  sub: string;
  email: string;
  role: string;
  tokenVersion: number;
  type: 'access' | 'refresh';
}

@Injectable()
export class AuthService {
  constructor(
    private readonly usersService: UsersService,
    private readonly jwtService: JwtService,
    private readonly config: ConfigService,
  ) {}

  private get accessTtl(): number {
    return Number(this.config.get('ACCESS_TOKEN_TTL_SECONDS') ?? 900);
  }

  private get refreshTtl(): number {
    return Number(this.config.get('REFRESH_TOKEN_TTL_SECONDS') ?? 60 * 60 * 24 * 7);
  }

  private async issueTokens(
    user: {
      id: string;
      email: string;
      role: string;
      tokenVersion: number;
    },
    authUser: AuthUser,
  ): Promise<LoginResult> {
    const base = {
      sub: user.id,
      email: user.email,
      role: user.role,
      tokenVersion: user.tokenVersion,
    };
    const [accessToken, refreshToken] = await Promise.all([
      this.jwtService.signAsync(
        { ...base, type: 'access' } satisfies TokenPayload,
        { expiresIn: this.accessTtl },
      ),
      this.jwtService.signAsync(
        { ...base, type: 'refresh' } satisfies TokenPayload,
        { expiresIn: this.refreshTtl },
      ),
    ]);
    return { accessToken, refreshToken, user: authUser };
  }

  async login(dto: LoginDto): Promise<LoginResult> {
    const user = await this.usersService.findByEmail(dto.email, true);
    if (!user || !user.active) {
      throw new UnauthorizedException('邮箱或密码错误');
    }

    const matched = await bcrypt.compare(dto.password, user.passwordHash);
    if (!matched) {
      throw new UnauthorizedException('邮箱或密码错误');
    }

    return this.issueTokens(
      {
        id: user._id.toString(),
        email: user.email,
        role: user.role,
        tokenVersion: user.tokenVersion ?? 0,
      },
      this.usersService.toAuthUser(user),
    );
  }

  async refresh(refreshToken: string | undefined): Promise<LoginResult> {
    if (!refreshToken) {
      throw new UnauthorizedException('登录状态已失效');
    }
    let payload: TokenPayload;
    try {
      payload = await this.jwtService.verifyAsync<TokenPayload>(refreshToken);
    } catch {
      throw new UnauthorizedException('登录状态已失效');
    }
    if (payload.type !== 'refresh') {
      throw new UnauthorizedException('登录状态已失效');
    }

    const user = await this.usersService.findById(payload.sub);
    if (
      !user ||
      !user.active ||
      (user.tokenVersion ?? 0) !== (payload.tokenVersion ?? 0)
    ) {
      throw new UnauthorizedException('登录状态已失效');
    }

    return this.issueTokens(
      {
        id: user._id.toString(),
        email: user.email,
        role: user.role,
        tokenVersion: user.tokenVersion ?? 0,
      },
      this.usersService.toAuthUser(user),
    );
  }

  async logout(userId: string): Promise<void> {
    await this.usersService.incrementTokenVersion(userId);
  }

  async changePassword(userId: string, dto: ChangePasswordDto): Promise<void> {
    const matched = await this.usersService.verifyPassword(
      userId,
      dto.currentPassword,
    );
    if (!matched) {
      throw new BadRequestException('当前密码不正确');
    }
    if (dto.currentPassword === dto.newPassword) {
      throw new BadRequestException('新密码不能与当前密码相同');
    }
    await this.usersService.setPassword(
      userId,
      await bcrypt.hash(dto.newPassword, 10),
    );
  }
}
