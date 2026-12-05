import {
  AE_OUTCOME_LABELS,
  AE_RELATION_LABELS,
  AE_REPORT_STATUS_LABELS,
  AE_SEVERITY_LABELS,
  type AdverseEventItem,
  type AeOutcome,
  type AeRelation,
  type AeReportStatus,
  type AeSeverity,
  type AuthUser,
} from '@crf/shared';
import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import {
  AuditService,
  type AuditFieldChange,
} from '../audit/audit.service';
import { Subject } from '../subjects/subject.schema';
import { StudiesService } from '../studies/studies.service';
import {
  CreateAdverseEventDto,
  UpdateAdverseEventDto,
} from './dto/adverse-event.dto';
import {
  AdverseEvent,
  AdverseEventDocument,
} from './adverse-event.schema';

function toIso(value: Date | null | undefined): string | null {
  if (!value) {
    return null;
  }
  return value instanceof Date ? value.toISOString() : new Date(value).toISOString();
}

@Injectable()
export class AdverseEventsService {
  constructor(
    @InjectModel(AdverseEvent.name)
    private readonly aeModel: Model<AdverseEvent>,
    @InjectModel(Subject.name)
    private readonly subjectModel: Model<Subject>,
    private readonly studiesService: StudiesService,
    private readonly auditService: AuditService,
  ) {}

  private toItem(document: AdverseEventDocument): AdverseEventItem {
    const timestamps = document as unknown as {
      createdAt?: Date;
      updatedAt?: Date;
    };
    return {
      id: document._id.toString(),
      subjectId: document.subjectId,
      subjectNo: document.subjectNo,
      subjectName: document.subjectName,
      studyId: document.studyId,
      term: document.term,
      startDate: document.startDate,
      endDate: document.endDate,
      severity: document.severity,
      serious: document.serious,
      relation: document.relation,
      treatment: document.treatment,
      outcome: document.outcome,
      reportStatus: document.reportStatus,
      reportNote: document.reportNote,
      createdByName: document.createdByName,
      createdAt: toIso(timestamps.createdAt),
      updatedAt: toIso(timestamps.updatedAt),
    };
  }

  async findDocument(id: string): Promise<AdverseEventDocument> {
    const document = await this.aeModel.findById(id).exec();
    if (!document) {
      throw new NotFoundException('不良事件记录不存在');
    }
    return document;
  }

  async list(subjectId: string): Promise<AdverseEventItem[]> {
    const [documents, subject] = await Promise.all([
      this.aeModel.find({ subjectId }).sort({ createdAt: -1 }).exec(),
      this.subjectModel.findById(subjectId).select('name').lean().exec(),
    ]);
    const currentName =
      subject && typeof subject.name === 'string' ? subject.name : '';
    return documents.map((document) => {
      const item = this.toItem(document);
      if (currentName) {
        item.subjectName = currentName;
      }
      return item;
    });
  }

  async create(
    dto: CreateAdverseEventDto,
    user: AuthUser,
  ): Promise<AdverseEventItem> {
    const subject = await this.subjectModel.findById(dto.subjectId).exec();
    if (!subject) {
      throw new NotFoundException('受试者不存在');
    }
    await this.studiesService.assertUnlocked(subject.studyId ?? '');
    const created = await this.aeModel.create({
      subjectId: dto.subjectId,
      subjectNo: subject.subjectNo,
      subjectName: subject.name,
      studyId: subject.studyId ?? '',
      term: dto.term.trim(),
      startDate: dto.startDate ?? '',
      endDate: dto.endDate ?? '',
      severity: dto.severity,
      serious: dto.serious,
      relation: dto.relation,
      treatment: dto.treatment?.trim() ?? '',
      outcome: dto.outcome,
      reportStatus: dto.reportStatus ?? 'not_reported',
      reportNote: dto.reportNote?.trim() ?? '',
      createdBy: user.id,
      createdByName: user.name,
      updatedBy: user.id,
    });
    await this.auditService.record(
      {
        action: 'ae.create',
        entityType: 'adverse_event',
        entityId: created._id.toString(),
        subjectId: created.subjectId,
        subjectNo: created.subjectNo,
        operator: user,
      },
      [
        {
          path: 'term',
          label: '事件名称',
          oldValue: '',
          newValue: created.term,
        },
        {
          path: 'serious',
          label: '严重程度',
          oldValue: '',
          newValue: created.serious ? 'SAE 严重不良事件' : '一般不良事件',
        },
      ],
    );
    return this.toItem(created);
  }

