import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { AuditService } from '../audit/audit.service';
import { StudiesService } from '../studies/studies.service';
import { Submission } from '../submissions/submission.schema';
import { Subject } from '../subjects/subject.schema';
import {
  CreateDataQueryDto,
  ListDataQueryQuery,
  ResolveDataQueryDto,
} from './dto/data-query.dto';
import { DataQuery, DataQueryDocument } from './data-query.schema';
import type { AuthUser, DataQueryStatus, StageKey } from '@crf/shared';

export interface DataQueryItem {
  id: string;
  subjectId: string;
  subjectNo: string;
  subjectName: string;
  submissionId: string;
  stage: StageKey;
  fieldKey: string;
  fieldLabel: string;
  message: string;
  status: DataQueryStatus;
  resolution: string;
  createdBy: string;
  createdByName: string;
  createdAt: string | null;
  resolvedBy: string;
  resolvedByName: string;
  resolvedAt: string | null;
}

function toIso(value: Date | null | undefined): string | null {
  if (!value) {
    return null;
  }
  return value instanceof Date ? value.toISOString() : new Date(value).toISOString();
}

@Injectable()
export class DataQueriesService {
  constructor(
    @InjectModel(DataQuery.name)
    private readonly queryModel: Model<DataQuery>,
    @InjectModel(Subject.name)
    private readonly subjectModel: Model<Subject>,
    @InjectModel(Submission.name)
    private readonly submissionModel: Model<Submission>,
    private readonly studiesService: StudiesService,
    private readonly auditService: AuditService,
  ) {}

  private async findSubject(
    subjectId: string,
  ): Promise<{ subjectNo: string; name: string; studyId: string } | null> {
    const subject = await this.subjectModel
      .findById(subjectId)
      .select('subjectNo name studyId')
      .exec();
    if (!subject) {
      return null;
    }
    return {
      subjectNo: subject.subjectNo,
      name: subject.name,
      studyId: subject.studyId ?? '',
    };
  }

  private toItem(
    document: DataQueryDocument,
    subject?: { subjectNo: string; name: string } | null,
  ): DataQueryItem {
    const timestamps = document as unknown as { createdAt?: Date };
    return {
      id: document._id.toString(),
      subjectId: document.subjectId,
      subjectNo: subject?.subjectNo ?? '',
      subjectName: subject?.name ?? '',
      submissionId: document.submissionId,
      stage: document.stage,
      fieldKey: document.fieldKey,
      fieldLabel: document.fieldLabel,
      message: document.message,
      status: document.status,
      resolution: document.resolution,
      createdBy: document.createdBy,
      createdByName: document.createdByName,
      createdAt: toIso(timestamps.createdAt),
      resolvedBy: document.resolvedBy,
      resolvedByName: document.resolvedByName,
      resolvedAt: toIso(document.resolvedAt),
    };
  }

  async findDocument(id: string): Promise<DataQueryDocument> {
    const document = await this.queryModel.findById(id).exec();
    if (!document) {
      throw new NotFoundException('数据质疑不存在');
    }
    return document;
  }

  async list(query: ListDataQueryQuery): Promise<DataQueryItem[]> {
    const filter: Record<string, unknown> = {};
    if (query.subjectId) {
      filter.subjectId = query.subjectId;
    }
    if (query.stage) {
      filter.stage = query.stage;
    }
    if (query.status) {
      filter.status = query.status;
    }
    const documents = await this.queryModel
      .find(filter)
      .sort({ status: 1, createdAt: -1 })
      .exec();
    const subjectIds = [
      ...new Set(documents.map((document) => document.subjectId).filter(Boolean)),
    ];
    const subjects = subjectIds.length
      ? await this.subjectModel
          .find({ _id: { $in: subjectIds } })
          .select('subjectNo name')
          .exec()
      : [];
    const subjectMap = new Map(
      subjects.map((subject) => [
        subject._id.toString(),
        { subjectNo: subject.subjectNo, name: subject.name },
      ]),
    );
    return documents.map((document) =>
      this.toItem(document, subjectMap.get(document.subjectId)),
    );
  }

