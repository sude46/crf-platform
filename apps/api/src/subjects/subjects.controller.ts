import type { AuthUser } from '@crf/shared';
import {
  Body,
  BadRequestException,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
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
import { CurrentUser } from '../auth/current-user.decorator';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { RequirePermissions } from '../auth/permissions.decorator';
import { PermissionsGuard } from '../auth/permissions.guard';
import {
  CreateSubjectDto,
  DynamicTableQuery,
  ListSubjectsQuery,
  UpdateSubjectDto,
} from './dto/subject.dto';
import {
  SubjectsService,
  type DynamicTable,
  type PaginatedSubjects,
  type SubjectDetail,
} from './subjects.service';

@ApiTags('subjects')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller('subjects')
export class SubjectsController {
  constructor(private readonly subjectsService: SubjectsService) {}

  @Get()
  @ApiOperation({ summary: '受试者列表' })
  list(@Query() query: ListSubjectsQuery): Promise<PaginatedSubjects> {
    return this.subjectsService.list(query);
  }

  @Get('dynamic-table')
  @ApiOperation({ summary: '按模板阶段生成动态数据列' })
  dynamicTable(@Query() query: DynamicTableQuery): Promise<DynamicTable> {
    return this.subjectsService.dynamicTable(query);
  }

  @Post()
  @RequirePermissions('subject:write')
  @ApiOperation({ summary: '创建受试者' })
  create(
    @Body() dto: CreateSubjectDto,
    @CurrentUser() user: AuthUser,
  ): Promise<SubjectDetail> {
    return this.subjectsService.create(dto, user);
  }

  @Get('import-template')
  @RequirePermissions('subject:write')
  @ApiOperation({ summary: '下载受试者导入模板' })
  async downloadImportTemplate(@Res() response: Response): Promise<void> {
    const buffer = await this.subjectsService.buildImportTemplate();
    response.set({
      'Content-Type':
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'Content-Disposition': `attachment; filename*=UTF-8''${encodeURIComponent(
        '受试者导入模板.xlsx',
      )}`,
    });
    response.send(buffer);
  }

  @Get('export')
  @ApiOperation({ summary: '导出受试者 Excel' })
  async exportExcel(@Res() response: Response): Promise<void> {
    const buffer = await this.subjectsService.exportToExcel();
    response.set({
      'Content-Type':
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'Content-Disposition': `attachment; filename*=UTF-8''${encodeURIComponent(
        '受试者列表.xlsx',
      )}`,
    });
    response.send(buffer);
  }

  @Post('import')
  @RequirePermissions('subject:write')
  @ApiConsumes('multipart/form-data')
  @ApiOperation({ summary: '批量导入受试者 Excel' })
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: 5 * 1024 * 1024 } }))
  importExcel(
    @UploadedFile() file: { buffer: Buffer } | undefined,
    @CurrentUser() user: AuthUser,
  ): Promise<{
    created: number;
    failed: Array<{ row: number; message: string }>;
  }> {
    if (!file) {
      throw new BadRequestException('请选择要导入的 Excel 文件');
    }
    return this.subjectsService.importFromExcel(file.buffer, user);
  }

  @Get(':id')
  @ApiOperation({ summary: '受试者详情与阶段进度' })
  findOne(@Param('id') id: string): Promise<SubjectDetail> {
    return this.subjectsService.findOne(id);
  }

  @Patch(':id')
  @RequirePermissions('subject:write')
  @ApiOperation({ summary: '更新受试者信息' })
  update(
    @Param('id') id: string,
    @Body() dto: UpdateSubjectDto,
    @CurrentUser() user: AuthUser,
  ): Promise<SubjectDetail> {
    return this.subjectsService.update(id, dto, user);
  }

  @Delete(':id')
  @RequirePermissions('subject:delete')
  @ApiOperation({ summary: '删除受试者及其录入数据' })
  async remove(
    @Param('id') id: string,
    @CurrentUser() user: AuthUser,
  ): Promise<{ ok: boolean }> {
    await this.subjectsService.remove(id, user);
    return { ok: true };
  }
}
