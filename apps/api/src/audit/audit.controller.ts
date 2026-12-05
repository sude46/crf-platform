import type {
  AuditAction,
  AuditEntityType,
  PaginatedAuditLogs,
} from '@crf/shared';
import { Controller, Get, Header, Query, UseGuards } from '@nestjs/common';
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
  exportCsv(@Query() query: ListAuditQuery): Promise<string> {
    return this.auditService.exportCsv({
      subjectId: query.subjectId,
      stage: query.stage,
      action: query.action as AuditAction | undefined,
      entityType: query.entityType as AuditEntityType | undefined,
    });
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
