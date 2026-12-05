import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsIn,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  MinLength,
} from 'class-validator';
import { DEVIATION_TYPES, type DeviationType } from '@crf/shared';

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

export class CreateDeviationDto {
  @ApiProperty({ description: '受试者 ID' })
  @IsString()
  @MinLength(1, { message: '请选择受试者' })
  subjectId: string;

  @ApiProperty({ enum: DEVIATION_TYPES })
  @IsIn(DEVIATION_TYPES, { message: '偏离类型取值不合法' })
  type: DeviationType;

  @ApiPropertyOptional({ example: '2026-02-10' })
  @IsOptional()
  @IsString()
  @Matches(DATE_PATTERN, { message: '发生日期格式应为 YYYY-MM-DD' })
  occurredAt?: string;

  @ApiProperty({ description: '偏离情况说明' })
  @IsString()
  @MinLength(1, { message: '请填写偏离情况说明' })
  @MaxLength(1000)
  description: string;

  @ApiPropertyOptional({ description: '已采取的处理措施' })
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  action?: string;
}

export class UpdateDeviationDto {
  @ApiPropertyOptional({ enum: DEVIATION_TYPES })
  @IsOptional()
  @IsIn(DEVIATION_TYPES, { message: '偏离类型取值不合法' })
  type?: DeviationType;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @Matches(DATE_PATTERN, { message: '发生日期格式应为 YYYY-MM-DD' })
  occurredAt?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MinLength(1, { message: '请填写偏离情况说明' })
  @MaxLength(1000)
  description?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  action?: string;
}

export class ResolveDeviationDto {
  @ApiProperty({ description: '处理说明' })
  @IsString()
  @MinLength(1, { message: '请填写处理说明' })
  @MaxLength(1000)
  handleNote: string;
}

export class ListDeviationsQuery {
  @ApiProperty({ description: '受试者 ID' })
  @IsString()
  @MinLength(1, { message: '请指定受试者' })
  subjectId: string;
}
