import type { DataQueryStatus, StageKey } from '@crf/shared';
import http from './http';

export interface DataQueryItem {
  id: string;
  subjectId: string;
  subjectNo: string;
  subjectName: string;
  submissionId: string;
  stage: StageKey;
  fieldKey: string;
  fieldLabel: string;
  message: string;
  status: DataQueryStatus;
  resolution: string;
  createdBy: string;
  createdByName: string;
  createdAt: string | null;
  resolvedBy: string;
  resolvedByName: string;
  resolvedAt: string | null;
}

export interface DataQueryListParams {
  subjectId?: string;
  stage?: StageKey;
  status?: DataQueryStatus;
}

export async function listDataQueries(
  params: DataQueryListParams = {},
): Promise<DataQueryItem[]> {
  const { data } = await http.get<DataQueryItem[]>('/queries', { params });
  return data;
}

export interface DataQuerySummary {
  openCount: number;
  total: number;
}

export async function getDataQuerySummary(): Promise<DataQuerySummary> {
  const { data } = await http.get<DataQuerySummary>('/queries/summary');
  return data;
}

export async function createDataQuery(payload: {
  subjectId: string;
  stage: StageKey;
  fieldKey?: string;
  fieldLabel?: string;
  message: string;
}): Promise<DataQueryItem> {
  const { data } = await http.post<DataQueryItem>('/queries', payload);
  return data;
}

export async function resolveDataQuery(
  id: string,
  resolution: string,
): Promise<DataQueryItem> {
  const { data } = await http.post<DataQueryItem>(`/queries/${id}/resolve`, {
    resolution,
  });
  return data;
}

export async function reopenDataQuery(id: string): Promise<DataQueryItem> {
  const { data } = await http.post<DataQueryItem>(`/queries/${id}/reopen`);
  return data;
}
