import {
  flattenFields,
  getByPath,
  mergeWithSchema,
  STAGE_LABELS,
  STAGES,
  validateSections,
  type AuthUser,
  type FieldOption,
  type SectionSchema,
  type StageKey,
  type SubmissionStatus,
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
import { Subject, SubjectDocument } from '../subjects/subject.schema';
import { StudiesService } from '../studies/studies.service';
import { TemplatesService } from '../templates/templates.service';
import { UsersService } from '../users/users.service';
import {
  EntryQuery,
  ExportSubmissionsQuery,
  ListSubmissionsQuery,
  ReopenSubmissionDto,
  SaveSubmissionDto,
  SubmitSubmissionDto,
  UpdateSubmissionDto,
} from './dto/submission.dto';
import { Submission, SubmissionDocument } from './submission.schema';

export interface SubmissionDetail {
  id: string;
  subjectId: string;
  subjectNo: string;
  subjectName: string;
  templateId: string;
  templateName: string;
  templateVersion: number;
  stage: StageKey;
  status: SubmissionStatus;
  data: Record<string, unknown>;
  updatedAt: string | null;
  submittedAt: string | null;
  lastReopenReason: string;
  lastReopenByName: string;
  lastReopenedAt: string | null;
  signedByName: string;
  signedAt: string | null;
}

export interface PaginatedSubmissions {
  items: SubmissionDetail[];
  total: number;
  page: number;
  pageSize: number;
}

export interface EntryResult {
  subject: {
    id: string;
    subjectNo: string;
    name: string;
    templateId: string;
    templateName: string;
    templateVersion: number;
  };
  submission: SubmissionDetail | null;
  sections: SectionSchema[];
  studyLocked: boolean;
  studyLockReason: string;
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

function formatCellValue(raw: unknown, options?: FieldOption[]): string {
  if (raw === null || raw === undefined || raw === '') {
    return '';
  }
  const list = Array.isArray(raw) ? raw : [raw];
  return list
    .map((item) => {
      if (options?.length) {
        const matched = options.find(
          (option) => String(option.value) === String(item),
        );
        if (matched) {
          return matched.label;
        }
      }
      if (item && typeof item === 'object') {
        return JSON.stringify(item);
      }
      return String(item);
    })
    .join('/');
}

@Injectable()
export class SubmissionsService {
  constructor(
    @InjectModel(Submission.name)
    private readonly submissionModel: Model<Submission>,
    @InjectModel(Subject.name)
    private readonly subjectModel: Model<Subject>,
    private readonly templatesService: TemplatesService,
    private readonly studiesService: StudiesService,
    private readonly auditService: AuditService,
    private readonly usersService: UsersService,
  ) {}

  private async findDocument(id: string): Promise<SubmissionDocument> {
    const submission = await this.submissionModel.findById(id).exec();
    if (!submission) {
      throw new NotFoundException('录入记录不存在');
    }
    return submission;
  }

  private async resolveSections(
    templateId: string,
    version: number,
  ): Promise<SectionSchema[]> {
    try {
      const detail = await this.templatesService.getVersion(templateId, version);
      return detail.sections;
    } catch {
      const template = await this.templatesService.findOne(templateId);
      if (template.currentVersion < 1) {
        throw new BadRequestException('该表单模板尚未发布');
      }
      const detail = await this.templatesService.getVersion(
        templateId,
        template.currentVersion,
      );
      return detail.sections;
    }
  }

  private async buildSubjectMap(
    subjectIds: string[],
  ): Promise<Map<string, SubjectDocument>> {
    const map = new Map<string, SubjectDocument>();
    if (subjectIds.length === 0) {
      return map;
    }
    const subjects = await this.subjectModel
      .find({ _id: { $in: subjectIds } })
      .exec();
    for (const subject of subjects) {
      map.set(subject._id.toString(), subject);
    }
    return map;
  }

  private toDetail(
    document: SubmissionDocument,
    subject: SubjectDocument | undefined,
  ): SubmissionDetail {
    const timestamps = document as unknown as { updatedAt?: Date };
    return {
      id: document._id.toString(),
      subjectId: document.subjectId,
      subjectNo: subject?.subjectNo ?? '',
      subjectName: subject?.name ?? '',
      templateId: document.templateId,
      templateName: subject?.templateName ?? '',
      templateVersion: document.templateVersion,
      stage: document.stage,
      status: document.status,
      data: document.data ?? {},
      updatedAt: toIso(timestamps.updatedAt),
      submittedAt: toIso(document.submittedAt),
      lastReopenReason: document.lastReopenReason ?? '',
      lastReopenByName: document.lastReopenByName ?? '',
      lastReopenedAt: toIso(document.lastReopenedAt),
      signedByName: document.signedByName ?? '',
      signedAt: toIso(document.signedAt),
    };
  }

  /** 对比提交数据快照，生成字段级变更，用于审计追踪。 */
  private buildDataChanges(
    sections: SectionSchema[],
    before: Record<string, unknown>,
    after: Record<string, unknown>,
  ): AuditFieldChange[] {
    const changes: AuditFieldChange[] = [];
    for (const field of flattenFields(sections)) {
      const oldValue = getByPath(before, field.path);
      const newValue = getByPath(after, field.path);
      if (JSON.stringify(oldValue ?? null) === JSON.stringify(newValue ?? null)) {
        continue;
      }
      changes.push({
        path: field.path,
        label: field.label,
        oldValue,
        newValue,
      });
    }
    return changes;
  }

  async list(query: ListSubmissionsQuery): Promise<PaginatedSubmissions> {
    const page = query.page ?? 1;
    const pageSize = query.pageSize ?? 20;
    const filter: Record<string, unknown> = {};

    if (query.subjectId) {
      filter.subjectId = query.subjectId;
    }
    if (query.templateId) {
      filter.templateId = query.templateId;
    }
    if (query.stage) {
      filter.stage = query.stage;
    }
    if (query.status) {
      filter.status = query.status;
    }
    if (query.keyword?.trim()) {
      const keyword = query.keyword.trim();
      const matched = await this.subjectModel
        .find({
          $or: [
            { subjectNo: new RegExp(keyword, 'i') },
            { name: new RegExp(keyword, 'i') },
          ],
        })
        .select('_id')
        .exec();
      filter.subjectId = { $in: matched.map((item) => item._id.toString()) };
    }

    const [documents, total] = await Promise.all([
      this.submissionModel
        .find(filter)
        .sort({ updatedAt: -1 })
        .skip((page - 1) * pageSize)
        .limit(pageSize)
        .exec(),
      this.submissionModel.countDocuments(filter).exec(),
    ]);

    const subjectMap = await this.buildSubjectMap(
      Array.from(new Set(documents.map((item) => item.subjectId))),
    );

    return {
      items: documents.map((document) =>
        this.toDetail(document, subjectMap.get(document.subjectId)),
      ),
      total,
      page,
      pageSize,
    };
  }

  async findOne(id: string): Promise<SubmissionDetail> {
    const submission = await this.findDocument(id);
    const subject = await this.subjectModel
      .findById(submission.subjectId)
      .exec();
    return this.toDetail(submission, subject ?? undefined);
  }

  async entry(query: EntryQuery): Promise<EntryResult> {
    const subject = await this.subjectModel.findById(query.subjectId).exec();
    if (!subject) {
      throw new NotFoundException('受试者不存在');
    }
    const sections = (
      await this.resolveSections(subject.templateId, subject.templateVersion)
    ).filter((section) => section.stageScope.includes(query.stage));

    const submission = await this.submissionModel
      .findOne({ subjectId: query.subjectId, stage: query.stage })
      .exec();
    const study = subject.studyId
      ? await this.studiesService
          .findDocument(subject.studyId)
          .catch(() => null)
      : null;

    return {
      subject: {
        id: subject._id.toString(),
        subjectNo: subject.subjectNo,
        name: subject.name,
        templateId: subject.templateId,
        templateName: subject.templateName,
        templateVersion: subject.templateVersion,
      },
      submission: submission
        ? this.toDetail(submission, subject)
        : null,
      sections,
      studyLocked: Boolean(study?.dataLocked),
      studyLockReason: study?.lockReason ?? '',
    };
  }

  async save(dto: SaveSubmissionDto, user: AuthUser): Promise<SubmissionDetail> {
    const userId = user.id;
    const subject = await this.subjectModel.findById(dto.subjectId).exec();
    if (!subject) {
      throw new NotFoundException('受试者不存在');
    }
    await this.studiesService.assertUnlocked(subject.studyId);
    const sections = await this.resolveSections(
      subject.templateId,
      subject.templateVersion,
    ).catch(() => [] as SectionSchema[]);

    const existing = await this.submissionModel
      .findOne({ subjectId: dto.subjectId, stage: dto.stage })
      .exec();

    if (existing) {
      if (existing.status === 'submitted') {
        throw new BadRequestException('该阶段已提交，如需修改请先撤回');
      }
      const before = JSON.parse(
        JSON.stringify(existing.data ?? {}),
      ) as Record<string, unknown>;
      existing.data = dto.data;
      existing.updatedBy = userId;
      await existing.save();
      await this.auditService.record(
        {
          action: 'submission.update',
          entityType: 'submission',
          entityId: existing._id.toString(),
          subjectId: subject._id.toString(),
          subjectNo: subject.subjectNo,
          stage: existing.stage,
          operator: user,
        },
        this.buildDataChanges(sections, before, existing.data ?? {}),
      );
      return this.toDetail(existing, subject);
    }

    const created = await this.submissionModel.create({
      subjectId: dto.subjectId,
      templateId: subject.templateId,
      templateVersion: subject.templateVersion,
      stage: dto.stage,
      data: dto.data,
      status: 'draft',
      createdBy: userId,
      updatedBy: userId,
    });
    await this.auditService.record(
      {
        action: 'submission.create',
        entityType: 'submission',
        entityId: created._id.toString(),
        subjectId: subject._id.toString(),
        subjectNo: subject.subjectNo,
        stage: created.stage,
        operator: user,
      },
      this.buildDataChanges(sections, {}, created.data ?? {}),
    );
    return this.toDetail(created, subject);
  }

  async update(
    id: string,
    dto: UpdateSubmissionDto,
    user: AuthUser,
  ): Promise<SubmissionDetail> {
    const submission = await this.findDocument(id);
    const subject = await this.subjectModel
      .findById(submission.subjectId)
      .exec();
    await this.studiesService.assertUnlocked(subject?.studyId ?? '');
    if (submission.status === 'submitted') {
      throw new BadRequestException('该阶段已提交，如需修改请先撤回');
    }
    const sections = await this.resolveSections(
      submission.templateId,
      submission.templateVersion,
    ).catch(() => [] as SectionSchema[]);
    const before = JSON.parse(
      JSON.stringify(submission.data ?? {}),
    ) as Record<string, unknown>;
    submission.data = dto.data;
    submission.updatedBy = user.id;
    await submission.save();
    await this.auditService.record(
      {
        action: 'submission.update',
        entityType: 'submission',
        entityId: submission._id.toString(),
        subjectId: submission.subjectId,
        subjectNo: subject?.subjectNo ?? '',
        stage: submission.stage,
        operator: user,
      },
      this.buildDataChanges(sections, before, submission.data ?? {}),
    );
    return this.toDetail(submission, subject ?? undefined);
  }

  async submit(
    id: string,
    dto: SubmitSubmissionDto,
    user: AuthUser,
  ): Promise<SubmissionDetail> {
    const submission = await this.findDocument(id);
    const subject = await this.subjectModel
      .findById(submission.subjectId)
      .exec();
    await this.studiesService.assertUnlocked(subject?.studyId ?? '');
    if (submission.status === 'submitted') {
      return this.toDetail(submission, subject ?? undefined);
    }

    const signed = await this.usersService.verifyPassword(user.id, dto.password);
    if (!signed) {
      throw new BadRequestException('电子签名失败：登录密码不正确');
    }

    const sections = await this.resolveSections(
      submission.templateId,
      submission.templateVersion,
    );
    const errors = validateSections(sections, submission.data ?? {}, submission.stage);
    if (errors.length > 0) {
      throw new BadRequestException({
        message: `表单校验未通过：${errors
          .slice(0, 3)
          .map((error) => `${error.label}${error.message}`)
          .join('；')}`,
        errors,
      });
    }

    submission.status = 'submitted';
    submission.submittedAt = new Date();
    submission.updatedBy = user.id;
    submission.signedBy = user.id;
    submission.signedByName = user.name;
    submission.signedAt = new Date();
    submission.signatureMeaning = '提交确认';
    await submission.save();

    await this.auditService.record(
      {
        action: 'submission.submit',
        entityType: 'submission',
        entityId: submission._id.toString(),
        subjectId: submission.subjectId,
        subjectNo: subject?.subjectNo ?? '',
        stage: submission.stage,
        reason: '电子签名：提交确认',
        operator: user,
      },
    );

    return this.toDetail(submission, subject ?? undefined);
  }

  async reopen(
    id: string,
    dto: ReopenSubmissionDto,
    user: AuthUser,
  ): Promise<SubmissionDetail> {
    const submission = await this.findDocument(id);
    const subject = await this.subjectModel
      .findById(submission.subjectId)
      .exec();
    await this.studiesService.assertUnlocked(subject?.studyId ?? '');
    if (submission.status !== 'submitted') {
      throw new BadRequestException('该阶段尚未提交，无需撤回');
    }
    const reason = dto.reason.trim();
    submission.status = 'draft';
    submission.submittedAt = null;
    submission.lastReopenReason = reason;
    submission.lastReopenBy = user.id;
    submission.lastReopenByName = user.name;
    submission.lastReopenedAt = new Date();
    submission.updatedBy = user.id;
    submission.signedBy = '';
    submission.signedByName = '';
    submission.signedAt = null;
    submission.signatureMeaning = '';
    await submission.save();

    await this.auditService.record(
      {
        action: 'submission.reopen',
        entityType: 'submission',
        entityId: submission._id.toString(),
        subjectId: submission.subjectId,
        subjectNo: subject?.subjectNo ?? '',
        stage: submission.stage,
        reason,
        operator: user,
      },
      [
        {
          path: 'status',
          label: '提交状态',
          oldValue: 'submitted',
          newValue: 'draft',
        },
      ],
    );
    return this.toDetail(submission, subject ?? undefined);
  }

  async exportCsv(query: ExportSubmissionsQuery): Promise<string> {
    const filter: Record<string, unknown> = { templateId: query.templateId };
    if (query.stage) {
      filter.stage = query.stage;
    }
    if (query.status) {
      filter.status = query.status;
    }

    const documents = await this.submissionModel
      .find(filter)
      .sort({ subjectId: 1, stage: 1 })
      .exec();

    const template = await this.templatesService
      .findOne(query.templateId)
      .catch(() => null);
    const version =
      template && template.currentVersion > 0
        ? template.currentVersion
        : documents[0]?.templateVersion ?? 0;

    let sections: SectionSchema[] = [];
    if (version > 0) {
      sections = await this.resolveSections(query.templateId, version);
    }
    if (query.stage) {
      sections = sections.filter((section) => section.stageScope.includes(query.stage as StageKey));
    }

    const fields = flattenFields(sections);
    const subjectMap = await this.buildSubjectMap(
      Array.from(new Set(documents.map((item) => item.subjectId))),
    );

    const labelCounts = new Map<string, number>([
      ['受试者编号', 1],
      ['姓名', 1],
      ['访视阶段', 1],
      ['状态', 1],
      ['更新时间', 1],
    ]);
    for (const field of fields) {
      labelCounts.set(field.label, (labelCounts.get(field.label) ?? 0) + 1);
    }

    const header = [
      '受试者编号',
      '姓名',
      '访视阶段',
      '状态',
      '更新时间',
      ...fields.map((field) => {
        const label =
          (labelCounts.get(field.label) ?? 0) > 1
            ? `${field.sectionTitle}·${field.label}`
            : field.label;
        return field.unit ? `${label}(${field.unit})` : label;
      }),
    ];

    const stageOrder = new Map<StageKey, number>(
      STAGES.map((stage, index) => [stage, index]),
    );
    const rows = documents
      .slice()
      .sort((a, b) => {
        const subjectA = subjectMap.get(a.subjectId)?.subjectNo ?? '';
        const subjectB = subjectMap.get(b.subjectId)?.subjectNo ?? '';
        if (subjectA !== subjectB) {
          return subjectA.localeCompare(subjectB);
        }
        return (stageOrder.get(a.stage) ?? 0) - (stageOrder.get(b.stage) ?? 0);
      })
      .map((document) => {
        const subject = subjectMap.get(document.subjectId);
        const merged = mergeWithSchema(sections, document.data ?? {});
        return [
          subject?.subjectNo ?? '',
          subject?.name ?? '',
          STAGE_LABELS[document.stage],
          document.status === 'submitted' ? '已提交' : '草稿',
          toIso((document as unknown as { updatedAt?: Date }).updatedAt) ?? '',
          ...fields.map((field) =>
            formatCellValue(getByPath(merged, field.path), field.options),
          ),
        ]
          .map(csvCell)
          .join(',');
      });

    const lines = [header.map(csvCell).join(','), ...rows];
    return `\ufeff${lines.join('\r\n')}`;
  }
}
