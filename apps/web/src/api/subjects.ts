import type {
  FollowUpPlanItem,
  QualityFlag,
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
