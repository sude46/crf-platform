import type { AuthUser } from '@crf/shared';
import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectModel } from '@nestjs/mongoose';
import * as bcrypt from 'bcryptjs';
import { Model } from 'mongoose';
import { User, type UserDocument } from './user.schema';

@Injectable()
export class UsersService implements OnModuleInit {
  private readonly logger = new Logger(UsersService.name);

  constructor(
    @InjectModel(User.name) private readonly userModel: Model<User>,
    private readonly config: ConfigService,
  ) {}

  async onModuleInit(): Promise<void> {
    await this.seedAdmin();
  }

  private async seedAdmin(): Promise<void> {
    const email = (this.config.get<string>('ADMIN_EMAIL') ?? 'admin@crf.local')
      .toLowerCase()
      .trim();
    const existing = await this.userModel.findOne({ email }).exec();
    if (existing) {
      return;
    }

    const password = this.config.get<string>('ADMIN_PASSWORD') ?? 'change-me-in-env';
    const name = this.config.get<string>('ADMIN_NAME') ?? '系统管理员';
    const passwordHash = await bcrypt.hash(password, 10);
    await this.userModel.create({
      email,
      passwordHash,
      name,
      role: 'admin',
      active: true,
    });
    this.logger.log(`已创建默认管理员账号：${email}`);
  }

  async findByEmail(email: string, withPassword = false): Promise<UserDocument | null> {
    const query = this.userModel.findOne({ email: email.toLowerCase().trim() });
    if (withPassword) {
      query.select('+passwordHash');
    }
    return query.exec();
  }

  async findById(id: string): Promise<UserDocument | null> {
    return this.userModel.findById(id).exec();
  }

  toAuthUser(user: UserDocument): AuthUser {
    return {
      id: user._id.toString(),
      email: user.email,
      name: user.name,
      role: user.role,
    };
  }
}
