import {
  AUDIT_ACTION_LABELS,
  STAGE_LABELS,
  USER_ROLE_LABELS,
  type AuditAction,
  type AuditEntityType,
  type AuditLogItem,
  type AuditLogListParams,
  type AuthUser,
  type PaginatedAuditLogs,
  type StageKey,
  type UserRole,
} from '@crf/shared';
import { Injectable, Logger } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { AuditLog, AuditLogDocument } from './audit-log.schema';

export interface AuditFieldChange {
  path: string;
  label: string;
  oldValue: unknown;
  newValue: unknown;
}

export interface AuditContext {
  action: AuditAction;
  entityType: AuditEntityType;
  entityId: string;
  subjectId?: string;
  subjectNo?: string;
  stage?: string;
  reason?: string;
  operator: AuthUser;
}

const MAX_VALUE_LENGTH = 2000;

function formatValue(value: unknown): string {
  if (value === null || value === undefined) {
    return '';
  }
  if (typeof value === 'string') {
    return value.slice(0, MAX_VALUE_LENGTH);
  }
  if (typeof value === 'number' || typeof value === 'boolean') {
    return String(value);
  }
  try {
    const text = JSON.stringify(value);
    return text.length > MAX_VALUE_LENGTH
      ? `${text.slice(0, MAX_VALUE_LENGTH)}…`
      : text;
  } catch {
    return String(value).slice(0, MAX_VALUE_LENGTH);
  }
}

function toIso(value: Date | null | undefined): string | null {
  if (!value) {
    return null;
  }
  return value instanceof Date ? value.toISOString() : new Date(value).toISOString();
}

function csvCell(value: unknown): string {
  const text = value === null || value === undefined ? '' : String(value);
  if (/[",\n\r]/.test(text)) {
    return `"${text.replace(/"/g, '""')}"`;
  }
  return text;
}

@Injectable()
export class AuditService {
  private readonly logger = new Logger(AuditService.name);

  constructor(
    @InjectModel(AuditLog.name)
    private readonly auditModel: Model<AuditLog>,
  ) {}

  private async writeOne(
    context: AuditContext,
    change: AuditFieldChange | null,
  ): Promise<void> {
    await this.auditModel.create({
      action: context.action,
      entityType: context.entityType,
      entityId: context.entityId,
      subjectId: context.subjectId ?? '',
      subjectNo: context.subjectNo ?? '',
      stage: context.stage ?? '',
      fieldPath: change?.path ?? '',
      fieldLabel: change?.label ?? '',
      oldValue: formatValue(change?.oldValue),
      newValue: formatValue(change?.newValue),
      reason: context.reason ?? '',
      operatorId: context.operator.id,
      operatorName: context.operator.name,
      operatorRole: context.operator.role,
    });
  }

  /**
   * 记录一次操作。字段级变更按字段逐条落库；无字段变更时记录一条操作摘要。
   */
  async record(
    context: AuditContext,
    changes: AuditFieldChange[] = [],
  ): Promise<void> {
    try {
      if (changes.length === 0) {
        await this.writeOne(context, null);
        return;
      }
      for (const change of changes) {
        await this.writeOne(context, change);
      }
    } catch (error) {
      // 审计落库失败不应阻断业务写入，但必须留下服务端日志便于追查。
      this.logger.error(
        `审计日志写入失败：${AUDIT_ACTION_LABELS[context.action]} ${context.entityId}`,
        error instanceof Error ? error.stack : String(error),
      );
    }
  }

  private toItem(document: AuditLogDocument): AuditLogItem {
    const timestamps = document as unknown as { createdAt?: Date };
    return {
      id: document._id.toString(),
      action: document.action,
      entityType: document.entityType,
      entityId: document.entityId,
      subjectId: document.subjectId,
      subjectNo: document.subjectNo,
      stage: document.stage,
      fieldPath: document.fieldPath,
      fieldLabel: document.fieldLabel,
      oldValue: document.oldValue,
      newValue: document.newValue,
      reason: document.reason,
      operatorId: document.operatorId,
      operatorName: document.operatorName,
      operatorRole: document.operatorRole,
      createdAt: toIso(timestamps.createdAt),
    };
  }

  private buildFilter(query: AuditLogListParams): Record<string, unknown> {
    const filter: Record<string, unknown> = {};
    if (query.subjectId) {
      filter.subjectId = query.subjectId;
    }
    if (query.stage) {
      filter.stage = query.stage;
    }
    if (query.action) {
      filter.action = query.action;
    }
    if (query.entityType) {
      filter.entityType = query.entityType;
    }
    return filter;
  }

  async list(query: AuditLogListParams): Promise<PaginatedAuditLogs> {
    const page = query.page ?? 1;
    const pageSize = query.pageSize ?? 50;
    const filter = this.buildFilter(query);

    const [documents, total] = await Promise.all([
      this.auditModel
        .find(filter)
        .sort({ createdAt: -1 })
        .skip((page - 1) * pageSize)
        .limit(pageSize)
        .exec(),
      this.auditModel.countDocuments(filter).exec(),
    ]);

    return {
      items: documents.map((document) => this.toItem(document)),
      total,
      page,
      pageSize,
    };
  }

  /** 导出稽查轨迹 CSV，供监查或归档使用。 */
  async exportCsv(query: AuditLogListParams): Promise<string> {
    const documents = await this.auditModel
      .find(this.buildFilter(query))
      .sort({ createdAt: 1 })
      .limit(5000)
      .exec();

    const header = [
      '时间',
      '操作',
      '对象类型',
      '受试者编号',
      '访视阶段',
      '字段',
      '旧值',
      '新值',
      '原因',
      '操作人',
      '角色',
    ];

    const rows = documents.map((document) => {
      const item = this.toItem(document);
      return [
        item.createdAt ? new Date(item.createdAt).toLocaleString('zh-CN') : '',
        AUDIT_ACTION_LABELS[item.action] ?? item.action,
        item.entityType,
        item.subjectNo,
        item.stage ? STAGE_LABELS[item.stage as StageKey] ?? item.stage : '',
        item.fieldLabel,
        item.oldValue,
        item.newValue,
        item.reason,
        item.operatorName,
        USER_ROLE_LABELS[item.operatorRole as UserRole] ?? item.operatorRole,
      ]
        .map((cell) => csvCell(cell))
        .join(',');
    });

    return `\ufeff${[header.map(csvCell).join(','), ...rows].join('\r\n')}`;
  }
}
