import http from './http';

export interface AttachmentItem {
  id: string;
  subjectId: string;
  subjectNo: string;
  originalName: string;
  mimeType: string;
  size: number;
  stage: string;
  fieldKey: string;
  fieldLabel: string;
  uploadedByName: string;
  createdAt: string | null;
}

export interface AttachmentListParams {
  subjectId: string;
  stage?: string;
  fieldKey?: string;
}

export interface UploadAttachmentPayload extends AttachmentListParams {
  fieldLabel?: string;
  file: File;
}

export async function listAttachments(
  params: AttachmentListParams,
): Promise<AttachmentItem[]> {
  const { data } = await http.get<AttachmentItem[]>('/attachments', { params });
  return data;
}

export async function uploadAttachment(
  payload: UploadAttachmentPayload,
): Promise<AttachmentItem> {
  const formData = new FormData();
  formData.append('file', payload.file);
  formData.append('subjectId', payload.subjectId);
  if (payload.stage) {
    formData.append('stage', payload.stage);
  }
  if (payload.fieldKey) {
    formData.append('fieldKey', payload.fieldKey);
  }
  if (payload.fieldLabel) {
    formData.append('fieldLabel', payload.fieldLabel);
  }
  const { data } = await http.post<AttachmentItem>('/attachments', formData);
  return data;
}

export async function fetchAttachmentBlob(
  id: string,
): Promise<{ blob: Blob; filename: string }> {
  const response = await http.get<Blob>(`/attachments/${id}/download`, {
    responseType: 'blob',
  });
  const disposition = String(response.headers['content-disposition'] ?? '');
  const match = /filename\*?=(?:UTF-8'')?([^;]+)/i.exec(disposition);
  const filename = match ? decodeURIComponent(match[1].replace(/"/g, '')) : '';
  return { blob: response.data, filename };
}

export async function previewAttachment(id: string): Promise<void> {
  const { blob } = await fetchAttachmentBlob(id);
  const url = URL.createObjectURL(blob);
  window.open(url, '_blank');
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

export async function downloadAttachment(
  id: string,
  fallbackName: string,
): Promise<void> {
  const { blob, filename } = await fetchAttachmentBlob(id);
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename || fallbackName;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

export async function deleteAttachment(id: string): Promise<void> {
  await http.delete(`/attachments/${id}`);
}