  async summary(): Promise<{ openCount: number; total: number }> {
    const [openCount, total] = await Promise.all([
      this.queryModel.countDocuments({ status: 'open' }).exec(),
      this.queryModel.countDocuments().exec(),
    ]);
    return { openCount, total };
  }

  async create(dto: CreateDataQueryDto, user: AuthUser): Promise<DataQueryItem> {
    const subject = await this.subjectModel.findById(dto.subjectId).exec();
    if (!subject) {
      throw new NotFoundException('受试者不存在');
    }
    await this.studiesService.assertUnlocked(subject.studyId ?? '');
    const submission = await this.submissionModel
      .findOne({ subjectId: dto.subjectId, stage: dto.stage })
      .select('_id')
      .exec();

    const created = await this.queryModel.create({
      subjectId: dto.subjectId,
      submissionId: submission ? submission._id.toString() : '',
      stage: dto.stage,
      fieldKey: dto.fieldKey?.trim() ?? '',
      fieldLabel: dto.fieldLabel?.trim() ?? '',
      message: dto.message.trim(),
      status: 'open',
      resolution: '',
      createdBy: user.id,
      createdByName: user.name,
      resolvedAt: null,
      resolvedBy: '',
      resolvedByName: '',
    });
    await this.auditService.record(
      {
        action: 'query.create',
        entityType: 'query',
        entityId: created._id.toString(),
        subjectId: created.subjectId,
        subjectNo: subject.subjectNo,
        stage: created.stage,
        operator: user,
      },
      [
        {
          path: 'message',
          label: '质疑内容',
          oldValue: '',
          newValue: created.message,
        },
      ],
    );
    return this.toItem(created, subject);
  }

  async resolve(
    id: string,
    dto: ResolveDataQueryDto,
    user: AuthUser,
  ): Promise<DataQueryItem> {
    const document = await this.findDocument(id);
    const subject = await this.findSubject(document.subjectId);
    await this.studiesService.assertUnlocked(subject?.studyId ?? '');
    if (document.status === 'resolved') {
      throw new BadRequestException('该质疑已处理');
    }
    document.status = 'resolved';
    document.resolution = dto.resolution.trim();
    document.resolvedAt = new Date();
    document.resolvedBy = user.id;
    document.resolvedByName = user.name;
    await document.save();
    await this.auditService.record(
      {
        action: 'query.resolve',
        entityType: 'query',
        entityId: document._id.toString(),
        subjectId: document.subjectId,
        subjectNo: subject?.subjectNo ?? '',
        stage: document.stage,
        operator: user,
      },
      [
        {
          path: 'status',
          label: '质疑状态',
          oldValue: '待处理',
          newValue: '已解决',
        },
        {
          path: 'resolution',
          label: '处理说明',
          oldValue: '',
          newValue: document.resolution,
        },
      ],
    );
    return this.toItem(document, subject);
  }

  async reopen(id: string, user: AuthUser): Promise<DataQueryItem> {
    const document = await this.findDocument(id);
    const subject = await this.findSubject(document.subjectId);
    await this.studiesService.assertUnlocked(subject?.studyId ?? '');
    document.status = 'open';
    document.resolution = '';
    document.resolvedAt = null;
    document.resolvedBy = '';
    document.resolvedByName = '';
    await document.save();
    await this.auditService.record(
      {
        action: 'query.reopen',
        entityType: 'query',
        entityId: document._id.toString(),
        subjectId: document.subjectId,
        subjectNo: subject?.subjectNo ?? '',
        stage: document.stage,
        operator: user,
      },
      [
        {
          path: 'status',
          label: '质疑状态',
          oldValue: '已解决',
          newValue: '待处理',
        },
      ],
    );
    return this.toItem(document, subject);
  }

  async removeBySubject(subjectId: string): Promise<void> {
    await this.queryModel.deleteMany({ subjectId }).exec();
  }
}
