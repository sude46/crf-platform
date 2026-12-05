import type { AuditLogListParams, PaginatedAuditLogs } from '@crf/shared';
import http from './http';

export async function listAuditLogs(
  params: AuditLogListParams = {},
): Promise<PaginatedAuditLogs> {
  const { data } = await http.get<PaginatedAuditLogs>('/audit', { params });
  return data;
}
