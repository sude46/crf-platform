import type {
  AuditAction,
  AuditEntityType,
  PaginatedAuditLogs,
} from '@crf/shared';
import { createHash } from 'crypto';
import {
  Controller,
  Get,
  Header,
  Query,
  Res,
  UseGuards,
} from '@nestjs/common';
import type { Response } from 'express';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { RequirePermissions } from '../auth/permissions.decorator';
import { PermissionsGuard } from '../auth/permissions.guard';
import { AuditService } from './audit.service';
import { ListAuditQuery } from './dto/audit-query.dto';

@ApiTags('audit')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller('audit')
export class AuditController {
  constructor(private readonly auditService: AuditService) {}

  @Get('export')
  @RequirePermissions('audit:read')
  @Header('Content-Type', 'text/csv; charset=utf-8')
  @Header('Content-Disposition', 'attachment; filename="audit-trail.csv"')
  @ApiOperation({ summary: '导出稽查轨迹 CSV' })
  async exportCsv(
    @Query() query: ListAuditQuery,
    @Res({ passthrough: true }) res: Response,
  ): Promise<string> {
    const csv = await this.auditService.exportCsv({
      subjectId: query.subjectId,
      stage: query.stage,
      action: query.action as AuditAction | undefined,
      entityType: query.entityType as AuditEntityType | undefined,
    });
    res.setHeader(
      'X-Audit-Digest',
      createHash('sha256').update(csv).digest('hex'),
    );
    return csv;
  }

  @Get('verify')
  @RequirePermissions('audit:read')
  @ApiOperation({ summary: '校验审计链完整性' })
  verify(@Query('subjectId') subjectId?: string) {
    return this.auditService.verify(subjectId);
  }

  @Get()
  @RequirePermissions('audit:read')
  @ApiOperation({ summary: '操作记录（字段级审计）' })
  list(@Query() query: ListAuditQuery): Promise<PaginatedAuditLogs> {
    return this.auditService.list({
      subjectId: query.subjectId,
      stage: query.stage,
      action: query.action as AuditAction | undefined,
      entityType: query.entityType as AuditEntityType | undefined,
      page: query.page,
      pageSize: query.pageSize,
    });
  }
}
