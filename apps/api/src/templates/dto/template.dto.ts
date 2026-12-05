import type { SectionSchema } from '@crf/shared';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsArray,
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
} from 'class-validator';

export class CreateTemplateDto {
  @ApiProperty({ example: 'ERCP 临床研究 CRF' })
  @IsString()
  @MinLength(1, { message: '模板名称不能为空' })
  @MaxLength(100, { message: '模板名称最多 100 个字符' })
  name: string;

  @ApiPropertyOptional({ example: '用于 ERCP 手术患者的多阶段随访' })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  description?: string;

  @ApiPropertyOptional({ description: '初始分组与字段配置' })
  @IsOptional()
  @IsArray()
  sections?: SectionSchema[];
}

export class UpdateTemplateDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MinLength(1, { message: '模板名称不能为空' })
  @MaxLength(100)
  name?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(500)
  description?: string;

  @ApiPropertyOptional({ description: '草稿分组与字段配置' })
  @IsOptional()
  @IsArray()
  sections?: SectionSchema[];
}

export class PublishTemplateDto {
  @ApiPropertyOptional({ example: '新增随访字段' })
  @IsOptional()
  @IsString()
  @MaxLength(200)
  note?: string;
}
