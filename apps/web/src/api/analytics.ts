import type { StageKey, SubjectStatus } from '@crf/shared';
import http from './http';

export interface OverviewAnalytics {
  enrollmentTrend: Array<{ month: string; count: number }>;
  stageCompletion: Array<{
    stage: StageKey;
    submitted: number;
    total: number;
    rate: number;
  }>;
  queryTrend: Array<{ date: string; created: number; resolved: number }>;
  overdueFollowUps: Array<{
    subjectId: string;
    subjectNo: string;
    name: string;
    stage: string;
    plannedDate: string;
    daysOverdue: number;
  }>;
  subjectStatus: Array<{ status: SubjectStatus; count: number }>;
}

export async function getOverviewAnalytics(): Promise<OverviewAnalytics> {
  const { data } = await http.get<OverviewAnalytics>('/analytics/overview');
  return data;
}
