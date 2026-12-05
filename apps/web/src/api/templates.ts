import type { SectionSchema, TemplateStatus } from '@crf/shared';
import http from './http';

export interface TemplateSummary {
  id: string;
  name: string;
  description: string;
  key: string;
  status: TemplateStatus;
  currentVersion: number;
  sectionCount: number;
  fieldCount: number;
  hasUnpublishedChanges: boolean;
  updatedAt: string | null;
}

export interface TemplateDetail extends TemplateSummary {
  draftSections: SectionSchema[];
  lastPublishedAt: string | null;
  createdAt: string | null;
}

export interface TemplateVersionSummary {
  id: string;
  version: number;
  sectionCount: number;
  fieldCount: number;
  publishedAt: string | null;
  publishedBy: string;
  note: string;
}

export interface TemplateVersionDetail extends TemplateVersionSummary {
  sections: SectionSchema[];
}

export async function listTemplates(): Promise<TemplateSummary[]> {
  const { data } = await http.get<TemplateSummary[]>('/templates');
  return data;
}

export async function createTemplate(payload: {
  name: string;
  description?: string;
  sections?: SectionSchema[];
}): Promise<TemplateDetail> {
  const { data } = await http.post<TemplateDetail>('/templates', payload);
  return data;
}

export async function getTemplate(id: string): Promise<TemplateDetail> {
  const { data } = await http.get<TemplateDetail>(`/templates/${id}`);
  return data;
}

export async function updateTemplate(
  id: string,
  payload: {
    name?: string;
    description?: string;
    sections?: SectionSchema[];
  },
): Promise<TemplateDetail> {
  const { data } = await http.patch<TemplateDetail>(`/templates/${id}`, payload);
  return data;
}

export async function publishTemplate(
  id: string,
  note?: string,
): Promise<TemplateVersionDetail> {
  const { data } = await http.post<TemplateVersionDetail>(
    `/templates/${id}/publish`,
    { note },
  );
  return data;
}

export async function listTemplateVersions(
  id: string,
): Promise<TemplateVersionSummary[]> {
  const { data } = await http.get<TemplateVersionSummary[]>(
    `/templates/${id}/versions`,
  );
  return data;
}

export async function getTemplateVersion(
  id: string,
  version: number,
): Promise<TemplateVersionDetail> {
  const { data } = await http.get<TemplateVersionDetail>(
    `/templates/${id}/versions/${version}`,
  );
  return data;
}
