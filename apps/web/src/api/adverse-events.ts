import type {
  AdverseEventItem,
  AeOutcome,
  AeRelation,
  AeReportStatus,
  AeSeverity,
} from '@crf/shared';
import http from './http';

export interface AdverseEventPayload {
  subjectId: string;
  term: string;
  startDate?: string;
  endDate?: string;
  severity: AeSeverity;
  serious: boolean;
  relation: AeRelation;
  treatment?: string;
  outcome: AeOutcome;
  reportStatus?: AeReportStatus;
  reportNote?: string;
}

export async function listAdverseEvents(
  subjectId: string,
): Promise<AdverseEventItem[]> {
  const { data } = await http.get<AdverseEventItem[]>('/adverse-events', {
    params: { subjectId },
  });
  return data;
}

export async function createAdverseEvent(
  payload: AdverseEventPayload,
): Promise<AdverseEventItem> {
  const { data } = await http.post<AdverseEventItem>('/adverse-events', payload);
  return data;
}

export async function updateAdverseEvent(
  id: string,
  payload: Partial<Omit<AdverseEventPayload, 'subjectId'>>,
): Promise<AdverseEventItem> {
  const { data } = await http.patch<AdverseEventItem>(
    `/adverse-events/${id}`,
    payload,
  );
  return data;
}

export async function deleteAdverseEvent(id: string): Promise<void> {
  await http.delete(`/adverse-events/${id}`);
}
