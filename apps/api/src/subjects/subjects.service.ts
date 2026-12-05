import {
  STAGES,
  type StageKey,
  type SubjectSex,
  type SubjectStatus,
  type SubmissionStatus,
} from '@crf/shared';
import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { TemplatesService } from '../templates/templates.service';
import { Submission } from '../submissions/submission.schema';
import {
  CreateSubjectDto,
  ListSubjectsQuery,
  UpdateSubjectDto,
} from './dto/subject.dto';
import { Subject, SubjectDocument } from './subject.schema';

export interface SubjectSummary {
  id: string;
  subjectNo: string;
  name: string;
  sex: SubjectSex;
  birthDate: string;
  phone: string;
  status: SubjectStatus;
  note: string;
  templateId: string;
  templateName: string;
  templateVersion: number;
  createdAt: string | null;
  updatedAt: string | null;
}

export interface SubjectStageProgress {
  stage: StageKey;
  submissionId: string | null;
  status: 'empty' | SubmissionStatus;
  updatedAt: string | null;
  submittedAt: string | null;
}

export interface SubjectDetail extends SubjectSummary {
  stages: SubjectStageProgress[];
}

export interface PaginatedSubjects {
  items: SubjectSummary[];
  total: number;
  page: number;
  pageSize: number;
}

function toIso(value: Date | null | undefined): string | null {
  if (!value) {
    return null;
  }
  return value instanceof Date ? value.toISOString() : new Date(value).toISOString();
}

@Injectable()
export class SubjectsService {
  constructor(
    @InjectModel(Subject.name)
    private readonly subjectModel: Model<Subject>,
    @InjectModel(Submission.name)
    private readonly submissionModel: Model<Submission>,
    private readonly templatesService: TemplatesService,
  ) {}

  private toSummary(document: SubjectDocument): SubjectSummary {
    const timestamps = document as unknown as {
      createdAt?: Date;
      updatedAt?: Date;
    };
    return {
      id: document._id.toString(),
      subjectNo: document.subjectNo,
      name: document.name,
      sex: document.sex,
      birthDate: document.birthDate,
      phone: document.phone,
      status: document.status,
      note: document.note,
      templateId: document.templateId,
      templateName: document.templateName,
      templateVersion: document.templateVersion,
      createdAt: toIso(timestamps.createdAt),
      updatedAt: toIso(timestamps.updatedAt),
    };
  }

  async findDocument(id: string): Promise<SubjectDocument> {
    const subject = await this.subjectModel.findById(id).exec();
    if (!subject) {
      throw new NotFoundException('受试者不存在');
    }
    return subject;
  }

  private async generateSubjectNo(): Promise<string> {
    const year = new Date().getFullYear();
    const prefix = `S${year}-`;
    const latest = await this.subjectModel
      .findOne({ subjectNo: new RegExp(`^${prefix}`) })
      .sort({ subjectNo: -1 })
      .exec();
    let next = 1;
    if (latest) {
      const suffix = Number(latest.subjectNo.slice(prefix.length));
      if (!Number.isNaN(suffix)) {
        next = suffix + 1;
      }
    }
    return `${prefix}${String(next).padStart(4, '0')}`;
  }

  async create(dto: CreateSubjectDto, userId: string): Promise<SubjectDetail> {
    const template = await this.templatesService.findOne(dto.templateId).catch(() => null);
    if (!template) {
      throw new BadRequestException('所选表单模板不存在');
    }
    if (template.status !== 'published' || template.currentVersion < 1) {
      throw new BadRequestException('该模板尚未发布，请先发布模板版本');
    }

    const created = await this.subjectModel.create({
      subjectNo: await this.generateSubjectNo(),
      name: dto.name.trim(),
      sex: dto.sex ?? 'male',
      birthDate: dto.birthDate ?? '',
      phone: dto.phone?.trim() ?? '',
      status: dto.status ?? 'screening',
      note: dto.note?.trim() ?? '',
      templateId: template.id,
      templateName: template.name,
      templateVersion: template.currentVersion,
      createdBy: userId,
      updatedBy: userId,
    });

    return this.toDetail(created);
  }

  async list(query: ListSubjectsQuery): Promise<PaginatedSubjects> {
    const page = query.page ?? 1;
    const pageSize = query.pageSize ?? 20;
    const filter: Record<string, unknown> = {};

    if (query.status) {
      filter.status = query.status;
    }
    if (query.templateId) {
      filter.templateId = query.templateId;
    }
    if (query.keyword?.trim()) {
      const keyword = query.keyword.trim();
      filter.$or = [
        { subjectNo: new RegExp(keyword, 'i') },
        { name: new RegExp(keyword, 'i') },
      ];
    }

    const [documents, total] = await Promise.all([
      this.subjectModel
        .find(filter)
        .sort({ createdAt: -1 })
        .skip((page - 1) * pageSize)
        .limit(pageSize)
        .exec(),
      this.subjectModel.countDocuments(filter).exec(),
    ]);

    return {
      items: documents.map((document) => this.toSummary(document)),
      total,
      page,
      pageSize,
    };
  }

  private async buildProgress(subjectId: string): Promise<SubjectStageProgress[]> {
    const submissions = await this.submissionModel
      .find({ subjectId })
      .select('stage status updatedAt submittedAt')
      .exec();
    const map = new Map<string, (typeof submissions)[number]>();
    for (const submission of submissions) {
      map.set(submission.stage, submission);
    }

    return STAGES.map((stage) => {
      const submission = map.get(stage);
      const timestamps = submission as unknown as { updatedAt?: Date } | undefined;
      return {
        stage,
        submissionId: submission ? submission._id.toString() : null,
        status: submission ? submission.status : 'empty',
        updatedAt: toIso(timestamps?.updatedAt),
        submittedAt: toIso(submission?.submittedAt),
      };
    });
  }

  private async toDetail(document: SubjectDocument): Promise<SubjectDetail> {
    return {
      ...this.toSummary(document),
      stages: await this.buildProgress(document._id.toString()),
    };
  }

  async findOne(id: string): Promise<SubjectDetail> {
    return this.toDetail(await this.findDocument(id));
  }

  async update(
    id: string,
    dto: UpdateSubjectDto,
    userId: string,
  ): Promise<SubjectDetail> {
    const subject = await this.findDocument(id);
    if (dto.name !== undefined) {
      subject.name = dto.name.trim();
    }
    if (dto.sex !== undefined) {
      subject.sex = dto.sex;
    }
    if (dto.birthDate !== undefined) {
      subject.birthDate = dto.birthDate;
    }
    if (dto.phone !== undefined) {
      subject.phone = dto.phone.trim();
    }
    if (dto.status !== undefined) {
      subject.status = dto.status;
    }
    if (dto.note !== undefined) {
      subject.note = dto.note.trim();
    }
    subject.updatedBy = userId;
    await subject.save();
    return this.toDetail(subject);
  }

  async remove(id: string): Promise<void> {
    const subject = await this.findDocument(id);
    await this.submissionModel.deleteMany({ subjectId: id }).exec();
    await subject.deleteOne();
  }
}
