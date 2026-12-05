import {
  FOLLOWUP_STAGES,
  STAGES,
  SUBJECT_SEX_LABELS,
  SUBJECT_STATUS_LABELS,
  type AuthUser,
  type FollowUpPlanItem,
  type FollowUpStage,
  type FollowUpStatus,
  type QualityFlag,
  type StageKey,
  type StudyCriterionType,
  type SubjectCriterionResult,
  type SubjectSex,
  type SubjectStatus,
  type SubmissionStatus,
} from '@crf/shared';
import { Workbook } from 'exceljs';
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
import {
  DataQueriesService,
  type DataQueryItem,
} from '../queries/data-queries.service';
import { DeviationsService } from '../deviations/deviations.service';
import { AdverseEventsService } from '../adverse-events/adverse-events.service';
import { AttachmentsService } from '../attachments/attachments.service';
import { StudiesService } from '../studies/studies.service';
import type { StudyDocument } from '../studies/study.schema';
import { TemplatesService } from '../templates/templates.service';
import { Submission } from '../submissions/submission.schema';
import {
  CreateSubjectDto,
  DynamicTableQuery,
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
  criterionResults: SubjectCriterionResult[];
  screenFailureReason: string;
  studyId: string;
  studyName: string;
  screeningDate: string;
  enrollmentDate: string;
  withdrawalDate: string;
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
  followUpPlan: FollowUpPlanItem[];
  qualityFlags: QualityFlag[];
  queries: DataQueryItem[];
  openQueryCount: number;
  studyLocked: boolean;
  studyLockReason: string;
}

export interface PaginatedSubjects {
  items: SubjectSummary[];
  total: number;
  page: number;
  pageSize: number;
}

export interface DynamicTableColumn {
  key: string;
  label: string;
  type: string;
}

export interface DynamicTableRow {
  subjectId: string;
  subjectNo: string;
  subjectName: string;
  status: SubjectStatus;
  updatedAt: string | null;
  submittedAt: string | null;
  values: Record<string, string>;
}

export interface DynamicTable {
  templateId: string;
  templateName: string;
  stage: StageKey;
  columns: DynamicTableColumn[];
  rows: DynamicTableRow[];
}

const DEFAULT_FOLLOW_UP_DAYS = [30, 90, 180];
const DAY_MS = 24 * 60 * 60 * 1000;

function toIso(value: Date | null | undefined): string | null {
  if (!value) {
    return null;
  }
  return value instanceof Date ? value.toISOString() : new Date(value).toISOString();
}

function parseDateOnly(value: string): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return null;
  }
  const date = new Date(`${value}T00:00:00`);
  return Number.isNaN(date.getTime()) ? null : date;
}

