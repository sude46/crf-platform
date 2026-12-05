import { PASSWORD_PATTERN, PASSWORD_RULE_MESSAGE } from '@crf/shared';
import { ApiProperty } from '@nestjs/swagger';
import { IsString, Matches, MaxLength, MinLength } from 'class-validator';

export class ChangePasswordDto {
  @ApiProperty({ description: '当前登录密码' })
  @IsString()
  @MinLength(1, { message: '请输入当前密码' })
  @MaxLength(64)
  currentPassword: string;

  @ApiProperty({ description: '新密码' })
  @IsString()
  @Matches(PASSWORD_PATTERN, { message: PASSWORD_RULE_MESSAGE })
  newPassword: string;
}
