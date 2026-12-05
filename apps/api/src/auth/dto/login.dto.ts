import { ApiProperty } from '@nestjs/swagger';
import { IsEmail, IsString, MinLength } from 'class-validator';

export class LoginDto {
  @ApiProperty({ example: 'admin@crf.local' })
  @IsEmail({}, { message: '请输入有效邮箱' })
  email: string;

  @ApiProperty({ example: 'change-me-in-env' })
  @IsString()
  @MinLength(6, { message: '密码至少 6 位' })
  password: string;
}
