import type { AuthUser } from '@crf/shared';
import {
  Body,
  Controller,
  Get,
  Header,
  Param,
  Patch,
  Post,
  Put,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../auth/current-user.decorator';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import {
  EntryQuery,
  ExportSubmissionsQuery,
  ListSubmissionsQuery,
  SaveSubmissionDto,
  UpdateSubmissionDto,
} from './dto/submission.dto';
import {
  SubmissionsService,
  type EntryResult,
  type PaginatedSubmissions,
  type SubmissionDetail,
} from './submissions.service';

@ApiTags('submissions')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('submissions')
export class SubmissionsController {
  constructor(private readonly submissionsService: SubmissionsService) {}

  @Get()
  @ApiOperation({ summary: '录入记录列表' })
  list(@Query() query: ListSubmissionsQuery): Promise<PaginatedSubmissions> {
    return this.submissionsService.list(query);
  }

  @Get('entry')
  @ApiOperation({ summary: '获取指定受试者与阶段的录入上下文' })
  entry(@Query() query: EntryQuery): Promise<EntryResult> {
    return this.submissionsService.entry(query);
  }

  @Get('export')
  @Header('Content-Type', 'text/csv; charset=utf-8')
  @Header('Content-Disposition', 'attachment; filename="submissions.csv"')
  @ApiOperation({ summary: '导出录入数据为 CSV' })
  export(@Query() query: ExportSubmissionsQuery): Promise<string> {
    return this.submissionsService.exportCsv(query);
  }

  @Put()
  @ApiOperation({ summary: '保存阶段录入草稿' })
  save(
    @Body() dto: SaveSubmissionDto,
    @CurrentUser() user: AuthUser,
  ): Promise<SubmissionDetail> {
    return this.submissionsService.save(dto, user.id);
  }

  @Get(':id')
  @ApiOperation({ summary: '录入记录详情' })
  findOne(@Param('id') id: string): Promise<SubmissionDetail> {
    return this.submissionsService.findOne(id);
  }

  @Patch(':id')
  @ApiOperation({ summary: '更新录入草稿' })
  update(
    @Param('id') id: string,
    @Body() dto: UpdateSubmissionDto,
    @CurrentUser() user: AuthUser,
  ): Promise<SubmissionDetail> {
    return this.submissionsService.update(id, dto, user.id);
  }

  @Post(':id/submit')
  @ApiOperation({ summary: '提交阶段数据' })
  submit(
    @Param('id') id: string,
    @CurrentUser() user: AuthUser,
  ): Promise<SubmissionDetail> {
    return this.submissionsService.submit(id, user.id);
  }

  @Post(':id/reopen')
  @ApiOperation({ summary: '撤回已提交数据' })
  reopen(
    @Param('id') id: string,
    @CurrentUser() user: AuthUser,
  ): Promise<SubmissionDetail> {
    return this.submissionsService.reopen(id, user.id);
  }
}
