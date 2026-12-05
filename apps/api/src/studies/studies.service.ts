import {
  STUDY_STATUS_LABELS,
  type AuthUser,
  type StudyStatus,
} from '@crf/shared';
import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import {
  AuditService,
  type AuditFieldChange,
} from '../audit/audit.service';
import { Subject } from '../subjects/subject.schema';
import { CreateStudyDto, UpdateStudyDto } from './dto/study.dto';
import { Study, StudyDocument } from './study.schema';

export interface StudySummary {
  id: string;
  name: string;
  code: string;
  description: string;
  status: StudyStatus;
  startDate: string;
  endDate: string;
  followUpDays: number[];
  inclusionCriteria: string[];
  exclusionCriteria: string[];
  dataLocked: boolean;
  lockReason: string;
  lockedAt: string | null;
  lockedByName: string;
  subjectCount: number;
  createdAt: string | null;
  updatedAt: string | null;
}

export interface StudyDetail extends StudySummary {}

function toIso(value: Date | null | undefined): string | null {
  if (!value) {
    return null;
  }
  return value instanceof Date ? value.toISOString() : new Date(value).toISOString();
}

const DEFAULT_FOLLOW_UP_DAYS = [30, 90, 180];

@Injectable()
export class StudiesService {
  constructor(
    @InjectModel(Study.name)
    private readonly studyModel: Model<Study>,
    @InjectModel(Subject.name)
    private readonly subjectModel: Model<Subject>,
    private readonly auditService: AuditService,
  ) {}

  private normalizeDays(days?: number[]): number[] {
    return DEFAULT_FOLLOW_UP_DAYS.map(
      (fallback, index) => days?.[index] ?? fallback,
    );
  }

  private normalizeCriteria(criteria?: string[]): string[] {
    return (criteria ?? [])
      .map((item) => item.trim())
      .filter((item) => item.length > 0);
  }

  private toSummary(document: StudyDocument, subjectCount: number): StudySummary {
    const timestamps = document as unknown as {
      createdAt?: Date;
      updatedAt?: Date;
    };
    return {
      id: document._id.toString(),
      name: document.name,
      code: document.code,
      description: document.description,
      status: document.status,
      startDate: document.startDate,
      endDate: document.endDate,
      followUpDays: document.followUpDays ?? DEFAULT_FOLLOW_UP_DAYS,
      inclusionCriteria: document.inclusionCriteria ?? [],
      exclusionCriteria: document.exclusionCriteria ?? [],
      dataLocked: Boolean(document.dataLocked),
      lockReason: document.lockReason ?? '',
      lockedAt: toIso(document.lockedAt),
      lockedByName: document.lockedByName ?? '',
      subjectCount,
      createdAt: toIso(timestamps.createdAt),
      updatedAt: toIso(timestamps.updatedAt),
    };
  }

  async findDocument(id: string): Promise<StudyDocument> {
    if (!Types.ObjectId.isValid(id)) {
      throw new NotFoundException('研究项目不存在');
    }
    const study = await this.studyModel.findById(id).exec();
    if (!study) {
      throw new NotFoundException('研究项目不存在');
    }
    return study;
  }

  private async countSubjects(studyIds: string[]): Promise<Map<string, number>> {
    const map = new Map<string, number>();
    if (studyIds.length === 0) {
      return map;
    }
    const rows = await this.subjectModel
      .aggregate<{ _id: string; count: number }>([
        { $match: { studyId: { $in: studyIds } } },
        { $group: { _id: '$studyId', count: { $sum: 1 } } },
      ])
      .exec();
    for (const row of rows) {
      map.set(row._id, row.count);
    }
    return map;
  }

  async list(): Promise<StudySummary[]> {
    const documents = await this.studyModel
      .find()
      .sort({ createdAt: -1 })
      .exec();
    const counts = await this.countSubjects(
      documents.map((document) => document._id.toString()),
    );
    return documents.map((document) =>
      this.toSummary(document, counts.get(document._id.toString()) ?? 0),
    );
  }

  async findOne(id: string): Promise<StudyDetail> {
    const document = await this.findDocument(id);
    const counts = await this.countSubjects([document._id.toString()]);
    return this.toSummary(document, counts.get(document._id.toString()) ?? 0);
  }

  private async assertCodeAvailable(code: string, excludeId?: string): Promise<void> {
    const existing = await this.studyModel.findOne({ code }).exec();
    if (existing && existing._id.toString() !== excludeId) {
      throw new BadRequestException('项目编号已存在');
    }
  }

  async create(dto: CreateStudyDto, user: AuthUser): Promise<StudyDetail> {
    const code = dto.code.trim();
    await this.assertCodeAvailable(code);
    const document = await this.studyModel.create({
      name: dto.name.trim(),
      code,
      description: dto.description?.trim() ?? '',
      status: dto.status ?? 'active',
      startDate: dto.startDate ?? '',
      endDate: dto.endDate ?? '',
      followUpDays: this.normalizeDays(dto.followUpDays),
      inclusionCriteria: this.normalizeCriteria(dto.inclusionCriteria),
      exclusionCriteria: this.normalizeCriteria(dto.exclusionCriteria),
      createdBy: user.id,
      updatedBy: user.id,
    });
    await this.auditService.record(
      {
        action: 'study.create',
        entityType: 'study',
        entityId: document._id.toString(),
        operator: user,
      },
      [
        {
          path: 'code',
          label: '项目编号',
          oldValue: '',
          newValue: document.code,
        },
      ],
    );
    return this.toSummary(document, 0);
  }

