import type { AuthUser } from '@crf/shared';
import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../auth/current-user.decorator';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { RequirePermissions } from '../auth/permissions.decorator';
import { PermissionsGuard } from '../auth/permissions.guard';
import {
  CreateSubjectDto,
  ListSubjectsQuery,
  UpdateSubjectDto,
} from './dto/subject.dto';
import {
  SubjectsService,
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

  @Post()
  @RequirePermissions('subject:write')
  @ApiOperation({ summary: '创建受试者' })
  create(
    @Body() dto: CreateSubjectDto,
    @CurrentUser() user: AuthUser,
  ): Promise<SubjectDetail> {
    return this.subjectsService.create(dto, user);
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
