import type {
  FollowUpPlanItem,
  QualityFlag,
  StageKey,
  SubjectCriterionResult,
  SubjectSex,
  SubjectStatus,
} from '@crf/shared';
import http from './http';
import type { DataQueryItem } from './queries';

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
  stage: string;
  submissionId: string | null;
  status: 'empty' | 'draft' | 'submitted';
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

export interface SubjectListParams {
  keyword?: string;
  status?: SubjectStatus;
  templateId?: string;
  studyId?: string;
  page?: number;
  pageSize?: number;
}

export interface SubjectPayload {
  name: string;
  sex?: SubjectSex;
  birthDate?: string;
  phone?: string;
  status?: SubjectStatus;
  note?: string;
  studyId?: string;
  screeningDate?: string;
  enrollmentDate?: string;
  criteriaResults?: Array<{ criterionId: string; passed: boolean }>;
  screenFailureReason?: string;
  templateId: string;
}

export async function listSubjects(
  params: SubjectListParams = {},
): Promise<PaginatedSubjects> {
  const { data } = await http.get<PaginatedSubjects>('/subjects', { params });
  return data;
}

export async function createSubject(
  payload: SubjectPayload,
): Promise<SubjectDetail> {
  const { data } = await http.post<SubjectDetail>('/subjects', payload);
  return data;
}

export async function getSubject(id: string): Promise<SubjectDetail> {
  const { data } = await http.get<SubjectDetail>(`/subjects/${id}`);
  return data;
}

export async function updateSubject(
  id: string,
  payload: Partial<Omit<SubjectPayload, 'templateId'>>,
): Promise<SubjectDetail> {
  const { data } = await http.patch<SubjectDetail>(`/subjects/${id}`, payload);
  return data;
}

export async function deleteSubject(id: string): Promise<void> {
  await http.delete(`/subjects/${id}`);
}

function saveBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

export async function downloadImportTemplate(): Promise<void> {
  const response = await http.get<Blob>('/subjects/import-template', {
    responseType: 'blob',
  });
  saveBlob(response.data, '受试者导入模板.xlsx');
}

export async function exportSubjectsExcel(): Promise<void> {
  const response = await http.get<Blob>('/subjects/export', {
    responseType: 'blob',
  });
  saveBlob(response.data, '受试者列表.xlsx');
}

export interface ImportSubjectsResult {
  created: number;
  failed: Array<{ row: number; message: string }>;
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

export async function getDynamicTable(params: {
  templateId: string;
  stage: StageKey;
  studyId?: string;
}): Promise<DynamicTable> {
  const { data } = await http.get<DynamicTable>('/subjects/dynamic-table', {
    params,
  });
  return data;
}

export async function importSubjectsExcel(
  file: File,
): Promise<ImportSubjectsResult> {
  const formData = new FormData();
  formData.append('file', file);
  const { data } = await http.post<ImportSubjectsResult>(
    '/subjects/import',
    formData,
  );
  return data;
}
