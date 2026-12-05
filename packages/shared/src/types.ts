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
] as const;

export type SubjectStatus = (typeof SUBJECT_STATUSES)[number];

export const SUBJECT_STATUS_LABELS: Record<SubjectStatus, string> = {
  screening: '筛选中',
  enrolled: '已入组',
  completed: '已完成',
  withdrawn: '已退出',
};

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
  | 'study.create'
  | 'study.update'
  | 'study.delete'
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
  'study.create': '创建研究项目',
  'study.update': '更新研究项目',
  'study.delete': '删除研究项目',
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
