import type { AuthUser, UserAccount } from '@crf/shared';
import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
  OnModuleInit,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectModel } from '@nestjs/mongoose';
import * as bcrypt from 'bcryptjs';
import { Model } from 'mongoose';
import {
  AuditService,
  type AuditFieldChange,
} from '../audit/audit.service';
import { CreateUserDto, UpdateUserDto } from './dto/user.dto';
import { User, type UserDocument } from './user.schema';

@Injectable()
export class UsersService implements OnModuleInit {
  private readonly logger = new Logger(UsersService.name);

  constructor(
    @InjectModel(User.name) private readonly userModel: Model<User>,
    private readonly config: ConfigService,
    private readonly auditService: AuditService,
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

    const password = this.config.get<string>('ADMIN_PASSWORD');
    if (!password) {
      throw new Error('ADMIN_PASSWORD 未配置，无法创建初始管理员');
    }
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
      mustChangePassword: user.mustChangePassword ?? false,
    };
  }

  private toAccount(user: UserDocument): UserAccount {
    const timestamps = user as unknown as {
      createdAt?: Date;
      updatedAt?: Date;
    };
    return {
      id: user._id.toString(),
      email: user.email,
      name: user.name,
      role: user.role,
      active: user.active,
      createdAt: timestamps.createdAt
        ? new Date(timestamps.createdAt).toISOString()
        : null,
      updatedAt: timestamps.updatedAt
        ? new Date(timestamps.updatedAt).toISOString()
        : null,
    };
  }

  async listUsers(): Promise<UserAccount[]> {
    const users = await this.userModel
      .find()
      .sort({ role: 1, createdAt: 1 })
      .exec();
    return users.map((user) => this.toAccount(user));
  }

  async createUser(
    dto: CreateUserDto,
    operator: AuthUser,
  ): Promise<UserAccount> {
    const email = dto.email.toLowerCase().trim();
    const existing = await this.findByEmail(email);
    if (existing) {
      throw new BadRequestException('该邮箱已被使用');
    }
    const created = await this.userModel.create({
      email,
      name: dto.name.trim(),
      role: dto.role,
      active: true,
      mustChangePassword: true,
      passwordHash: await bcrypt.hash(dto.password, 10),
    });
    await this.auditService.record(
      {
        action: 'user.create',
        entityType: 'user',
        entityId: created._id.toString(),
        operator,
      },
      [
        {
          path: 'email',
          label: '账号邮箱',
          oldValue: '',
          newValue: created.email,
        },
        {
          path: 'role',
          label: '角色',
          oldValue: '',
          newValue: created.role,
        },
      ],
    );
    return this.toAccount(created);
  }

  async updateUser(
    id: string,
    dto: UpdateUserDto,
    operator: AuthUser,
  ): Promise<UserAccount> {
    const user = await this.userModel.findById(id).exec();
    if (!user) {
      throw new NotFoundException('账号不存在');
    }
    const before = {
      name: user.name,
      role: user.role,
      active: user.active,
    };

    if (id === operator.id) {
      if (dto.active === false) {
        throw new BadRequestException('不能停用自己的账号');
      }
      if (dto.role !== undefined && dto.role !== user.role) {
        throw new BadRequestException('不能修改自己的角色');
      }
    }

    const nextRole = dto.role ?? user.role;
    const nextActive = dto.active ?? user.active;
    if (user.role === 'admin' && user.active) {
      const removesAdmin = nextRole !== 'admin' || !nextActive;
      if (removesAdmin) {
        const activeAdmins = await this.userModel
          .countDocuments({ role: 'admin', active: true })
          .exec();
        if (activeAdmins <= 1) {
          throw new BadRequestException('系统至少需要保留一个启用的管理员账号');
        }
      }
    }

    if (dto.name !== undefined) {
      user.name = dto.name.trim();
    }
    if (dto.role !== undefined) {
      user.role = dto.role;
    }
    if (dto.active !== undefined) {
      user.active = dto.active;
    }
    if (dto.password !== undefined) {
      user.passwordHash = await bcrypt.hash(dto.password, 10);
      user.mustChangePassword = true;
      user.tokenVersion = (user.tokenVersion ?? 0) + 1;
    }
    if (dto.active === false) {
      user.tokenVersion = (user.tokenVersion ?? 0) + 1;
    }
    await user.save();

    const changes: AuditFieldChange[] = [];
    if (before.name !== user.name) {
      changes.push({
        path: 'name',
        label: '姓名',
        oldValue: before.name,
        newValue: user.name,
      });
    }
    if (before.role !== user.role) {
      changes.push({
        path: 'role',
        label: '角色',
        oldValue: before.role,
        newValue: user.role,
      });
    }
    if (before.active !== user.active) {
      changes.push({
        path: 'active',
        label: '启用状态',
        oldValue: before.active ? '启用' : '停用',
        newValue: user.active ? '启用' : '停用',
      });
    }
    if (dto.password !== undefined) {
      changes.push({
        path: 'password',
        label: '密码',
        oldValue: '已设置',
        newValue: '管理员重置',
      });
    }
    if (changes.length > 0) {
      await this.auditService.record(
        {
          action: 'user.update',
          entityType: 'user',
          entityId: user._id.toString(),
          operator,
        },
        changes,
      );
    }
    return this.toAccount(user);
  }

  /** 校验当前用户密码，用于提交数据时的电子签名确认。 */
  async verifyPassword(id: string, password: string): Promise<boolean> {
    const user = await this.userModel
      .findById(id)
      .select('+passwordHash')
      .exec();
    if (!user || !user.active) {
      return false;
    }
    return bcrypt.compare(password, user.passwordHash);
  }

  /** 递增令牌版本，使已签发的访问/刷新令牌全部失效。 */
  async incrementTokenVersion(id: string): Promise<void> {
    await this.userModel
      .updateOne({ _id: id }, { $inc: { tokenVersion: 1 } })
      .exec();
  }

  /** 设置新密码并清除强制改密标记，同时使旧令牌失效。 */
  async setPassword(id: string, passwordHash: string): Promise<void> {
    await this.userModel
      .updateOne(
        { _id: id },
        {
          $set: { passwordHash, mustChangePassword: false },
          $inc: { tokenVersion: 1 },
        },
      )
      .exec();
  }
}
