import type { DeviationItem, DeviationType } from '@crf/shared';
import http from './http';

export interface DeviationPayload {
  subjectId: string;
  type: DeviationType;
  occurredAt?: string;
  description: string;
  action?: string;
}

export async function listDeviations(subjectId: string): Promise<DeviationItem[]> {
  const { data } = await http.get<DeviationItem[]>('/deviations', {
    params: { subjectId },
  });
  return data;
}

export async function createDeviation(
  payload: DeviationPayload,
): Promise<DeviationItem> {
  const { data } = await http.post<DeviationItem>('/deviations', payload);
  return data;
}

export async function updateDeviation(
  id: string,
  payload: Partial<Omit<DeviationPayload, 'subjectId'>>,
): Promise<DeviationItem> {
  const { data } = await http.patch<DeviationItem>(`/deviations/${id}`, payload);
  return data;
}

export async function resolveDeviation(
  id: string,
  handleNote: string,
): Promise<DeviationItem> {
  const { data } = await http.post<DeviationItem>(`/deviations/${id}/resolve`, {
    handleNote,
  });
  return data;
}

export async function deleteDeviation(id: string): Promise<void> {
  await http.delete(`/deviations/${id}`);
}
