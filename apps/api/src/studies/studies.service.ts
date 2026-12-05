import type { StudyStatus } from '@crf/shared';
import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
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
  ) {}

  private normalizeDays(days?: number[]): number[] {
    return DEFAULT_FOLLOW_UP_DAYS.map(
      (fallback, index) => days?.[index] ?? fallback,
    );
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

  async create(dto: CreateStudyDto, userId: string): Promise<StudyDetail> {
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
      createdBy: userId,
      updatedBy: userId,
    });
    return this.toSummary(document, 0);
  }

  async update(
    id: string,
    dto: UpdateStudyDto,
    userId: string,
  ): Promise<StudyDetail> {
    const document = await this.findDocument(id);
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
    document.updatedBy = userId;
    await document.save();
    const counts = await this.countSubjects([id]);
    return this.toSummary(document, counts.get(id) ?? 0);
  }

  async remove(id: string): Promise<void> {
    const document = await this.findDocument(id);
    const count = await this.subjectModel.countDocuments({ studyId: id }).exec();
    if (count > 0) {
      throw new BadRequestException('该研究项目下仍有受试者，无法删除');
    }
    await document.deleteOne();
  }
}
