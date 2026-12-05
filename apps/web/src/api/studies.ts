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