  async update(
    id: string,
    dto: UpdateAdverseEventDto,
    user: AuthUser,
  ): Promise<AdverseEventItem> {
    const document = await this.findDocument(id);
    await this.studiesService.assertUnlocked(document.studyId);
    const before = {
      term: document.term,
      startDate: document.startDate,
      endDate: document.endDate,
      severity: document.severity,
      serious: document.serious,
      relation: document.relation,
      treatment: document.treatment,
      outcome: document.outcome,
      reportStatus: document.reportStatus,
      reportNote: document.reportNote,
    };

    if (dto.term !== undefined) {
      document.term = dto.term.trim();
    }
    if (dto.startDate !== undefined) {
      document.startDate = dto.startDate;
    }
    if (dto.endDate !== undefined) {
      document.endDate = dto.endDate;
    }
    if (dto.severity !== undefined) {
      document.severity = dto.severity;
    }
    if (dto.serious !== undefined) {
      document.serious = dto.serious;
    }
    if (dto.relation !== undefined) {
      document.relation = dto.relation;
    }
    if (dto.treatment !== undefined) {
      document.treatment = dto.treatment.trim();
    }
    if (dto.outcome !== undefined) {
      document.outcome = dto.outcome;
    }
    if (dto.reportStatus !== undefined) {
      document.reportStatus = dto.reportStatus;
    }
    if (dto.reportNote !== undefined) {
      document.reportNote = dto.reportNote.trim();
    }
    document.updatedBy = user.id;
    await document.save();

    const format = (key: keyof typeof before, value: unknown): unknown => {
      if (key === 'severity') {
        return AE_SEVERITY_LABELS[value as AeSeverity] ?? value;
      }
      if (key === 'relation') {
        return AE_RELATION_LABELS[value as AeRelation] ?? value;
      }
      if (key === 'outcome') {
        return AE_OUTCOME_LABELS[value as AeOutcome] ?? value;
      }
      if (key === 'reportStatus') {
        return AE_REPORT_STATUS_LABELS[value as AeReportStatus] ?? value;
      }
      if (key === 'serious') {
        return value ? '是' : '否';
      }
      return value ?? '';
    };

    const labels: Record<keyof typeof before, string> = {
      term: '事件名称',
      startDate: '开始日期',
      endDate: '结束日期',
      severity: '严重程度',
      serious: '是否 SAE',
      relation: '与试验相关性',
      treatment: '处理措施',
      outcome: '转归',
      reportStatus: '上报状态',
      reportNote: '上报说明',
    };

    const changes: AuditFieldChange[] = [];
    for (const key of Object.keys(labels) as Array<keyof typeof before>) {
      const oldValue = format(key, before[key]);
      const newValue = format(key, document[key]);
      if (JSON.stringify(oldValue ?? '') === JSON.stringify(newValue ?? '')) {
        continue;
      }
      changes.push({ path: key, label: labels[key], oldValue, newValue });
    }
    if (changes.length > 0) {
      await this.auditService.record(
        {
          action: 'ae.update',
          entityType: 'adverse_event',
          entityId: document._id.toString(),
          subjectId: document.subjectId,
          subjectNo: document.subjectNo,
          operator: user,
        },
        changes,
      );
    }
    return this.toItem(document);
  }

  async remove(id: string, user: AuthUser): Promise<void> {
    const document = await this.findDocument(id);
    await this.studiesService.assertUnlocked(document.studyId);
    await this.auditService.record(
      {
        action: 'ae.delete',
        entityType: 'adverse_event',
        entityId: document._id.toString(),
        subjectId: document.subjectId,
        subjectNo: document.subjectNo,
        operator: user,
      },
      [
        {
          path: 'term',
          label: '事件名称',
          oldValue: document.term,
          newValue: '',
        },
      ],
    );
    await document.deleteOne();
  }

  async removeBySubject(subjectId: string): Promise<void> {
    await this.aeModel.deleteMany({ subjectId }).exec();
  }
}
