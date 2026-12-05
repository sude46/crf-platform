import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsBoolean,
  IsIn,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  MinLength,
} from 'class-validator';
import {
  AE_OUTCOMES,
  AE_RELATIONS,
  AE_REPORT_STATUSES,
  AE_SEVERITIES,
  type AeOutcome,
  type AeRelation,
  type AeReportStatus,
  type AeSeverity,
} from '@crf/shared';

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

export class CreateAdverseEventDto {
  @ApiProperty({ description: '受试者 ID' })
  @IsString()
  @MinLength(1, { message: '请选择受试者' })
  subjectId: string;

  @ApiProperty({ description: '不良事件名称' })
  @IsString()
  @MinLength(1, { message: '请填写不良事件名称' })
  @MaxLength(200)
  term: string;

  @ApiPropertyOptional({ example: '2026-02-10' })
  @IsOptional()
  @IsString()
  @Matches(DATE_PATTERN, { message: '开始日期格式应为 YYYY-MM-DD' })
  startDate?: string;

  @ApiPropertyOptional({ example: '2026-02-18' })
  @IsOptional()
  @IsString()
  @Matches(DATE_PATTERN, { message: '结束日期格式应为 YYYY-MM-DD' })
  endDate?: string;

  @ApiProperty({ enum: AE_SEVERITIES, default: 'mild' })
  @IsIn(AE_SEVERITIES, { message: '严重程度取值不合法' })
  severity: AeSeverity;

  @ApiProperty({ description: '是否为严重不良事件（SAE）', default: false })
  @IsBoolean()
  serious: boolean;

  @ApiProperty({ enum: AE_RELATIONS, default: 'unrelated' })
  @IsIn(AE_RELATIONS, { message: '与试验相关性取值不合法' })
  relation: AeRelation;

  @ApiPropertyOptional({ description: '处理措施' })
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  treatment?: string;

  @ApiProperty({ enum: AE_OUTCOMES, default: 'ongoing' })
  @IsIn(AE_OUTCOMES, { message: '转归取值不合法' })
  outcome: AeOutcome;

  @ApiPropertyOptional({ enum: AE_REPORT_STATUSES, default: 'not_reported' })
  @IsOptional()
  @IsIn(AE_REPORT_STATUSES, { message: '上报状态取值不合法' })
  reportStatus?: AeReportStatus;

  @ApiPropertyOptional({ description: '上报说明，如报告编号或上报日期' })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  reportNote?: string;
}

export class UpdateAdverseEventDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MinLength(1, { message: '请填写不良事件名称' })
  @MaxLength(200)
  term?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @Matches(DATE_PATTERN, { message: '开始日期格式应为 YYYY-MM-DD' })
  startDate?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @Matches(DATE_PATTERN, { message: '结束日期格式应为 YYYY-MM-DD' })
  endDate?: string;

  @ApiPropertyOptional({ enum: AE_SEVERITIES })
  @IsOptional()
  @IsIn(AE_SEVERITIES, { message: '严重程度取值不合法' })
  severity?: AeSeverity;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  serious?: boolean;

  @ApiPropertyOptional({ enum: AE_RELATIONS })
  @IsOptional()
  @IsIn(AE_RELATIONS, { message: '与试验相关性取值不合法' })
  relation?: AeRelation;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  treatment?: string;

  @ApiPropertyOptional({ enum: AE_OUTCOMES })
  @IsOptional()
  @IsIn(AE_OUTCOMES, { message: '转归取值不合法' })
  outcome?: AeOutcome;

  @ApiPropertyOptional({ enum: AE_REPORT_STATUSES })
  @IsOptional()
  @IsIn(AE_REPORT_STATUSES, { message: '上报状态取值不合法' })
  reportStatus?: AeReportStatus;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(500)
  reportNote?: string;
}

export class ListAdverseEventsQuery {
  @ApiProperty({ description: '受试者 ID' })
  @IsString()
  @MinLength(1, { message: '请指定受试者' })
  subjectId: string;
}
