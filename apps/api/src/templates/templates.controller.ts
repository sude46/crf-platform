import type { AuthUser } from '@crf/shared';
import {
  Body,
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { CurrentUser } from '../auth/current-user.decorator';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { RequirePermissions } from '../auth/permissions.decorator';
import { PermissionsGuard } from '../auth/permissions.guard';
import {
  CreateTemplateDto,
  PublishTemplateDto,
  UpdateTemplateDto,
} from './dto/template.dto';
import {
  TemplatesService,
  type TemplateDetail,
  type TemplateSummary,
  type TemplateVersionDetail,
  type TemplateVersionSummary,
} from './templates.service';

@ApiTags('templates')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller('templates')
export class TemplatesController {
  constructor(private readonly templatesService: TemplatesService) {}

  @Get()
  @ApiOperation({ summary: '模板列表' })
  list(): Promise<TemplateSummary[]> {
    return this.templatesService.list();
  }

  @Post()
  @RequirePermissions('template:write')
  @ApiOperation({ summary: '新建模板草稿' })
  create(
    @Body() dto: CreateTemplateDto,
    @CurrentUser() user: AuthUser,
  ): Promise<TemplateDetail> {
    return this.templatesService.create(dto, user);
  }

  @Get(':id')
  @ApiOperation({ summary: '模板详情（含草稿字段）' })
  findOne(@Param('id') id: string): Promise<TemplateDetail> {
    return this.templatesService.findOne(id);
  }

  @Patch(':id')
  @RequirePermissions('template:write')
  @ApiOperation({ summary: '保存模板草稿' })
  update(
    @Param('id') id: string,
    @Body() dto: UpdateTemplateDto,
    @CurrentUser() user: AuthUser,
  ): Promise<TemplateDetail> {
    return this.templatesService.update(id, dto, user);
  }

  @Post(':id/publish')
  @RequirePermissions('template:publish')
  @ApiOperation({ summary: '发布模板版本' })
  publish(
    @Param('id') id: string,
    @Body() dto: PublishTemplateDto,
    @CurrentUser() user: AuthUser,
  ): Promise<TemplateVersionDetail> {
    return this.templatesService.publish(id, user, dto.note ?? '');
  }

  @Get(':id/versions')
  @ApiOperation({ summary: '模板版本列表' })
  listVersions(
    @Param('id') id: string,
  ): Promise<TemplateVersionSummary[]> {
    return this.templatesService.listVersions(id);
  }

  @Get(':id/versions/:version')
  @ApiOperation({ summary: '指定版本字段结构' })
  getVersion(
    @Param('id') id: string,
    @Param('version', ParseIntPipe) version: number,
  ): Promise<TemplateVersionDetail> {
    return this.templatesService.getVersion(id, version);
  }
}
