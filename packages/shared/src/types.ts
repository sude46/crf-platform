export const STAGES = [
  'admission',
  'preop',
  'intraop',
  'postop',
  'followup1',
  'followup2',
  'followup3',
] as const;

export type StageKey = (typeof STAGES)[number];

export const STAGE_LABELS: Record<StageKey, string> = {
  admission: '入院',
  preop: '术前',
  intraop: '术中',
  postop: '术后',
  followup1: '随访1',
  followup2: '随访2',
  followup3: '随访3',
};

export const USER_ROLES = ['admin', 'designer', 'recorder', 'viewer'] as const;

export type UserRole = (typeof USER_ROLES)[number];

export const USER_ROLE_LABELS: Record<UserRole, string> = {
  admin: '管理员',
  designer: '表单设计者',
  recorder: '录入员',
  viewer: '只读用户',
};

export interface AuthUser {
  id: string;
  email: string;
  name: string;
  role: UserRole;
  mustChangePassword: boolean;
}

export type FieldType =
  | 'text'
  | 'textarea'
  | 'number'
  | 'date'
  | 'datetime'
  | 'radio'
  | 'checkbox'
  | 'select'
  | 'group'
  | 'repeatGroup'
  | 'file'
  | 'computed'
  | 'static';

export interface FieldOption {
  value: string | number | boolean;
  label: string;
}

export interface FieldValidators {
  min?: number;
  max?: number;
  minLength?: number;
  maxLength?: number;
  regex?: string;
}

/**
 * 规则表达式采用 JSON Logic 结构，例如：
 * { "==": [{ "var": "demographics.sex" }, 2] }
 */
export type RuleExpression = unknown;

export interface FieldSchema {
  /** 字段唯一标识，发布后禁止复用 */
  key: string;
  label: string;
  type: FieldType;
  required?: boolean;
  options?: FieldOption[];
  unit?: string;
  defaultValue?: unknown;
  placeholder?: string;
  help?: string;
  validators?: FieldValidators;
  /** 条件显隐 */
  visibleWhen?: RuleExpression;
  /** 条件必填 */
  requiredWhen?: RuleExpression;
  /** 计算字段表达式 */
  computed?: RuleExpression;
  /** 字典编码，选项从字典加载 */
  dictionary?: string;
  /** 分组字段的子字段 */
  fields?: FieldSchema[];
  /** 归档字段不再渲染，但历史数据仍可读 */
  archived?: boolean;
}

export interface SectionSchema {
  key: string;
  title: string;
  description?: string;
  /** 该模块在哪些阶段出现 */
  stageScope: StageKey[];
  /** 可重复分组，如并发症、影像检查 */
  repeatable?: boolean;
  fields: FieldSchema[];
}

export type TemplateStatus = 'draft' | 'published' | 'archived';

export interface TemplateSchema {
  key: string;
  name: string;
  version: number;
  status: TemplateStatus;
  description?: string;
  sections: SectionSchema[];
}

export type SubmissionStatus = 'draft' | 'submitted';

export const SUBJECT_STATUSES = [
  'screening',
  'enrolled',
  'completed',
  'withdrawn',
  'screen_failed',
] as const;

export type SubjectStatus = (typeof SUBJECT_STATUSES)[number];

export const SUBJECT_STATUS_LABELS: Record<SubjectStatus, string> = {
  screening: '筛选中',
  enrolled: '已入组',
  completed: '已完成',
  withdrawn: '已退出',
  screen_failed: '筛选失败',
};

export const STUDY_CRITERION_TYPES = ['inclusion', 'exclusion'] as const;

export type StudyCriterionType = (typeof STUDY_CRITERION_TYPES)[number];

export const STUDY_CRITERION_TYPE_LABELS: Record<StudyCriterionType, string> = {
  inclusion: '入选标准',
  exclusion: '排除标准',
};

/** 受试者入排标准的判定快照，标准文案变化后历史记录仍可追溯。 */
export interface SubjectCriterionResult {
  criterionId: string;
  type: StudyCriterionType;
  text: string;
  passed: boolean;
}

export const DEVIATION_TYPES = [
  'visit_window',
  'missing_visit',
  'prohibited_medication',
  'consent',
  'procedure',
  'other',
] as const;

