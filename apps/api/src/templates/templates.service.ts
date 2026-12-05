import type {
  AuthUser,
  FieldSchema,
  SectionSchema,
  StageKey,
  TemplateStatus,
} from '@crf/shared';
import {
  BadRequestException,
  Injectable,
  NotFoundException,
  OnModuleInit,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import {
  AuditService,
  type AuditFieldChange,
} from '../audit/audit.service';
import {
  CreateTemplateDto,
  PublishTemplateDto,
  UpdateTemplateDto,
} from './dto/template.dto';
import {
  TemplateVersion,
  TemplateVersionDocument,
} from './template-version.schema';
import { Template, TemplateDocument } from './template.schema';

export interface TemplateSummary {
  id: string;
  name: string;
  description: string;
  key: string;
  status: TemplateStatus;
  currentVersion: number;
  sectionCount: number;
  fieldCount: number;
  hasUnpublishedChanges: boolean;
  updatedAt: string | null;
}

export interface TemplateDetail extends TemplateSummary {
  draftSections: SectionSchema[];
  lastPublishedAt: string | null;
  createdAt: string | null;
}

export interface TemplateVersionSummary {
  id: string;
  version: number;
  sectionCount: number;
  fieldCount: number;
  publishedAt: string | null;
  publishedBy: string;
  note: string;
}

export interface TemplateVersionDetail extends TemplateVersionSummary {
  sections: SectionSchema[];
}

function countFields(sections: SectionSchema[]): number {
  let total = 0;
  const walk = (fields: FieldSchema[]): void => {
    for (const field of fields) {
      if (field.archived) {
        continue;
      }
      if (field.type === 'group') {
        walk(field.fields ?? []);
        continue;
      }
      total += 1;
    }
  };
  for (const section of sections) {
    walk(section.fields);
  }
  return total;
}

function toIso(value: Date | string | null | undefined): string | null {
  if (!value) {
    return null;
  }
  return value instanceof Date ? value.toISOString() : new Date(value).toISOString();
}

function sampleSections(): SectionSchema[] {
  return [
    {
      key: 'demographics',
      title: '人口学资料',
      description: '受试者基本信息',
      stageScope: ['admission'],
      fields: [
        { key: 'name', label: '姓名', type: 'text', required: true },
        {
          key: 'sex',
          label: '性别',
          type: 'radio',
          required: true,
          options: [
            { label: '男', value: 1 },
            { label: '女', value: 2 },
          ],
        },
        {
          key: 'pregnancy',
          label: '是否妊娠状态',
          type: 'radio',
          options: [
            { label: '是', value: 1 },
            { label: '否', value: 0 },
          ],
          visibleWhen: { '==': [{ var: 'demographics.sex' }, 2] },
        },
        { key: 'birthDate', label: '出生日期', type: 'date' },
        {
          key: 'height',
          label: '身高',
          type: 'number',
          unit: 'cm',
          validators: { min: 50, max: 250 },
        },
        {
          key: 'weight',
          label: '体重',
          type: 'number',
          unit: 'kg',
          validators: { min: 10, max: 300 },
        },
      ],
    },
    {
      key: 'medicalHistory',
      title: '既往史',
      description: '既往疾病与手术情况',
      stageScope: ['admission'],
      fields: [
        {
          key: 'hypertension',
          label: '高血压',
          type: 'radio',
          options: [
            { label: '是', value: 1 },
            { label: '否', value: 0 },
          ],
        },
        {
          key: 'diabetes',
          label: '糖尿病',
          type: 'radio',
          options: [
            { label: '是', value: 1 },
            { label: '否', value: 0 },
          ],
        },
        {
          key: 'tumor',
          label: '肿瘤史',
          type: 'radio',
          options: [
            { label: '是', value: 1 },
            { label: '否', value: 0 },
          ],
        },
        {
          key: 'tumorType',
          label: '肿瘤类型',
          type: 'text',
          visibleWhen: { '==': [{ var: 'medicalHistory.tumor' }, 1] },
          requiredWhen: { '==': [{ var: 'medicalHistory.tumor' }, 1] },
        },
      ],
    },
    {
      key: 'bloodTest',
      title: '血常规（术前）',
      description: '术前实验室检查',
      stageScope: ['preop'],
      fields: [
        {
          key: 'checked',
          label: '是否检查',
          type: 'radio',
          options: [
            { label: '是', value: 1 },
            { label: '否', value: 0 },
          ],
        },
        {
          key: 'checkDate',
          label: '检查日期',
          type: 'date',
          visibleWhen: { '==': [{ var: 'bloodTest.checked' }, 1] },
        },
        {
          key: 'wbc',
          label: '白细胞 WBC',
          type: 'number',
          unit: '×10^9/L',
          visibleWhen: { '==': [{ var: 'bloodTest.checked' }, 1] },
          validators: { min: 0, max: 100 },
        },
        {
          key: 'rbc',
          label: '红细胞 RBC',
          type: 'number',
          unit: '×10^12/L',
          visibleWhen: { '==': [{ var: 'bloodTest.checked' }, 1] },
        },
        {
          key: 'hb',
          label: '血红蛋白 Hb',
          type: 'number',
          unit: 'g/L',
          visibleWhen: { '==': [{ var: 'bloodTest.checked' }, 1] },
        },
        {
          key: 'plt',
          label: '血小板 PLT',
          type: 'number',
          unit: '×10^9/L',
          visibleWhen: { '==': [{ var: 'bloodTest.checked' }, 1] },
        },
      ],
    },
    {
      key: 'complications',
      title: '并发症',
      description: '术后并发症记录，可添加多条',
      stageScope: ['postop'],
      repeatable: true,
      fields: [
        {
          key: 'type',
          label: '并发症类型',
          type: 'select',
          options: [
            { label: '胰腺炎', value: 'pancreatitis' },
            { label: '胆管炎', value: 'cholangitis' },
            { label: '出血', value: 'bleeding' },
            { label: '穿孔', value: 'perforation' },
          ],
        },
        { key: 'occurredAt', label: '发生时间', type: 'date' },
        {
          key: 'severity',
          label: '严重程度',
          type: 'radio',
          options: [
            { label: '轻度', value: 'mild' },
            { label: '中度', value: 'moderate' },
            { label: '重度', value: 'severe' },
          ],
        },
      ],
    },
  ];
}

@Injectable()
export class TemplatesService implements OnModuleInit {
  constructor(
    @InjectModel(Template.name)
    private readonly templateModel: Model<Template>,
    @InjectModel(TemplateVersion.name)
    private readonly versionModel: Model<TemplateVersion>,
    private readonly auditService: AuditService,
  ) {}

  async onModuleInit(): Promise<void> {
    await this.seedSample();
  }

  private async seedSample(): Promise<void> {
    const count = await this.templateModel.countDocuments().exec();
    if (count > 0) {
      return;
    }
    const created = await this.templateModel.create({
      name: 'ERCP 临床研究 CRF',
      description: '示例模板：覆盖人口学资料、既往史、血常规与并发症重复分组。',
      key: 'ercp-crf-sample',
      status: 'draft',
      currentVersion: 0,
      draftSections: sampleSections(),
      createdBy: 'system',
      updatedBy: 'system',
    });
    await this.publish(
      created._id.toString(),
      {
        id: 'system',
        email: 'system@crf.local',
        name: '系统初始化',
        role: 'admin',
        mustChangePassword: false,
      },
      '示例模板初始化',
    );
  }

  private async findDocument(id: string): Promise<TemplateDocument> {
    const template = await this.templateModel.findById(id).exec();
    if (!template) {
      throw new NotFoundException('模板不存在');
    }
    return template;
  }

  private toSummary(document: TemplateDocument): TemplateSummary {
    const updatedAt = (document as unknown as { updatedAt?: Date }).updatedAt;
    const hasUnpublishedChanges =
      document.status === 'published' && Boolean(document.draftUpdatedAt);

    return {
      id: document._id.toString(),
      name: document.name,
      description: document.description,
      key: document.key,
      status: document.status,
      currentVersion: document.currentVersion,
      sectionCount: document.draftSections.length,
      fieldCount: countFields(document.draftSections),
      hasUnpublishedChanges,
      updatedAt: toIso(updatedAt),
    };
  }

  private toDetail(document: TemplateDocument): TemplateDetail {
    const createdAt = (document as unknown as { createdAt?: Date }).createdAt;
    return {
      ...this.toSummary(document),
      draftSections: document.draftSections,
      lastPublishedAt: toIso(document.lastPublishedAt),
      createdAt: toIso(createdAt),
    };
  }

  async list(): Promise<TemplateSummary[]> {
    const documents = await this.templateModel
      .find({ status: { $ne: 'archived' } })
      .sort({ updatedAt: -1 })
      .exec();
    return documents.map((document) => this.toSummary(document));
  }

  async create(
    dto: CreateTemplateDto,
    user: AuthUser,
  ): Promise<TemplateDetail> {
    const sections =
      dto.sections && dto.sections.length > 0
        ? dto.sections
        : [
            {
              key: 'basic',
              title: '基本信息',
              stageScope: ['admission'] as StageKey[],
              fields: [],
            },
          ];

    const created = await this.templateModel.create({
      name: dto.name.trim(),
      description: dto.description?.trim() ?? '',
      key: `tpl_${Date.now().toString(36)}`,
      status: 'draft',
      currentVersion: 0,
      draftSections: sections,
      createdBy: user.id,
      updatedBy: user.id,
    });
    await this.auditService.record(
      {
        action: 'template.create',
        entityType: 'template',
        entityId: created._id.toString(),
        operator: user,
      },
      [
        {
          path: 'name',
          label: '模板名称',
          oldValue: '',
          newValue: created.name,
        },
      ],
    );
    return this.toDetail(created);
  }

  async findOne(id: string): Promise<TemplateDetail> {
    return this.toDetail(await this.findDocument(id));
  }

  async update(
    id: string,
    dto: UpdateTemplateDto,
    user: AuthUser,
  ): Promise<TemplateDetail> {
    const template = await this.findDocument(id);
    if (template.status === 'archived') {
      throw new BadRequestException('模板已归档，无法编辑');
    }
    const changes: AuditFieldChange[] = [];
    const beforeName = template.name;
    const beforeDescription = template.description;
    const beforeSectionCount = template.draftSections.length;
    if (dto.name !== undefined) {
      template.name = dto.name.trim();
    }
    if (dto.description !== undefined) {
      template.description = dto.description.trim();
    }
    if (dto.sections !== undefined) {
      template.draftSections = dto.sections;
    }
    if (template.name !== beforeName) {
      changes.push({
        path: 'name',
        label: '模板名称',
        oldValue: beforeName,
        newValue: template.name,
      });
    }
    if (template.description !== beforeDescription) {
      changes.push({
        path: 'description',
        label: '模板说明',
        oldValue: beforeDescription,
        newValue: template.description,
      });
    }
    if (template.draftSections.length !== beforeSectionCount) {
      changes.push({
        path: 'sections',
        label: '分组数量',
        oldValue: beforeSectionCount,
        newValue: template.draftSections.length,
      });
    }
    template.draftUpdatedAt = new Date();
    template.updatedBy = user.id;
    await template.save();
    if (changes.length > 0) {
      await this.auditService.record(
        {
          action: 'template.update',
          entityType: 'template',
          entityId: template._id.toString(),
          operator: user,
        },
        changes,
      );
    }
    return this.toDetail(template);
  }

  async publish(
    id: string,
    user: AuthUser,
    note = '',
  ): Promise<TemplateVersionDetail> {
    const template = await this.findDocument(id);
    const fieldCount = countFields(template.draftSections);
    if (template.draftSections.length === 0 || fieldCount === 0) {
      throw new BadRequestException('模板至少需要一个分组和一个字段才能发布');
    }

    const previousVersion = template.currentVersion;
    const version = template.currentVersion + 1;
    const snapshot = JSON.parse(
      JSON.stringify(template.draftSections),
    ) as SectionSchema[];

    const created = await this.versionModel.create({
      templateId: id,
      version,
      sections: snapshot,
      publishedBy: user.id,
      note: note.trim(),
    });

    template.currentVersion = version;
    template.status = 'published';
    template.lastPublishedAt = new Date();
    template.draftUpdatedAt = null;
    template.updatedBy = user.id;
    await template.save();

    await this.auditService.record(
      {
        action: 'template.publish',
        entityType: 'template',
        entityId: template._id.toString(),
        reason: note.trim(),
        operator: user,
      },
      [
        {
          path: 'version',
          label: '模板版本',
          oldValue: previousVersion > 0 ? `v${previousVersion}` : '未发布',
          newValue: `v${version}`,
        },
      ],
    );

    return this.toVersionDetail(created);
  }

  async listVersions(id: string): Promise<TemplateVersionSummary[]> {
    await this.findDocument(id);
    const versions = await this.versionModel
      .find({ templateId: id })
      .sort({ version: -1 })
      .exec();
    return versions.map((version) => this.toVersionSummary(version));
  }

  async getVersion(id: string, version: number): Promise<TemplateVersionDetail> {
    const document = await this.versionModel
      .findOne({ templateId: id, version })
      .exec();
    if (!document) {
      throw new NotFoundException('模板版本不存在');
    }
    return this.toVersionDetail(document);
  }

  private toVersionSummary(
    document: TemplateVersionDocument,
  ): TemplateVersionSummary {
    const createdAt = (document as unknown as { createdAt?: Date }).createdAt;
    return {
      id: document._id.toString(),
      version: document.version,
      sectionCount: document.sections.length,
      fieldCount: countFields(document.sections),
      publishedAt: toIso(createdAt),
      publishedBy: document.publishedBy,
      note: document.note,
    };
  }

  private toVersionDetail(
    document: TemplateVersionDocument,
  ): TemplateVersionDetail {
    return {
      ...this.toVersionSummary(document),
      sections: document.sections,
    };
  }
}
