import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  ArrayMaxSize,
  IsArray,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';
import { STUDY_STATUSES, type StudyStatus } from '@crf/shared';

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

export class CreateStudyDto {
  @ApiProperty({ example: 'ERCP 前瞻性队列研究' })
  @IsString()
  @MinLength(1, { message: '研究项目名称不能为空' })
  @MaxLength(100)
  name: string;

  @ApiProperty({ example: 'ERCP-2026' })
  @IsString()
  @MinLength(1, { message: '项目编号不能为空' })
  @MaxLength(40)
  code: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(500)
  description?: string;

  @ApiPropertyOptional({ enum: STUDY_STATUSES, default: 'active' })
  @IsOptional()
  @IsIn(STUDY_STATUSES, { message: '项目状态取值不合法' })
  status?: StudyStatus;

  @ApiPropertyOptional({ example: '2026-01-01' })
  @IsOptional()
  @IsString()
  @Matches(DATE_PATTERN, { message: '开始日期格式应为 YYYY-MM-DD' })
  startDate?: string;

  @ApiPropertyOptional({ example: '2026-12-31' })
  @IsOptional()
  @IsString()
  @Matches(DATE_PATTERN, { message: '结束日期格式应为 YYYY-MM-DD' })
  endDate?: string;

  @ApiPropertyOptional({
    description: '随访计划天数偏移，依次对应随访1-3',
    default: [30, 90, 180],
  })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(3)
  @IsInt({ each: true, message: '随访天数必须为整数' })
  @Min(0, { each: true })
  @Max(3650, { each: true })
  followUpDays?: number[];

  @ApiPropertyOptional({ description: '入选标准，每项一条', type: [String] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(30)
  @IsString({ each: true })
  @MaxLength(200, { each: true })
  inclusionCriteria?: string[];

  @ApiPropertyOptional({ description: '排除标准，每项一条', type: [String] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(30)
  @IsString({ each: true })
  @MaxLength(200, { each: true })
  exclusionCriteria?: string[];
}

export class LockStudyDto {
  @ApiProperty({ description: '锁定原因' })
  @IsString()
  @MinLength(1, { message: '请填写锁定原因' })
  @MaxLength(500)
  reason: string;
}

export class UnlockStudyDto {
  @ApiPropertyOptional({ description: '解锁原因' })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  reason?: string;
}

export class UpdateStudyDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MinLength(1, { message: '研究项目名称不能为空' })
  @MaxLength(100)
  name?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MinLength(1, { message: '项目编号不能为空' })
  @MaxLength(40)
  code?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(500)
  description?: string;

  @ApiPropertyOptional({ enum: STUDY_STATUSES })
  @IsOptional()
  @IsIn(STUDY_STATUSES, { message: '项目状态取值不合法' })
  status?: StudyStatus;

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

  @ApiPropertyOptional({
    description: '随访计划天数偏移，依次对应随访1-3',
  })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(3)
  @IsInt({ each: true, message: '随访天数必须为整数' })
  @Min(0, { each: true })
  @Max(3650, { each: true })
  followUpDays?: number[];

  @ApiPropertyOptional({ description: '入选标准，每项一条', type: [String] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(30)
  @IsString({ each: true })
  @MaxLength(200, { each: true })
  inclusionCriteria?: string[];

  @ApiPropertyOptional({ description: '排除标准，每项一条', type: [String] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(30)
  @IsString({ each: true })
  @MaxLength(200, { each: true })
  exclusionCriteria?: string[];
}
