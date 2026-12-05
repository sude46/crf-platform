import {
  DEVIATION_TYPE_LABELS,
  type AuthUser,
  type DeviationItem,
  type DeviationType,
} from '@crf/shared';
import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import {
  AuditService,
  type AuditFieldChange,
} from '../audit/audit.service';
import { Subject } from '../subjects/subject.schema';
import { StudiesService } from '../studies/studies.service';
import {
  CreateDeviationDto,
  ResolveDeviationDto,
  UpdateDeviationDto,
} from './dto/deviation.dto';
import { Deviation, DeviationDocument } from './deviation.schema';

function toIso(value: Date | null | undefined): string | null {
  if (!value) {
    return null;
  }
  return value instanceof Date ? value.toISOString() : new Date(value).toISOString();
}

@Injectable()
export class DeviationsService {
  constructor(
    @InjectModel(Deviation.name)
    private readonly deviationModel: Model<Deviation>,
    @InjectModel(Subject.name)
    private readonly subjectModel: Model<Subject>,
    private readonly studiesService: StudiesService,
    private readonly auditService: AuditService,
  ) {}

  private toItem(document: DeviationDocument): DeviationItem {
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
      type: document.type,
      occurredAt: document.occurredAt,
      description: document.description,
      action: document.action,
      status: document.status,
      handleNote: document.handleNote,
      handledAt: toIso(document.handledAt),
      handledByName: document.handledByName,
      createdByName: document.createdByName,
      createdAt: toIso(timestamps.createdAt),
      updatedAt: toIso(timestamps.updatedAt),
    };
  }

  async findDocument(id: string): Promise<DeviationDocument> {
    const document = await this.deviationModel.findById(id).exec();
    if (!document) {
      throw new NotFoundException('方案偏离记录不存在');
    }
    return document;
  }

  async list(subjectId: string): Promise<DeviationItem[]> {
    const documents = await this.deviationModel
      .find({ subjectId })
      .sort({ status: 1, createdAt: -1 })
      .exec();
    return documents.map((document) => this.toItem(document));
  }

  async create(dto: CreateDeviationDto, user: AuthUser): Promise<DeviationItem> {
    const subject = await this.subjectModel.findById(dto.subjectId).exec();
    if (!subject) {
      throw new NotFoundException('受试者不存在');
    }
    await this.studiesService.assertUnlocked(subject.studyId ?? '');
    const created = await this.deviationModel.create({
      subjectId: dto.subjectId,
      subjectNo: subject.subjectNo,
      subjectName: subject.name,
      studyId: subject.studyId ?? '',
      type: dto.type,
      occurredAt: dto.occurredAt ?? '',
      description: dto.description.trim(),
      action: dto.action?.trim() ?? '',
      status: 'open',
      handleNote: '',
      handledAt: null,
      handledBy: '',
      handledByName: '',
      createdBy: user.id,
      createdByName: user.name,
      updatedBy: user.id,
    });
    await this.auditService.record(
      {
        action: 'deviation.create',
        entityType: 'deviation',
        entityId: created._id.toString(),
        subjectId: created.subjectId,
        subjectNo: created.subjectNo,
        operator: user,
      },
      [
        {
          path: 'type',
          label: '偏离类型',
          oldValue: '',
          newValue: DEVIATION_TYPE_LABELS[created.type] ?? created.type,
        },
        {
          path: 'description',
          label: '偏离说明',
          oldValue: '',
          newValue: created.description,
        },
      ],
    );
    return this.toItem(created);
  }

  async update(
    id: string,
    dto: UpdateDeviationDto,
    user: AuthUser,
  ): Promise<DeviationItem> {
    const document = await this.findDocument(id);
    await this.studiesService.assertUnlocked(document.studyId);
    const before = {
      type: document.type,
      occurredAt: document.occurredAt,
      description: document.description,
      action: document.action,
    };
    if (dto.type !== undefined) {
      document.type = dto.type;
    }
    if (dto.occurredAt !== undefined) {
      document.occurredAt = dto.occurredAt;
    }
    if (dto.description !== undefined) {
      document.description = dto.description.trim();
    }
    if (dto.action !== undefined) {
      document.action = dto.action.trim();
    }
    document.updatedBy = user.id;
    await document.save();

    const labels: Record<string, string> = {
      type: '偏离类型',
      occurredAt: '发生日期',
      description: '偏离说明',
      action: '处理措施',
    };
    const changes: AuditFieldChange[] = [];
    for (const [key, label] of Object.entries(labels)) {
      const oldValue =
        key === 'type'
          ? DEVIATION_TYPE_LABELS[before.type as DeviationType] ?? before.type
          : before[key as keyof typeof before];
      const newValue =
        key === 'type'
          ? DEVIATION_TYPE_LABELS[document.type as DeviationType] ?? document.type
          : document[key as keyof typeof before];
      if (JSON.stringify(oldValue ?? '') === JSON.stringify(newValue ?? '')) {
        continue;
      }
      changes.push({ path: key, label, oldValue, newValue });
    }
    if (changes.length > 0) {
      await this.auditService.record(
        {
          action: 'deviation.update',
          entityType: 'deviation',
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

  async resolve(
    id: string,
    dto: ResolveDeviationDto,
    user: AuthUser,
  ): Promise<DeviationItem> {
    const document = await this.findDocument(id);
    await this.studiesService.assertUnlocked(document.studyId);
    if (document.status === 'handled') {
      throw new BadRequestException('该方案偏离已处理');
    }
    document.status = 'handled';
    document.handleNote = dto.handleNote.trim();
    document.handledAt = new Date();
    document.handledBy = user.id;
    document.handledByName = user.name;
    document.updatedBy = user.id;
    await document.save();
    await this.auditService.record(
      {
        action: 'deviation.resolve',
        entityType: 'deviation',
        entityId: document._id.toString(),
        subjectId: document.subjectId,
        subjectNo: document.subjectNo,
        operator: user,
      },
      [
        {
          path: 'status',
          label: '处理状态',
          oldValue: '待处理',
          newValue: '已处理',
        },
        {
          path: 'handleNote',
          label: '处理说明',
          oldValue: '',
          newValue: document.handleNote,
        },
      ],
    );
    return this.toItem(document);
  }

  async remove(id: string, user: AuthUser): Promise<void> {
    const document = await this.findDocument(id);
    await this.studiesService.assertUnlocked(document.studyId);
    await this.auditService.record(
      {
        action: 'deviation.delete',
        entityType: 'deviation',
        entityId: document._id.toString(),
        subjectId: document.subjectId,
        subjectNo: document.subjectNo,
        operator: user,
      },
      [
        {
          path: 'description',
          label: '偏离说明',
          oldValue: document.description,
          newValue: '',
        },
      ],
    );
    await document.deleteOne();
  }

  async removeBySubject(subjectId: string): Promise<void> {
    await this.deviationModel.deleteMany({ subjectId }).exec();
  }
}
