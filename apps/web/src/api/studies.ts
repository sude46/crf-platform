import type { StudyStatus } from '@crf/shared';
import http from './http';

export interface StudySummary {
  id: string;
  name: string;
  code: string;
  description: string;
  status: StudyStatus;
  startDate: string;
  endDate: string;
  followUpDays: number[];
  inclusionCriteria: string[];
  exclusionCriteria: string[];
  dataLocked: boolean;
  lockReason: string;
  lockedAt: string | null;
  lockedByName: string;
  subjectCount: number;
  createdAt: string | null;
  updatedAt: string | null;
}

export interface StudyPayload {
  name: string;
  code: string;
  description?: string;
  status?: StudyStatus;
  startDate?: string;
  endDate?: string;
  followUpDays?: number[];
  inclusionCriteria?: string[];
  exclusionCriteria?: string[];
}

export async function listStudies(): Promise<StudySummary[]> {
  const { data } = await http.get<StudySummary[]>('/studies');
  return data;
}

export async function createStudy(payload: StudyPayload): Promise<StudySummary> {
  const { data } = await http.post<StudySummary>('/studies', payload);
  return data;
}

export async function updateStudy(
  id: string,
  payload: Partial<StudyPayload>,
): Promise<StudySummary> {
  const { data } = await http.patch<StudySummary>(`/studies/${id}`, payload);
  return data;
}

export async function deleteStudy(id: string): Promise<void> {
  await http.delete(`/studies/${id}`);
}

export async function lockStudy(
  id: string,
  reason: string,
): Promise<StudySummary> {
  const { data } = await http.post<StudySummary>(`/studies/${id}/lock`, {
    reason,
  });
  return data;
}

export async function unlockStudy(
  id: string,
  reason: string,
): Promise<StudySummary> {
  const { data } = await http.post<StudySummary>(`/studies/${id}/unlock`, {
    reason,
  });
  return data;
}
