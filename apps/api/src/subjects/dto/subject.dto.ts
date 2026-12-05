import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator';
import {
  STAGES,
  SUBJECT_SEXES,
  SUBJECT_STATUSES,
  type StageKey,
  type SubjectSex,
  type SubjectStatus,
} from '@crf/shared';

export class SubjectCriterionResultDto {
  @ApiProperty({ description: '入排标准标识，如 inclusion-0' })
  @IsString()
  @MinLength(1)
  criterionId: string;

  @ApiProperty({ description: '是否满足该条标准' })
  @IsBoolean()
  passed: boolean;
}

export class CreateSubjectDto {
  @ApiProperty({ example: '张三' })
  @IsString()
  @MinLength(1, { message: '受试者姓名不能为空' })
  @MaxLength(50)
  name: string;

  @ApiPropertyOptional({ enum: SUBJECT_SEXES, default: 'male' })
  @IsOptional()
  @IsIn(SUBJECT_SEXES, { message: '性别取值不合法' })
  sex?: SubjectSex;

  @ApiPropertyOptional({ example: '1980-05-12' })
  @IsOptional()
  @IsString()
  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: '出生日期格式应为 YYYY-MM-DD' })
  birthDate?: string;

  @ApiPropertyOptional({ example: '13800000000' })
  @IsOptional()
  @IsString()
  @MaxLength(30)
  phone?: string;

  @ApiPropertyOptional({ enum: SUBJECT_STATUSES, default: 'screening' })
  @IsOptional()
  @IsIn(SUBJECT_STATUSES, { message: '受试者状态取值不合法' })
  status?: SubjectStatus;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(500)
  note?: string;

  @ApiPropertyOptional({ description: '关联研究项目 ID' })
  @IsOptional()
  @IsString()
  studyId?: string;

  @ApiPropertyOptional({ example: '2026-01-05' })
  @IsOptional()
  @IsString()
  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: '筛选日期格式应为 YYYY-MM-DD' })
  screeningDate?: string;

  @ApiPropertyOptional({ example: '2026-01-12' })
  @IsOptional()
  @IsString()
  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: '入组日期格式应为 YYYY-MM-DD' })
  enrollmentDate?: string;

  @ApiPropertyOptional({ description: '入排标准判定结果' })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(60)
  @ValidateNested({ each: true })
  @Type(() => SubjectCriterionResultDto)
  criteriaResults?: SubjectCriterionResultDto[];

  @ApiPropertyOptional({ description: '筛选失败原因，筛选失败时必填' })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  screenFailureReason?: string;

  @ApiProperty({ description: '使用的表单模板 ID' })
  @IsString()
  @MinLength(1, { message: '请选择表单模板' })
  templateId: string;
}

export class UpdateSubjectDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MinLength(1, { message: '受试者姓名不能为空' })
  @MaxLength(50)
  name?: string;

  @ApiPropertyOptional({ enum: SUBJECT_SEXES })
  @IsOptional()
  @IsIn(SUBJECT_SEXES, { message: '性别取值不合法' })
  sex?: SubjectSex;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: '出生日期格式应为 YYYY-MM-DD' })
  birthDate?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(30)
  phone?: string;

  @ApiPropertyOptional({ enum: SUBJECT_STATUSES })
  @IsOptional()
  @IsIn(SUBJECT_STATUSES, { message: '受试者状态取值不合法' })
  status?: SubjectStatus;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(500)
  note?: string;

  @ApiPropertyOptional({ description: '关联研究项目 ID，传空字符串表示解除关联' })
  @IsOptional()
  @IsString()
  studyId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: '筛选日期格式应为 YYYY-MM-DD' })
  screeningDate?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: '入组日期格式应为 YYYY-MM-DD' })
  enrollmentDate?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: '退出日期格式应为 YYYY-MM-DD' })
  withdrawalDate?: string;

  @ApiPropertyOptional({ description: '入排标准判定结果' })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(60)
  @ValidateNested({ each: true })
  @Type(() => SubjectCriterionResultDto)
  criteriaResults?: SubjectCriterionResultDto[];

  @ApiPropertyOptional({ description: '筛选失败原因，筛选失败时必填' })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  screenFailureReason?: string;
}

export class ListSubjectsQuery {
  @ApiPropertyOptional({ description: '按编号或姓名模糊搜索' })
  @IsOptional()
  @IsString()
  @MaxLength(50)
  keyword?: string;

  @ApiPropertyOptional({ enum: SUBJECT_STATUSES })
  @IsOptional()
  @IsIn(SUBJECT_STATUSES, { message: '受试者状态取值不合法' })
  status?: SubjectStatus;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  templateId?: string;

  @ApiPropertyOptional({ description: '按研究项目筛选' })
  @IsOptional()
  @IsString()
  studyId?: string;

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

export class DynamicTableQuery {
  @ApiProperty({ description: '表单模板 ID' })
  @IsString()
  templateId: string;

  @ApiProperty({ enum: STAGES, description: '访视阶段' })
  @IsIn(STAGES, { message: '访视阶段取值不合法' })
  stage: StageKey;

  @ApiPropertyOptional({ description: '按研究项目筛选' })
  @IsOptional()
  @IsString()
  studyId?: string;
}
