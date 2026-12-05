import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsIn,
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
} from 'class-validator';
import {
  DATA_QUERY_STATUSES,
  STAGES,
  type DataQueryStatus,
  type StageKey,
} from '@crf/shared';

export class CreateDataQueryDto {
  @ApiProperty({ description: '受试者 ID' })
  @IsString()
  @MinLength(1, { message: '受试者不能为空' })
  subjectId: string;

  @ApiProperty({ enum: STAGES })
  @IsIn(STAGES, { message: '访视阶段取值不合法' })
  stage: StageKey;

  @ApiPropertyOptional({ description: '关联字段标识' })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  fieldKey?: string;

  @ApiPropertyOptional({ description: '关联字段名称' })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  fieldLabel?: string;

  @ApiProperty({ description: '质疑内容' })
  @IsString()
  @MinLength(1, { message: '请填写质疑内容' })
  @MaxLength(500)
  message: string;
}

export class ResolveDataQueryDto {
  @ApiProperty({ description: '处理说明' })
  @IsString()
  @MinLength(1, { message: '请填写处理说明' })
  @MaxLength(500)
  resolution: string;
}

export class ListDataQueryQuery {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  subjectId?: string;

  @ApiPropertyOptional({ enum: STAGES })
  @IsOptional()
  @IsIn(STAGES, { message: '访视阶段取值不合法' })
  stage?: StageKey;

  @ApiPropertyOptional({ enum: DATA_QUERY_STATUSES })
  @IsOptional()
  @IsIn(DATA_QUERY_STATUSES, { message: '质疑状态取值不合法' })
  status?: DataQueryStatus;
}
