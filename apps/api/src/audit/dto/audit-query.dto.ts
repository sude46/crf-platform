import { ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsInt, IsOptional, IsString, Max, Min } from 'class-validator';

export class ListAuditQuery {
  @ApiPropertyOptional({ description: '按受试者筛选' })
  @IsOptional()
  @IsString()
  subjectId?: string;

  @ApiPropertyOptional({ description: '按访视阶段筛选' })
  @IsOptional()
  @IsString()
  stage?: string;

  @ApiPropertyOptional({ description: '按操作类型筛选' })
  @IsOptional()
  @IsString()
  action?: string;

  @ApiPropertyOptional({ description: '按对象类型筛选' })
  @IsOptional()
  @IsString()
  entityType?: string;

  @ApiPropertyOptional({ default: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number;

  @ApiPropertyOptional({ default: 50 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(200)
  pageSize?: number;
}
