import type { AuthUser } from '@crf/shared';
import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { unlink } from 'fs/promises';
import { Subject } from '../subjects/subject.schema';
import { StudiesService } from '../studies/studies.service';
import { attachmentFilePath } from './attachment-storage';
import { Attachment, AttachmentDocument } from './attachment.schema';
import { ListAttachmentsQuery, UploadAttachmentDto } from './dto/attachment.dto';

export interface AttachmentItem {
  id: string;
  subjectId: string;
  subjectNo: string;
  originalName: string;
  mimeType: string;
  size: number;
  stage: string;
  fieldKey: string;
  fieldLabel: string;
  uploadedByName: string;
  createdAt: string | null;
}

export interface UploadedFileLike {
  filename: string;
  originalname: string;
  mimetype: string;
  size: number;
}

function toIso(value: Date | null | undefined): string | null {
  if (!value) {
    return null;
  }
  return value instanceof Date ? value.toISOString() : new Date(value).toISOString();
}

@Injectable()
export class AttachmentsService {
  constructor(
    @InjectModel(Attachment.name)
    private readonly attachmentModel: Model<Attachment>,
    @InjectModel(Subject.name)
    private readonly subjectModel: Model<Subject>,
    private readonly studiesService: StudiesService,
  ) {}

  private toItem(document: AttachmentDocument): AttachmentItem {
    const timestamps = document as unknown as { createdAt?: Date };
    return {
      id: document._id.toString(),
      subjectId: document.subjectId,
      subjectNo: document.subjectNo,
      originalName: document.originalName,
      mimeType: document.mimeType,
      size: document.size,
      stage: document.stage,
      fieldKey: document.fieldKey,
      fieldLabel: document.fieldLabel,
      uploadedByName: document.uploadedByName,
      createdAt: toIso(timestamps.createdAt),
    };
  }

  async list(query: ListAttachmentsQuery): Promise<AttachmentItem[]> {
    const filter: Record<string, unknown> = {
      subjectId: query.subjectId,
    };
    if (query.stage) {
      filter.stage = query.stage;
    }
    if (query.fieldKey) {
      filter.fieldKey = query.fieldKey;
    }
    const documents = await this.attachmentModel
      .find(filter)
      .sort({ createdAt: -1 })
      .exec();
    return documents.map((document) => this.toItem(document));
  }

  async create(
    file: UploadedFileLike | undefined,
    dto: UploadAttachmentDto,
    user: AuthUser,
  ): Promise<AttachmentItem> {
    if (!file) {
      throw new BadRequestException('请选择要上传的文件');
    }
    const subject = await this.subjectModel.findById(dto.subjectId).exec();
    if (!subject) {
      await unlink(attachmentFilePath(file.filename)).catch(() => undefined);
      throw new NotFoundException('受试者不存在');
    }
    try {
      await this.studiesService.assertUnlocked(subject.studyId ?? '');
    } catch (error) {
      await unlink(attachmentFilePath(file.filename)).catch(() => undefined);
      throw error;
    }
    const created = await this.attachmentModel.create({
      subjectId: dto.subjectId,
      subjectNo: subject.subjectNo,
      filename: file.filename,
      originalName: file.originalname,
      mimeType: file.mimetype,
      size: file.size,
      stage: dto.stage ?? '',
      fieldKey: dto.fieldKey ?? '',
      fieldLabel: dto.fieldLabel ?? '',
      uploadedBy: user.id,
      uploadedByName: user.name,
    });
    return this.toItem(created);
  }

  async findDocument(id: string): Promise<AttachmentDocument> {
    const document = await this.attachmentModel.findById(id).exec();
    if (!document) {
      throw new NotFoundException('附件不存在');
    }
    return document;
  }

  async remove(id: string): Promise<void> {
    const document = await this.findDocument(id);
    const subject = await this.subjectModel
      .findById(document.subjectId)
      .select('studyId')
      .exec();
    await this.studiesService.assertUnlocked(subject?.studyId ?? '');
    await unlink(attachmentFilePath(document.filename)).catch(() => undefined);
    await document.deleteOne();
  }

  async removeBySubject(subjectId: string): Promise<void> {
    const documents = await this.attachmentModel.find({ subjectId }).exec();
    await Promise.all(
      documents.map((document) =>
        unlink(attachmentFilePath(document.filename)).catch(() => undefined),
      ),
    );
    await this.attachmentModel.deleteMany({ subjectId }).exec();
  }
}
