import {
  PASSWORD_PATTERN,
  PASSWORD_RULE_MESSAGE,
  USER_ROLES,
  type UserRole,
} from '@crf/shared';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsBoolean,
  IsEmail,
  IsIn,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  MinLength,
} from 'class-validator';

export class CreateUserDto {
  @ApiProperty({ description: '登录邮箱' })
  @IsEmail({}, { message: '邮箱格式不正确' })
  email: string;

  @ApiProperty({ description: '姓名' })
  @IsString()
  @MinLength(1, { message: '请填写姓名' })
  @MaxLength(50, { message: '姓名最多 50 个字符' })
  name: string;

  @ApiProperty({ enum: USER_ROLES })
  @IsIn(USER_ROLES, { message: '角色取值不合法' })
  role: UserRole;

  @ApiProperty({ description: '初始密码' })
  @IsString()
  @Matches(PASSWORD_PATTERN, { message: PASSWORD_RULE_MESSAGE })
  password: string;
}

export class UpdateUserDto {
  @ApiPropertyOptional({ description: '姓名' })
  @IsOptional()
  @IsString()
  @MinLength(1, { message: '请填写姓名' })
  @MaxLength(50, { message: '姓名最多 50 个字符' })
  name?: string;

  @ApiPropertyOptional({ enum: USER_ROLES })
  @IsOptional()
  @IsIn(USER_ROLES, { message: '角色取值不合法' })
  role?: UserRole;

  @ApiPropertyOptional({ description: '重置密码' })
  @IsOptional()
  @IsString()
  @Matches(PASSWORD_PATTERN, { message: PASSWORD_RULE_MESSAGE })
  password?: string;

  @ApiPropertyOptional({ description: '是否启用' })
  @IsOptional()
  @IsBoolean()
  active?: boolean;
}