export type DeviationType = (typeof DEVIATION_TYPES)[number];

export const DEVIATION_TYPE_LABELS: Record<DeviationType, string> = {
  visit_window: '访视超窗',
  missing_visit: '漏做访视或检查',
  prohibited_medication: '违禁用药',
  consent: '知情同意问题',
  procedure: '方案流程偏离',
  other: '其他偏离',
};

export const DEVIATION_STATUSES = ['open', 'handled'] as const;

export type DeviationStatus = (typeof DEVIATION_STATUSES)[number];

export const DEVIATION_STATUS_LABELS: Record<DeviationStatus, string> = {
  open: '待处理',
  handled: '已处理',
};

export interface DeviationItem {
  id: string;
  subjectId: string;
  subjectNo: string;
  subjectName: string;
  studyId: string;
  type: DeviationType;
  occurredAt: string;
  description: string;
  action: string;
  status: DeviationStatus;
  handleNote: string;
  handledAt: string | null;
  handledByName: string;
  createdByName: string;
  createdAt: string | null;
  updatedAt: string | null;
}

export const AE_SEVERITIES = ['mild', 'moderate', 'severe'] as const;

export type AeSeverity = (typeof AE_SEVERITIES)[number];

export const AE_SEVERITY_LABELS: Record<AeSeverity, string> = {
  mild: '轻度',
  moderate: '中度',
  severe: '重度',
};

export const AE_RELATIONS = [
  'unrelated',
  'unlikely',
  'possible',
  'probable',
  'definite',
] as const;

export type AeRelation = (typeof AE_RELATIONS)[number];

export const AE_RELATION_LABELS: Record<AeRelation, string> = {
  unrelated: '无关',
  unlikely: '不太可能',
  possible: '可能',
  probable: '很可能',
  definite: '肯定',
};

export const AE_OUTCOMES = [
  'ongoing',
  'recovered',
  'recovered_with_sequelae',
  'died',
  'unknown',
] as const;

export type AeOutcome = (typeof AE_OUTCOMES)[number];

export const AE_OUTCOME_LABELS: Record<AeOutcome, string> = {
  ongoing: '持续中',
  recovered: '已痊愈',
  recovered_with_sequelae: '痊愈有后遗症',
  died: '死亡',
  unknown: '未知',
};

export const AE_REPORT_STATUSES = ['not_reported', 'reported', 'closed'] as const;

export type AeReportStatus = (typeof AE_REPORT_STATUSES)[number];

export const AE_REPORT_STATUS_LABELS: Record<AeReportStatus, string> = {
  not_reported: '未上报',
  reported: '已上报',
  closed: '已关闭',
};

export interface AdverseEventItem {
  id: string;
  subjectId: string;
  subjectNo: string;
  subjectName: string;
  studyId: string;
  term: string;
  startDate: string;
  endDate: string;
  severity: AeSeverity;
  serious: boolean;
  relation: AeRelation;
  treatment: string;
  outcome: AeOutcome;
  reportStatus: AeReportStatus;
  reportNote: string;
  createdByName: string;
  createdAt: string | null;
  updatedAt: string | null;
}

export const SUBJECT_SEXES = ['male', 'female'] as const;

export type SubjectSex = (typeof SUBJECT_SEXES)[number];

export const SUBJECT_SEX_LABELS: Record<SubjectSex, string> = {
  male: '男',
  female: '女',
};

export interface FlatField {
  path: string;
  label: string;
  type: FieldType;
  sectionKey: string;
  sectionTitle: string;
  unit?: string;
  options?: FieldOption[];
  archived?: boolean;
}

export interface FieldError {
  path: string;
  label: string;
  message: string;
}

export const STUDY_STATUSES = ['draft', 'active', 'completed', 'archived'] as const;

export type StudyStatus = (typeof STUDY_STATUSES)[number];

export const STUDY_STATUS_LABELS: Record<StudyStatus, string> = {
  draft: '筹备中',
  active: '进行中',
  completed: '已完成',
  archived: '已归档',
};

export const FOLLOWUP_STAGES = ['followup1', 'followup2', 'followup3'] as const;

