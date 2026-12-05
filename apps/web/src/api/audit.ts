import type { AuditLogListParams, PaginatedAuditLogs } from '@crf/shared';
import http from './http';

export async function listAuditLogs(
  params: AuditLogListParams = {},
): Promise<PaginatedAuditLogs> {
  const { data } = await http.get<PaginatedAuditLogs>('/audit', { params });
  return data;
}

export async function downloadAuditCsv(
  params: AuditLogListParams = {},
): Promise<Blob> {
  const response = await http.get('/audit/export', {
    params,
    responseType: 'blob',
  });
  return response.data as Blob;
}
