import type { AuthUser } from '@crf/shared';
import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Post,
  Query,
  Res,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiConsumes, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import { diskStorage } from 'multer';
import { extname } from 'path';
import { randomUUID } from 'crypto';
import { CurrentUser } from '../auth/current-user.decorator';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { RequirePermissions } from '../auth/permissions.decorator';
import { PermissionsGuard } from '../auth/permissions.guard';
import { attachmentFilePath, uploadRoot } from './attachment-storage';
import {
  AttachmentsService,
  type AttachmentItem,
  type UploadedFileLike,
} from './attachments.service';
import {
  ListAttachmentsQuery,
  UploadAttachmentDto,
} from './dto/attachment.dto';

const ALLOWED_MIME_TYPES = new Set([
  'image/png',
  'image/jpeg',
  'image/webp',
  'image/gif',
  'application/pdf',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.ms-excel',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
]);

@ApiTags('attachments')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller('attachments')
export class AttachmentsController {
  constructor(private readonly attachmentsService: AttachmentsService) {}

  @Get()
  @ApiOperation({ summary: '受试者附件列表' })
  list(@Query() query: ListAttachmentsQuery): Promise<AttachmentItem[]> {
    return this.attachmentsService.list(query);
  }

  @Post()
  @RequirePermissions('submission:write')
  @ApiConsumes('multipart/form-data')
  @ApiOperation({ summary: '上传附件' })
  @UseInterceptors(
    FileInterceptor('file', {
      storage: diskStorage({
        destination: (_req, _file, callback) => {
          callback(null, uploadRoot());
        },
        filename: (_req, file, callback) => {
          const extension = extname(file.originalname).slice(0, 12);
          callback(null, `${randomUUID()}${extension}`);
        },
      }),
      limits: { fileSize: 10 * 1024 * 1024 },
      fileFilter: (_req, file, callback) => {
        if (!ALLOWED_MIME_TYPES.has(file.mimetype)) {
          callback(
            new BadRequestException(
              '仅支持图片、PDF、Word 或 Excel 文件',
            ) as unknown as Error,
            false,
          );
          return;
        }
        callback(null, true);
      },
    }),
  )
  upload(
    @UploadedFile() file: UploadedFileLike | undefined,
    @Body() dto: UploadAttachmentDto,
    @CurrentUser() user: AuthUser,
  ): Promise<AttachmentItem> {
    return this.attachmentsService.create(file, dto, user);
  }

  @Get(':id/download')
  @ApiOperation({ summary: '下载或预览附件' })
  async download(
    @Param('id') id: string,
    @Res() response: Response,
  ): Promise<void> {
    const document = await this.attachmentsService.findDocument(id);
    response.download(
      attachmentFilePath(document.filename),
      document.originalName,
    );
  }

  @Delete(':id')
  @RequirePermissions('submission:write')
  @ApiOperation({ summary: '删除附件' })
  async remove(@Param('id') id: string): Promise<{ ok: boolean }> {
    await this.attachmentsService.remove(id);
    return { ok: true };
  }
}
