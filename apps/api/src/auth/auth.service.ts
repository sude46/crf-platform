import { Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcryptjs';
import type { AuthUser } from '@crf/shared';
import { UsersService } from '../users/users.service';
import { LoginDto } from './dto/login.dto';

export interface LoginResult {
  accessToken: string;
  user: AuthUser;
}

@Injectable()
export class AuthService {
  constructor(
    private readonly usersService: UsersService,
    private readonly jwtService: JwtService,
    private readonly config: ConfigService,
  ) {}

  async login(dto: LoginDto): Promise<LoginResult> {
    const user = await this.usersService.findByEmail(dto.email, true);
    if (!user || !user.active) {
      throw new UnauthorizedException('邮箱或密码错误');
    }

    const matched = await bcrypt.compare(dto.password, user.passwordHash);
    if (!matched) {
      throw new UnauthorizedException('邮箱或密码错误');
    }

    const payload = {
      sub: user._id.toString(),
      email: user.email,
      role: user.role,
    };
    const expiresIn = Number(
      this.config.get<string>('JWT_EXPIRES_IN_SECONDS') ?? 60 * 60 * 24 * 7,
    );

    return {
      accessToken: await this.jwtService.signAsync(payload, { expiresIn }),
      user: this.usersService.toAuthUser(user),
    };
  }
}
