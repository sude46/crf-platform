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
import { CreateStudyDto, UpdateStudyDto } from './dto/study.dto';
import {
  StudiesService,
  type StudyDetail,
  type StudySummary,
} from './studies.service';

@ApiTags('studies')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('studies')
export class StudiesController {
  constructor(private readonly studiesService: StudiesService) {}

  @Get()
  @ApiOperation({ summary: '研究项目列表' })
  list(): Promise<StudySummary[]> {
    return this.studiesService.list();
  }

  @Post()
  @ApiOperation({ summary: '新建研究项目' })
  create(
    @Body() dto: CreateStudyDto,
    @CurrentUser() user: AuthUser,
  ): Promise<StudyDetail> {
    return this.studiesService.create(dto, user.id);
  }

  @Get(':id')
  @ApiOperation({ summary: '研究项目详情' })
  findOne(@Param('id') id: string): Promise<StudyDetail> {
    return this.studiesService.findOne(id);
  }

  @Patch(':id')
  @ApiOperation({ summary: '更新研究项目' })
  update(
    @Param('id') id: string,
    @Body() dto: UpdateStudyDto,
    @CurrentUser() user: AuthUser,
  ): Promise<StudyDetail> {
    return this.studiesService.update(id, dto, user.id);
  }

  @Delete(':id')
  @ApiOperation({ summary: '删除研究项目' })
  async remove(@Param('id') id: string): Promise<{ ok: boolean }> {
    await this.studiesService.remove(id);
    return { ok: true };
  }
}