export type FollowUpStage = (typeof FOLLOWUP_STAGES)[number];

export type FollowUpStatus = 'pending' | 'due' | 'overdue' | 'submitted';

export const FOLLOW_UP_STATUS_LABELS: Record<FollowUpStatus, string> = {
  pending: '未到期',
  due: '临近',
  overdue: '已逾期',
  submitted: '已提交',
};

export interface FollowUpPlanItem {
  stage: FollowUpStage;
  offsetDays: number;
  plannedDate: string | null;
  actualSubmittedAt: string | null;
  status: FollowUpStatus;
}

export type DataQueryStatus = 'open' | 'resolved';

export const DATA_QUERY_STATUSES = ['open', 'resolved'] as const;

export const DATA_QUERY_STATUS_LABELS: Record<DataQueryStatus, string> = {
  open: '待处理',
  resolved: '已解决',
};

export interface QualityFlag {
  code: string;
  level: 'info' | 'warning' | 'danger';
  message: string;
}

export type AuditAction =
  | 'subject.create'
  | 'subject.update'
  | 'subject.delete'
  | 'submission.create'
  | 'submission.update'
  | 'submission.submit'
  | 'submission.reopen'
  | 'query.create'
  | 'query.resolve'
  | 'query.reopen'
  | 'deviation.create'
  | 'deviation.update'
  | 'deviation.resolve'
  | 'deviation.delete'
  | 'ae.create'
  | 'ae.update'
  | 'ae.delete'
  | 'study.create'
  | 'study.update'
  | 'study.delete'
  | 'study.lock'
  | 'study.unlock'
  | 'template.create'
  | 'template.update'
  | 'template.publish'
  | 'user.create'
  | 'user.update'
  | 'user.login'
  | 'user.logout';

export type AuditEntityType =
  | 'subject'
  | 'submission'
  | 'query'
  | 'deviation'
  | 'adverse_event'
  | 'study'
  | 'template'
  | 'user';

export const AUDIT_ACTION_LABELS: Record<AuditAction, string> = {
  'subject.create': '创建受试者',
  'subject.update': '更新受试者',
  'subject.delete': '删除受试者',
  'submission.create': '保存录入草稿',
  'submission.update': '修改录入草稿',
  'submission.submit': '提交阶段数据',
  'submission.reopen': '撤回提交',
  'query.create': '发起数据质疑',
  'query.resolve': '解决数据质疑',
  'query.reopen': '重新打开质疑',
  'deviation.create': '登记方案偏离',
  'deviation.update': '更新方案偏离',
  'deviation.resolve': '处理方案偏离',
  'deviation.delete': '删除方案偏离',
  'ae.create': '登记不良事件',
  'ae.update': '更新不良事件',
  'ae.delete': '删除不良事件',
  'study.create': '创建研究项目',
  'study.update': '更新研究项目',
  'study.delete': '删除研究项目',
  'study.lock': '锁定项目数据',
  'study.unlock': '解锁项目数据',
  'template.create': '创建表单模板',
  'template.update': '保存模板草稿',
  'template.publish': '发布模板版本',
  'user.create': '创建账号',
  'user.update': '更新账号',
  'user.login': '登录系统',
  'user.logout': '退出登录',
};

export interface AuditLogItem {
  id: string;
  action: AuditAction;
  entityType: AuditEntityType;
  entityId: string;
  subjectId: string;
  subjectNo: string;
  stage: string;
  fieldPath: string;
  fieldLabel: string;
  oldValue: string;
  newValue: string;
  reason: string;
  operatorId: string;
  operatorName: string;
  operatorRole: string;
  createdAt: string | null;
}

export interface PaginatedAuditLogs {
  items: AuditLogItem[];
  total: number;
  page: number;
  pageSize: number;
}

export interface AuditLogListParams {
  subjectId?: string;
  stage?: string;
  action?: AuditAction;
  entityType?: AuditEntityType;
  page?: number;
  pageSize?: number;
}

export interface UserAccount {
  id: string;
  email: string;
  name: string;
  role: UserRole;
  active: boolean;
  createdAt: string | null;
  updatedAt: string | null;
}