  async update(
    id: string,
    dto: UpdateStudyDto,
    user: AuthUser,
  ): Promise<StudyDetail> {
    const document = await this.findDocument(id);
    const before = {
      name: document.name,
      code: document.code,
      description: document.description,
      status: document.status,
      startDate: document.startDate,
      endDate: document.endDate,
      followUpDays: [...(document.followUpDays ?? [])].join(' / '),
      inclusionCriteria: (document.inclusionCriteria ?? []).join('；'),
      exclusionCriteria: (document.exclusionCriteria ?? []).join('；'),
    };
    if (dto.code !== undefined) {
      const code = dto.code.trim();
      await this.assertCodeAvailable(code, id);
      document.code = code;
    }
    if (dto.name !== undefined) {
      document.name = dto.name.trim();
    }
    if (dto.description !== undefined) {
      document.description = dto.description.trim();
    }
    if (dto.status !== undefined) {
      document.status = dto.status;
    }
    if (dto.startDate !== undefined) {
      document.startDate = dto.startDate;
    }
    if (dto.endDate !== undefined) {
      document.endDate = dto.endDate;
    }
    if (dto.followUpDays !== undefined) {
      document.followUpDays = this.normalizeDays(dto.followUpDays);
    }
    if (dto.inclusionCriteria !== undefined) {
      document.inclusionCriteria = this.normalizeCriteria(dto.inclusionCriteria);
    }
    if (dto.exclusionCriteria !== undefined) {
      document.exclusionCriteria = this.normalizeCriteria(dto.exclusionCriteria);
    }
    document.updatedBy = user.id;
    await document.save();

    const labels: Record<string, string> = {
      name: '项目名称',
      code: '项目编号',
      description: '项目说明',
      status: '项目状态',
      startDate: '开始日期',
      endDate: '结束日期',
      followUpDays: '随访计划',
      inclusionCriteria: '入选标准',
      exclusionCriteria: '排除标准',
    };
    const after: Record<string, unknown> = {
      name: document.name,
      code: document.code,
      description: document.description,
      status:
        STUDY_STATUS_LABELS[document.status as StudyStatus] ?? document.status,
      startDate: document.startDate,
      endDate: document.endDate,
      followUpDays: [...(document.followUpDays ?? [])].join(' / '),
      inclusionCriteria: (document.inclusionCriteria ?? []).join('；'),
      exclusionCriteria: (document.exclusionCriteria ?? []).join('；'),
    };
    const beforeFormatted: Record<string, unknown> = {
      ...before,
      status: STUDY_STATUS_LABELS[before.status as StudyStatus] ?? before.status,
    };
    const changes: AuditFieldChange[] = [];
    for (const [key, label] of Object.entries(labels)) {
      if (
        JSON.stringify(beforeFormatted[key] ?? '') ===
        JSON.stringify(after[key] ?? '')
      ) {
        continue;
      }
      changes.push({
        path: key,
        label,
        oldValue: beforeFormatted[key] ?? '',
        newValue: after[key] ?? '',
      });
    }
    if (changes.length > 0) {
      await this.auditService.record(
        {
          action: 'study.update',
          entityType: 'study',
          entityId: document._id.toString(),
          operator: user,
        },
        changes,
      );
    }

    const counts = await this.countSubjects([id]);
    return this.toSummary(document, counts.get(id) ?? 0);
  }

  async setLocked(
    id: string,
    locked: boolean,
    reason: string,
    user: AuthUser,
  ): Promise<StudyDetail> {
    const document = await this.findDocument(id);
    if (Boolean(document.dataLocked) === locked) {
      throw new BadRequestException(
        locked ? '该研究项目已锁定' : '该研究项目未锁定',
      );
    }
    const trimmed = reason.trim();
    if (locked && !trimmed) {
      throw new BadRequestException('请填写锁定原因');
    }
    document.dataLocked = locked;
    document.lockReason = trimmed;
    document.lockedAt = locked ? new Date() : null;
    document.lockedBy = locked ? user.id : '';
    document.lockedByName = locked ? user.name : '';
    document.updatedBy = user.id;
    await document.save();

    await this.auditService.record(
      {
        action: locked ? 'study.lock' : 'study.unlock',
        entityType: 'study',
        entityId: document._id.toString(),
        reason: trimmed,
        operator: user,
      },
      [
        {
          path: 'dataLocked',
          label: '数据锁定',
          oldValue: locked ? '未锁定' : '已锁定',
          newValue: locked ? '已锁定' : '未锁定',
        },
      ],
    );

    const counts = await this.countSubjects([id]);
    return this.toSummary(document, counts.get(id) ?? 0);
  }

  /** 项目数据锁定后禁止任何写操作，由各业务服务在写入前调用。 */
  async assertUnlocked(studyId: string): Promise<void> {
    if (!studyId || !Types.ObjectId.isValid(studyId)) {
      return;
    }
    const study = await this.studyModel
      .findById(studyId)
      .select('dataLocked')
      .lean()
      .exec();
    if (study?.dataLocked) {
      throw new BadRequestException('研究项目数据已锁定，请先解锁后再操作');
    }
  }

  async remove(id: string, user: AuthUser): Promise<void> {
    const document = await this.findDocument(id);
    const count = await this.subjectModel.countDocuments({ studyId: id }).exec();
    if (count > 0) {
      throw new BadRequestException('该研究项目下仍有受试者，无法删除');
    }
    await this.auditService.record(
      {
        action: 'study.delete',
        entityType: 'study',
        entityId: document._id.toString(),
        operator: user,
      },
      [
        {
          path: 'code',
          label: '项目编号',
          oldValue: document.code,
          newValue: '',
        },
      ],
    );
    await document.deleteOne();
  }
}
