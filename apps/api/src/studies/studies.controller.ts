import type { AuthUser } from '@crf/shared';
import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../auth/current-user.decorator';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { RequirePermissions } from '../auth/permissions.decorator';
import { PermissionsGuard } from '../auth/permissions.guard';
import {
  CreateStudyDto,
  LockStudyDto,
  UnlockStudyDto,
  UpdateStudyDto,
} from './dto/study.dto';
import {
  StudiesService,
  type StudyDetail,
  type StudySummary,
} from './studies.service';

@ApiTags('studies')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller('studies')
export class StudiesController {
  constructor(private readonly studiesService: StudiesService) {}

  @Get()
  @ApiOperation({ summary: '研究项目列表' })
  list(): Promise<StudySummary[]> {
    return this.studiesService.list();
  }

  @Post()
  @RequirePermissions('study:write')
  @ApiOperation({ summary: '新建研究项目' })
  create(
    @Body() dto: CreateStudyDto,
    @CurrentUser() user: AuthUser,
  ): Promise<StudyDetail> {
    return this.studiesService.create(dto, user);
  }

  @Get(':id')
  @ApiOperation({ summary: '研究项目详情' })
  findOne(@Param('id') id: string): Promise<StudyDetail> {
    return this.studiesService.findOne(id);
  }

  @Patch(':id')
  @RequirePermissions('study:write')
  @ApiOperation({ summary: '更新研究项目' })
  update(
    @Param('id') id: string,
    @Body() dto: UpdateStudyDto,
    @CurrentUser() user: AuthUser,
  ): Promise<StudyDetail> {
    return this.studiesService.update(id, dto, user);
  }

  @Post(':id/lock')
  @RequirePermissions('study:write')
  @ApiOperation({ summary: '锁定项目数据' })
  lock(
    @Param('id') id: string,
    @Body() dto: LockStudyDto,
    @CurrentUser() user: AuthUser,
  ): Promise<StudyDetail> {
    return this.studiesService.setLocked(id, true, dto.reason, user);
  }

  @Post(':id/unlock')
  @RequirePermissions('study:write')
  @ApiOperation({ summary: '解锁项目数据' })
  unlock(
    @Param('id') id: string,
    @Body() dto: UnlockStudyDto,
    @CurrentUser() user: AuthUser,
  ): Promise<StudyDetail> {
    return this.studiesService.setLocked(id, false, dto.reason ?? '', user);
  }

  @Delete(':id')
  @RequirePermissions('study:delete')
  @ApiOperation({ summary: '删除研究项目' })
  async remove(
    @Param('id') id: string,
    @CurrentUser() user: AuthUser,
  ): Promise<{ ok: boolean }> {
    await this.studiesService.remove(id, user);
    return { ok: true };
  }
}
