import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsIn,
  IsInt,
  IsObject,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';
import { STAGES, type StageKey, type SubmissionStatus } from '@crf/shared';

export class SaveSubmissionDto {
  @ApiProperty({ description: '受试者 ID' })
  @IsString()
  @MinLength(1, { message: '受试者不能为空' })
  subjectId: string;

  @ApiProperty({ enum: STAGES })
  @IsIn(STAGES, { message: '访视阶段取值不合法' })
  stage: StageKey;

  @ApiProperty({ description: '当前阶段表单数据' })
  @IsObject()
  data: Record<string, unknown>;
}

export class UpdateSubmissionDto {
  @ApiProperty({ description: '当前阶段表单数据' })
  @IsObject()
  data: Record<string, unknown>;
}

export class ReopenSubmissionDto {
  @ApiProperty({ description: '撤回原因，必填并留痕' })
  @IsString()
  @MinLength(2, { message: '请填写撤回原因（至少 2 个字）' })
  @MaxLength(200, { message: '撤回原因最多 200 个字符' })
  reason: string;
}

export class SubmitSubmissionDto {
  @ApiProperty({ description: '电子签名密码，用于确认本次提交' })
  @IsString()
  @MinLength(6, { message: '请输入登录密码完成电子签名' })
  @MaxLength(64)
  password: string;
}

export class ListSubmissionsQuery {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  subjectId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  templateId?: string;

  @ApiPropertyOptional({ enum: STAGES })
  @IsOptional()
  @IsIn(STAGES, { message: '访视阶段取值不合法' })
  stage?: StageKey;

  @ApiPropertyOptional({ enum: ['draft', 'submitted'] })
  @IsOptional()
  @IsIn(['draft', 'submitted'], { message: '提交状态取值不合法' })
  status?: SubmissionStatus;

  @ApiPropertyOptional({ description: '按受试者编号或姓名模糊搜索' })
  @IsOptional()
  @IsString()
  @MaxLength(50)
  keyword?: string;

  @ApiPropertyOptional({ default: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number;

  @ApiPropertyOptional({ default: 20 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(200)
  pageSize?: number;
}

export class EntryQuery {
  @ApiProperty({ description: '受试者 ID' })
  @IsString()
  @MinLength(1, { message: '受试者不能为空' })
  subjectId: string;

  @ApiProperty({ enum: STAGES })
  @IsIn(STAGES, { message: '访视阶段取值不合法' })
  stage: StageKey;
}

export class ExportSubmissionsQuery {
  @ApiProperty({ description: '表单模板 ID' })
  @IsString()
  @MinLength(1, { message: '请选择表单模板' })
  templateId: string;

  @ApiPropertyOptional({ enum: STAGES })
  @IsOptional()
  @IsIn(STAGES, { message: '访视阶段取值不合法' })
  stage?: StageKey;

  @ApiPropertyOptional({ enum: ['draft', 'submitted'] })
  @IsOptional()
  @IsIn(['draft', 'submitted'], { message: '提交状态取值不合法' })
  status?: SubmissionStatus;
}
