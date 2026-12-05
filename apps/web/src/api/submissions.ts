import type {
  SectionSchema,
  StageKey,
  SubmissionStatus,
} from '@crf/shared';
import http from './http';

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

export interface SubmissionListParams {
  subjectId?: string;
  templateId?: string;
  stage?: StageKey;
  status?: SubmissionStatus;
  keyword?: string;
  page?: number;
  pageSize?: number;
}

export async function listSubmissions(
  params: SubmissionListParams = {},
): Promise<PaginatedSubmissions> {
  const { data } = await http.get<PaginatedSubmissions>('/submissions', {
    params,
  });
  return data;
}

export async function fetchEntry(
  subjectId: string,
  stage: StageKey,
): Promise<EntryResult> {
  const { data } = await http.get<EntryResult>('/submissions/entry', {
    params: { subjectId, stage },
  });
  return data;
}

export async function saveSubmission(payload: {
  subjectId: string;
  stage: StageKey;
  data: Record<string, unknown>;
}): Promise<SubmissionDetail> {
  const { data } = await http.put<SubmissionDetail>('/submissions', payload);
  return data;
}

export async function updateSubmission(
  id: string,
  data: Record<string, unknown>,
): Promise<SubmissionDetail> {
  const { data: result } = await http.patch<SubmissionDetail>(
    `/submissions/${id}`,
    { data },
  );
  return result;
}

export async function submitSubmission(
  id: string,
  password: string,
): Promise<SubmissionDetail> {
  const { data } = await http.post<SubmissionDetail>(
    `/submissions/${id}/submit`,
    { password },
  );
  return data;
}

export async function reopenSubmission(
  id: string,
  reason: string,
): Promise<SubmissionDetail> {
  const { data } = await http.post<SubmissionDetail>(
    `/submissions/${id}/reopen`,
    { reason },
  );
  return data;
}

export async function downloadSubmissionsCsv(params: {
  templateId: string;
  stage?: StageKey;
  status?: SubmissionStatus;
}): Promise<Blob> {
  const response = await http.get('/submissions/export', {
    params,
    responseType: 'blob',
  });
  return response.data as Blob;
}