function formatDateOnly(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function startOfToday(): Date {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return today;
}

@Injectable()
export class SubjectsService {
  constructor(
    @InjectModel(Subject.name)
    private readonly subjectModel: Model<Subject>,
    @InjectModel(Submission.name)
    private readonly submissionModel: Model<Submission>,
    private readonly templatesService: TemplatesService,
    private readonly studiesService: StudiesService,
    private readonly dataQueriesService: DataQueriesService,
    private readonly deviationsService: DeviationsService,
    private readonly adverseEventsService: AdverseEventsService,
    private readonly attachmentsService: AttachmentsService,
    private readonly auditService: AuditService,
  ) {}

  /** 对比受试者字段快照，生成字段级变更用于审计。 */
  private buildSubjectChanges(
    before: Record<string, unknown>,
    after: Record<string, unknown>,
  ): AuditFieldChange[] {
    const labels: Record<string, string> = {
      name: '姓名',
      sex: '性别',
      birthDate: '出生日期',
      phone: '联系电话',
      status: '状态',
      note: '备注',
      criterionResults: '入排标准',
      screenFailureReason: '筛选失败原因',
      studyName: '研究项目',
      screeningDate: '筛选日期',
      enrollmentDate: '入组日期',
      withdrawalDate: '退出日期',
    };

    const format = (key: string, value: unknown): unknown => {
      if (key === 'sex') {
        return SUBJECT_SEX_LABELS[value as SubjectSex] ?? (value ?? '');
      }
      if (key === 'status') {
        return SUBJECT_STATUS_LABELS[value as SubjectStatus] ?? (value ?? '');
      }
      if (key === 'criterionResults') {
        if (!Array.isArray(value)) {
          return '';
        }
        return (value as SubjectCriterionResult[])
          .map((item) => `${item.text}：${item.passed ? '符合' : '不符合'}`)
          .join('；');
      }
      return value ?? '';
    };

    const changes: AuditFieldChange[] = [];
    for (const [key, label] of Object.entries(labels)) {
      const oldValue = before[key];
      const newValue = after[key];
      if (JSON.stringify(oldValue ?? '') === JSON.stringify(newValue ?? '')) {
        continue;
      }
      changes.push({
        path: key,
        label,
        oldValue: format(key, oldValue),
        newValue: format(key, newValue),
      });
    }
    return changes;
  }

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
      criterionResults: document.criterionResults ?? [],
      screenFailureReason: document.screenFailureReason ?? '',
      studyId: document.studyId ?? '',
      studyName: document.studyName ?? '',
      screeningDate: document.screeningDate ?? '',
      enrollmentDate: document.enrollmentDate ?? '',
      withdrawalDate: document.withdrawalDate ?? '',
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

  private assertDateOrder(screeningDate: string, enrollmentDate: string): void {
    const screening = parseDateOnly(screeningDate);
    const enrollment = parseDateOnly(enrollmentDate);
    if (screening && enrollment && enrollment.getTime() < screening.getTime()) {
      throw new BadRequestException('入组日期不能早于筛选日期');
    }
  }

  private parseExcelText(value: unknown): string {
    if (value === null || value === undefined) {
      return '';
    }
    if (value instanceof Date) {
      const year = value.getFullYear();
      const month = String(value.getMonth() + 1).padStart(2, '0');
      const day = String(value.getDate()).padStart(2, '0');
      return `${year}-${month}-${day}`;
    }
    if (typeof value === 'object') {
      if ('text' in value) {
        return String((value as { text: unknown }).text ?? '').trim();
      }
      if ('richText' in value) {
        const rich = (value as { richText: Array<{ text: string }> }).richText;
        return rich.map((item) => item.text).join('').trim();
      }
      return '';
    }
    return String(value).trim();
  }

  async buildImportTemplate(): Promise<Buffer> {
    const workbook = new Workbook();
    const sheet = workbook.addWorksheet('受试者导入');
    sheet.columns = [
      { header: '姓名*', key: 'name', width: 16 },
      { header: '性别（男/女）', key: 'sex', width: 14 },
      { header: '出生日期（YYYY-MM-DD）', key: 'birthDate', width: 24 },
      { header: '联系电话', key: 'phone', width: 18 },
      { header: '研究项目编号', key: 'studyCode', width: 20 },
      { header: '筛选日期（YYYY-MM-DD）', key: 'screeningDate', width: 24 },
      { header: '入组日期（YYYY-MM-DD）', key: 'enrollmentDate', width: 24 },
      { header: '表单模板名称', key: 'templateName', width: 26 },
    ];
    sheet.getRow(1).font = { bold: true };
    sheet.views = [{ state: 'frozen', ySplit: 1 }];

    const help = workbook.addWorksheet('填写说明');
    help.columns = [{ width: 90 }];
    help.addRows([
      ['1. 仅第一张工作表「受试者导入」的数据会被导入，请勿修改表头。'],
      ['2. 姓名为必填项；性别填“男”或“女”，留空默认男。'],
      ['3. 研究项目编号需与系统内项目编号一致，留空则不关联项目。'],
      ['4. 表单模板名称需为已发布模板；留空使用最新发布的模板。'],
      ['5. 日期格式为 YYYY-MM-DD；筛选日期、入组日期可留空。'],
      ['6. 单次最多导入 500 行，导入后受试者状态默认为“筛选中”。'],
    ]);
    help.getRow(1).font = { bold: true };

    const buffer = await workbook.xlsx.writeBuffer();
    return Buffer.from(buffer);
  }

  async exportToExcel(): Promise<Buffer> {
    const documents = await this.subjectModel
      .find()
      .sort({ createdAt: -1 })
      .exec();
    const workbook = new Workbook();
    const sheet = workbook.addWorksheet('受试者');
    sheet.columns = [
      { header: '受试者编号', key: 'subjectNo', width: 18 },
      { header: '姓名', key: 'name', width: 14 },
      { header: '性别', key: 'sex', width: 8 },
      { header: '出生日期', key: 'birthDate', width: 14 },
      { header: '联系电话', key: 'phone', width: 16 },
      { header: '研究项目', key: 'studyName', width: 24 },
      { header: '状态', key: 'status', width: 12 },
      { header: '筛选日期', key: 'screeningDate', width: 14 },
      { header: '入组日期', key: 'enrollmentDate', width: 14 },
      { header: '入排核对', key: 'criteria', width: 30 },
      { header: '筛选失败原因', key: 'screenFailureReason', width: 28 },
    ];
    sheet.getRow(1).font = { bold: true };
    sheet.views = [{ state: 'frozen', ySplit: 1 }];
    const studyNames = await this.resolveStudyNames(
      documents.map((document) => document.studyId),
    );
    for (const document of documents) {
      const results = document.criterionResults ?? [];
      const failed = results.filter((item) => !item.passed).length;
      sheet.addRow({
        subjectNo: document.subjectNo,
        name: document.name,
        sex: SUBJECT_SEX_LABELS[document.sex] ?? document.sex,
        birthDate: document.birthDate,
        phone: document.phone,
        studyName: studyNames.get(document.studyId) ?? document.studyName,
        status: SUBJECT_STATUS_LABELS[document.status] ?? document.status,
        screeningDate: document.screeningDate,
        enrollmentDate: document.enrollmentDate,
        criteria:
          results.length === 0
            ? '未设置'
            : failed === 0
              ? `全部符合（${results.length} 条）`
              : `不符合 ${failed} 条`,
        screenFailureReason: document.screenFailureReason,
      });
    }
    const buffer = await workbook.xlsx.writeBuffer();
    return Buffer.from(buffer);
  }

  async importFromExcel(
    buffer: Buffer,
    user: AuthUser,
  ): Promise<{
    created: number;
    failed: Array<{ row: number; message: string }>;
  }> {
    const workbook = new Workbook();
    try {
      await workbook.xlsx.load(buffer as unknown as ArrayBuffer);
    } catch {
      throw new BadRequestException('文件解析失败，请使用系统提供的模板');
    }
    const sheet = workbook.getWorksheet(1);
    if (!sheet) {
      throw new BadRequestException('未找到可导入的工作表');
    }

    const studies = await this.studiesService.list();
    const templates = await this.templatesService.list();
    const publishedTemplates = templates.filter(
      (template) => template.status === 'published',
    );
    if (publishedTemplates.length === 0) {
      throw new BadRequestException('暂无已发布模板，请先发布表单模板');
    }

    const headerRow = sheet.getRow(1);
    const headers: string[] = [];
    headerRow.eachCell((cell, column) => {
      headers[column] = this.parseExcelText(cell.value);
    });
    const findColumn = (keyword: string): number => {
      for (let column = 1; column < headers.length; column += 1) {
        if (headers[column]?.includes(keyword)) {
          return column;
        }
      }
      return -1;
    };

    const nameColumn = findColumn('姓名');
    if (nameColumn < 0) {
      throw new BadRequestException('模板缺少“姓名”列');
    }
    const sexColumn = findColumn('性别');
    const birthColumn = findColumn('出生日期');
    const phoneColumn = findColumn('联系电话');
    const studyColumn = findColumn('研究项目编号');
    const screeningColumn = findColumn('筛选日期');
    const enrollmentColumn = findColumn('入组日期');
    const templateColumn = findColumn('表单模板名称');

    const read = (rowNumber: number, column: number): string =>
      column >= 0
        ? this.parseExcelText(sheet.getRow(rowNumber).getCell(column).value)
        : '';

    let created = 0;
    const failed: Array<{ row: number; message: string }> = [];
    const maxRow = Math.min(sheet.rowCount, 501);
    for (let rowNumber = 2; rowNumber <= maxRow; rowNumber += 1) {
      const name = read(rowNumber, nameColumn);
      if (!name) {
        continue;
      }
      try {
        const sexText = read(rowNumber, sexColumn);
        const sex = sexText === '女' ? 'female' : 'male';
        const studyCode = read(rowNumber, studyColumn);
        const study = studyCode
          ? studies.find(
              (item) => item.code.toLowerCase() === studyCode.toLowerCase(),
            )
          : null;
        if (studyCode && !study) {
          throw new BadRequestException(`研究项目编号不存在：${studyCode}`);
        }
        const templateName = read(rowNumber, templateColumn);
        const template = templateName
          ? publishedTemplates.find((item) => item.name === templateName)
          : publishedTemplates[0];
        if (!template) {
          throw new BadRequestException(`未找到已发布模板：${templateName}`);
        }
        const birthDate = read(rowNumber, birthColumn);
        const screeningDate = read(rowNumber, screeningColumn);
        const enrollmentDate = read(rowNumber, enrollmentColumn);
        for (const [label, value] of [
          ['出生日期', birthDate],
          ['筛选日期', screeningDate],
          ['入组日期', enrollmentDate],
        ] as const) {
          if (value && !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
            throw new BadRequestException(`${label}格式应为 YYYY-MM-DD`);
          }
        }
        await this.create(
          {
            name,
            sex,
            birthDate,
            phone: read(rowNumber, phoneColumn),
            status: 'screening',
            note: '',
            studyId: study?.id ?? '',
            screeningDate,
            enrollmentDate,
            templateId: template.id,
          },
          user,
        );
        created += 1;
      } catch (error) {
        failed.push({
          row: rowNumber,
          message:
            error instanceof Error ? error.message : '导入失败',
        });
      }
    }
    return { created, failed };
  }

  /** 按研究项目当前入排标准生成受试者判定快照，未提交的条目沿用历史或视为通过。 */
  private buildCriteriaResults(
    study: StudyDocument | null,
    provided?: Array<{ criterionId: string; passed: boolean }>,
    previous: SubjectCriterionResult[] = [],
  ): SubjectCriterionResult[] {
    if (!study) {
      return [];
    }
    const providedMap = new Map(
      (provided ?? []).map((item) => [item.criterionId, item.passed]),
    );
    const previousMap = new Map(
      previous.map((item) => [item.criterionId, item.passed]),
    );
    const results: SubjectCriterionResult[] = [];

    const append = (type: StudyCriterionType, texts: string[]): void => {
      texts.forEach((text, index) => {
        const criterionId = `${type}-${index}`;
        const passed = providedMap.has(criterionId)
          ? Boolean(providedMap.get(criterionId))
          : previousMap.get(criterionId) ?? true;
        results.push({ criterionId, type, text, passed });
      });
    };

    append('inclusion', study.inclusionCriteria ?? []);
    append('exclusion', study.exclusionCriteria ?? []);
    return results;
  }

  private assertScreeningReason(
    status: SubjectStatus,
    reason: string,
  ): void {
    if (status === 'screen_failed' && !reason.trim()) {
      throw new BadRequestException('筛选失败时必须填写筛选失败原因');
    }
  }

  async create(dto: CreateSubjectDto, user: AuthUser): Promise<SubjectDetail> {
    const userId = user.id;
    const template = await this.templatesService.findOne(dto.templateId).catch(() => null);
    if (!template) {
      throw new BadRequestException('所选表单模板不存在');
    }
    if (template.status !== 'published' || template.currentVersion < 1) {
      throw new BadRequestException('该模板尚未发布，请先发布模板版本');
    }

    let study: StudyDocument | null = null;
    if (dto.studyId) {
      study = await this.studiesService
        .findDocument(dto.studyId)
        .catch(() => null);
      if (!study) {
        throw new BadRequestException('研究项目不存在');
      }
      await this.studiesService.assertUnlocked(study._id.toString());
    }

    const screeningDate = dto.screeningDate ?? '';
    const enrollmentDate = dto.enrollmentDate ?? '';
    this.assertDateOrder(screeningDate, enrollmentDate);

    const criterionResults = this.buildCriteriaResults(
      study,
      dto.criteriaResults,
    );
    let status = dto.status ?? 'screening';
    if (criterionResults.some((item) => !item.passed)) {
      status = 'screen_failed';
    }
    const screenFailureReason = (dto.screenFailureReason ?? '').trim();
    this.assertScreeningReason(status, screenFailureReason);

    const created = await this.subjectModel.create({
      subjectNo: await this.generateSubjectNo(),
      name: dto.name.trim(),
      sex: dto.sex ?? 'male',
      birthDate: dto.birthDate ?? '',
      phone: dto.phone?.trim() ?? '',
      status,
      note: dto.note?.trim() ?? '',
      criterionResults,
      screenFailureReason,
      studyId: study ? study._id.toString() : '',
      studyName: study ? study.name : '',
      screeningDate,
      enrollmentDate,
      withdrawalDate: '',
      templateId: template.id,
      templateName: template.name,
      templateVersion: template.currentVersion,
      createdBy: userId,
      updatedBy: userId,
    });

    await this.auditService.record(
      {
        action: 'subject.create',
        entityType: 'subject',
        entityId: created._id.toString(),
        subjectId: created._id.toString(),
        subjectNo: created.subjectNo,
        operator: user,
      },
      [
        {
          path: 'subjectNo',
          label: '受试者编号',
          oldValue: '',
          newValue: created.subjectNo,
        },
      ],
    );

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
    if (query.studyId) {
      filter.studyId = query.studyId;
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

    const studyNames = await this.resolveStudyNames(
      documents.map((document) => document.studyId),
    );

    return {
      items: documents.map((document) => {
        const summary = this.toSummary(document);
        const currentName = studyNames.get(document.studyId);
        if (currentName) {
          summary.studyName = currentName;
        }
        return summary;
      }),
      total,
      page,
      pageSize,
    };
  }

  /** 读取研究项目当前名称，避免历史快照中的旧名称继续显示。 */
  private async resolveStudyNames(
    studyIds: Array<string | null | undefined>,
  ): Promise<Map<string, string>> {
    const uniqueIds = [
      ...new Set(studyIds.filter((id): id is string => Boolean(id))),
    ];
    const names = new Map<string, string>();
    await Promise.all(
      uniqueIds.map(async (studyId) => {
        try {
          const study = await this.studiesService.findOne(studyId);
          names.set(studyId, study.name);
        } catch {
          // 研究项目已删除时保留受试者原有快照
        }
      }),
    );
    return names;
  }

  /** 按模板阶段生成动态列，返回该阶段各受试者的提交值。 */
  async dynamicTable(query: DynamicTableQuery): Promise<DynamicTable> {
    const template = await this.templatesService.findOne(query.templateId);
    if (template.currentVersion < 1) {
      throw new BadRequestException('该模板尚未发布，无法生成动态列');
    }
    const version = await this.templatesService.getVersion(
      query.templateId,
      template.currentVersion,
    );
    const sections = version.sections.filter(
      (section) =>
        section.stageScope.includes(query.stage) && !section.repeatable,
    );
    const columns: DynamicTableColumn[] = sections.flatMap((section) =>
      section.fields
        .filter((field) => !field.archived && field.type !== 'group')
        .map((field) => ({
          key: `${section.key}.${field.key}`,
          label: `${section.title} · ${field.label}`,
          type: field.type,
        })),
    );

    const subjectFilter: Record<string, unknown> = {};
    if (query.studyId) {
      subjectFilter.studyId = query.studyId;
    }
    const subjectDocs = (await this.subjectModel
      .find(subjectFilter)
      .select('subjectNo name status')
      .lean()
      .exec()) as unknown as Array<{
      _id: unknown;
      subjectNo?: string;
      name?: string;
      status?: SubjectStatus;
    }>;
    const subjectMap = new Map(
      subjectDocs.map((document) => [String(document._id), document]),
    );

    if (subjectMap.size === 0) {
      return {
        templateId: query.templateId,
        templateName: template.name,
        stage: query.stage,
        columns,
        rows: [],
      };
    }

    const submissions = (await this.submissionModel
      .find({
        templateId: query.templateId,
        stage: query.stage,
        subjectId: { $in: [...subjectMap.keys()] },
      })
      .sort({ updatedAt: -1 })
      .limit(1000)
      .lean()
      .exec()) as unknown as Array<{
      subjectId: string;
      data?: Record<string, unknown>;
      updatedAt?: Date;
      submittedAt?: Date | null;
    }>;

    const latestBySubject = new Map<
      string,
      (typeof submissions)[number]
    >();
    for (const submission of submissions) {
      if (!latestBySubject.has(submission.subjectId)) {
        latestBySubject.set(submission.subjectId, submission);
      }
    }

    const rows: DynamicTableRow[] = subjectDocs.map((subject) => {
      const subjectId = String(subject._id);
      const submission = latestBySubject.get(subjectId);
      const values: Record<string, string> = {};
      for (const column of columns) {
        const [sectionKey, fieldKey] = column.key.split('.');
        const sectionData = submission?.data?.[sectionKey];
        const raw =
          sectionData &&
          typeof sectionData === 'object' &&
          !Array.isArray(sectionData)
            ? (sectionData as Record<string, unknown>)[fieldKey]
            : undefined;
        values[column.key] = this.formatDynamicValue(raw);
      }
      return {
        subjectId,
        subjectNo: subject.subjectNo ?? '',
        subjectName: subject.name ?? '',
        status: subject.status ?? 'screening',
        updatedAt: toIso(submission?.updatedAt ?? null),
        submittedAt: toIso(submission?.submittedAt ?? null),
        values,
      };
    });

    return {
      templateId: query.templateId,
      templateName: template.name,
      stage: query.stage,
      columns,
      rows,
    };
  }

  private formatDynamicValue(value: unknown): string {
    if (value === null || value === undefined || value === '') {
      return '';
    }
    if (Array.isArray(value)) {
      return value
        .map((item) => this.formatDynamicValue(item))
        .filter(Boolean)
        .join('、');
    }
    if (typeof value === 'object') {
      if ('label' in value) {
        return String((value as { label: unknown }).label ?? '');
      }
      return JSON.stringify(value);
    }
    return String(value);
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

  private buildFollowUpPlan(
    document: SubjectDocument,
    progress: SubjectStageProgress[],
    followUpDays: number[],
  ): FollowUpPlanItem[] {
    const enrollment = parseDateOnly(document.enrollmentDate ?? '');
    const today = startOfToday();

    return FOLLOWUP_STAGES.map((stage: FollowUpStage, index: number) => {
      const offsetDays = followUpDays[index] ?? DEFAULT_FOLLOW_UP_DAYS[index];
      const progressItem = progress.find((item) => item.stage === stage);
      const actualSubmittedAt = progressItem?.submittedAt ?? null;
      const planned = enrollment
        ? new Date(enrollment.getTime() + offsetDays * DAY_MS)
        : null;

      let status: FollowUpStatus = 'pending';
      if (actualSubmittedAt) {
        status = 'submitted';
      } else if (planned) {
        const diffDays = Math.floor((planned.getTime() - today.getTime()) / DAY_MS);
        if (diffDays < 0) {
          status = 'overdue';
        } else if (diffDays <= 7) {
          status = 'due';
        }
      }

      return {
        stage,
        offsetDays,
        plannedDate: planned ? formatDateOnly(planned) : null,
        actualSubmittedAt,
        status,
      };
    });
  }

  private buildQualityFlags(
    document: SubjectDocument,
    followUpPlan: FollowUpPlanItem[],
    queries: DataQueryItem[],
  ): QualityFlag[] {
    const flags: QualityFlag[] = [];
    const today = startOfToday();
    const screening = parseDateOnly(document.screeningDate ?? '');
    const enrollment = parseDateOnly(document.enrollmentDate ?? '');

    if (document.status === 'screening' && screening) {
      const days = Math.floor((today.getTime() - screening.getTime()) / DAY_MS);
      if (days > 30) {
        flags.push({
          code: 'screening_overdue',
          level: 'warning',
          message: `筛选期已持续 ${days} 天，请确认是否入组或退出。`,
        });
      }
    }

    if (document.status === 'enrolled' && !enrollment) {
      flags.push({
        code: 'enrollment_date_missing',
        level: 'warning',
        message: '受试者已入组，但尚未填写入组日期。',
      });
    }

    if (screening && enrollment && enrollment.getTime() < screening.getTime()) {
      flags.push({
        code: 'enrollment_before_screening',
        level: 'danger',
        message: '入组日期早于筛选日期，请核对日期。',
      });
    }

    const overdueCount = followUpPlan.filter(
      (item) => item.status === 'overdue',
    ).length;
    if (overdueCount > 0) {
      flags.push({
        code: 'followup_overdue',
        level: 'warning',
        message: `有 ${overdueCount} 个随访计划已逾期未提交。`,
      });
    }

    const openCount = queries.filter((item) => item.status === 'open').length;
    if (openCount > 0) {
      flags.push({
        code: 'open_queries',
        level: 'warning',
        message: `有 ${openCount} 条数据质疑待处理。`,
      });
    }

    return flags;
  }

  private async toDetail(document: SubjectDocument): Promise<SubjectDetail> {
    const subjectId = document._id.toString();
    const [stages, queries, study] = await Promise.all([
      this.buildProgress(subjectId),
      this.dataQueriesService.list({ subjectId }),
      document.studyId
        ? this.studiesService.findDocument(document.studyId).catch(() => null)
        : Promise.resolve(null),
    ]);

    const followUpDays =
      study?.followUpDays && study.followUpDays.length > 0
        ? study.followUpDays
        : DEFAULT_FOLLOW_UP_DAYS;
    const followUpPlan = this.buildFollowUpPlan(document, stages, followUpDays);
    const qualityFlags = this.buildQualityFlags(document, followUpPlan, queries);
    const summary = this.toSummary(document);
    if (study?.name) {
      summary.studyName = study.name;
    }

    return {
      ...summary,
      stages,
      followUpPlan,
      qualityFlags,
      queries,
      openQueryCount: queries.filter((item) => item.status === 'open').length,
      studyLocked: Boolean(study?.dataLocked),
      studyLockReason: study?.lockReason ?? '',
    };
  }

  async findOne(id: string): Promise<SubjectDetail> {
    return this.toDetail(await this.findDocument(id));
  }

  async update(
    id: string,
    dto: UpdateSubjectDto,
    user: AuthUser,
  ): Promise<SubjectDetail> {
    const subject = await this.findDocument(id);
    await this.studiesService.assertUnlocked(subject.studyId);
    const previousStudyId = subject.studyId;
    const before = {
      name: subject.name,
      sex: subject.sex,
      birthDate: subject.birthDate,
      phone: subject.phone,
      status: subject.status,
      note: subject.note,
      criterionResults: subject.criterionResults ?? [],
      screenFailureReason: subject.screenFailureReason ?? '',
      studyName: subject.studyName,
      screeningDate: subject.screeningDate,
      enrollmentDate: subject.enrollmentDate,
      withdrawalDate: subject.withdrawalDate,
    };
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
    let study: StudyDocument | null = null;
    let studyChanged = false;
    if (dto.studyId !== undefined) {
      if (!dto.studyId) {
        subject.studyId = '';
        subject.studyName = '';
        studyChanged = Boolean(previousStudyId);
      } else {
        study = await this.studiesService
          .findDocument(dto.studyId)
          .catch(() => null);
        if (!study) {
          throw new BadRequestException('研究项目不存在');
        }
        studyChanged = study._id.toString() !== previousStudyId;
        subject.studyId = study._id.toString();
        subject.studyName = study.name;
        await this.studiesService.assertUnlocked(subject.studyId);
      }
    } else if (dto.criteriaResults !== undefined && subject.studyId) {
      study = await this.studiesService
        .findDocument(subject.studyId)
        .catch(() => null);
    }
    if (dto.studyId !== undefined || dto.criteriaResults !== undefined) {
      subject.criterionResults = this.buildCriteriaResults(
        study,
        dto.criteriaResults,
        studyChanged ? [] : subject.criterionResults ?? [],
      );
    }
    if (dto.screenFailureReason !== undefined) {
      subject.screenFailureReason = dto.screenFailureReason.trim();
    }
    if ((subject.criterionResults ?? []).some((item) => !item.passed)) {
      subject.status = 'screen_failed';
    }
    this.assertScreeningReason(
      subject.status,
      subject.screenFailureReason ?? '',
    );
    if (dto.screeningDate !== undefined) {
      subject.screeningDate = dto.screeningDate;
    }
    if (dto.enrollmentDate !== undefined) {
      subject.enrollmentDate = dto.enrollmentDate;
    }
    if (dto.withdrawalDate !== undefined) {
      subject.withdrawalDate = dto.withdrawalDate;
    }
    this.assertDateOrder(
      subject.screeningDate ?? '',
      subject.enrollmentDate ?? '',
    );
    subject.updatedBy = user.id;
    await subject.save();
    const after = {
      name: subject.name,
      sex: subject.sex,
      birthDate: subject.birthDate,
      phone: subject.phone,
      status: subject.status,
      note: subject.note,
      criterionResults: subject.criterionResults ?? [],
      screenFailureReason: subject.screenFailureReason ?? '',
      studyName: subject.studyName,
      screeningDate: subject.screeningDate,
      enrollmentDate: subject.enrollmentDate,
      withdrawalDate: subject.withdrawalDate,
    };
    const changes = this.buildSubjectChanges(before, after);
    if (changes.length > 0) {
      await this.auditService.record(
        {
          action: 'subject.update',
          entityType: 'subject',
          entityId: subject._id.toString(),
          subjectId: subject._id.toString(),
          subjectNo: subject.subjectNo,
          operator: user,
        },
        changes,
      );
    }
    return this.toDetail(subject);
  }

  async remove(id: string, user: AuthUser): Promise<void> {
    const subject = await this.findDocument(id);
    await this.studiesService.assertUnlocked(subject.studyId);
    await this.auditService.record(
      {
        action: 'subject.delete',
        entityType: 'subject',
        entityId: subject._id.toString(),
        subjectId: subject._id.toString(),
        subjectNo: subject.subjectNo,
        operator: user,
      },
      [
        {
          path: 'subjectNo',
          label: '受试者编号',
          oldValue: subject.subjectNo,
          newValue: '',
        },
      ],
    );
    await Promise.all([
      this.submissionModel.deleteMany({ subjectId: id }).exec(),
      this.dataQueriesService.removeBySubject(id),
      this.deviationsService.removeBySubject(id),
      this.adverseEventsService.removeBySubject(id),
      this.attachmentsService.removeBySubject(id),
    ]);
    await subject.deleteOne();
  }
}
