import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsIn,
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
} from 'class-validator';
import { STAGES } from '@crf/shared';

export class UploadAttachmentDto {
  @ApiProperty({ description: '受试者 ID' })
  @IsString()
  @MinLength(1, { message: '请指定受试者' })
  subjectId: string;

  @ApiPropertyOptional({ enum: STAGES })
  @IsOptional()
  @IsIn(STAGES, { message: '访视阶段取值不合法' })
  stage?: string;

  @ApiPropertyOptional({ description: '关联的文件类型字段 key' })
  @IsOptional()
  @IsString()
  @MaxLength(120)
  fieldKey?: string;

  @ApiPropertyOptional({ description: '关联字段名称' })
  @IsOptional()
  @IsString()
  @MaxLength(200)
  fieldLabel?: string;
}

export class ListAttachmentsQuery {
  @ApiProperty({ description: '受试者 ID' })
  @IsString()
  @MinLength(1, { message: '请指定受试者' })
  subjectId: string;

  @ApiPropertyOptional({ enum: STAGES })
  @IsOptional()
  @IsIn(STAGES, { message: '访视阶段取值不合法' })
  stage?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(120)
  fieldKey?: string;
}
