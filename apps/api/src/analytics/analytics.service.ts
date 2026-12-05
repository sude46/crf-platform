import {
  FOLLOWUP_STAGES,
  STAGES,
  type StageKey,
  type SubjectStatus,
} from '@crf/shared';
import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { DataQuery } from '../queries/data-query.schema';
import { Study } from '../studies/study.schema';
import { Subject } from '../subjects/subject.schema';
import { Submission } from '../submissions/submission.schema';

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

const DAY_MS = 24 * 60 * 60 * 1000;
const DEFAULT_FOLLOW_UP_DAYS = [30, 90, 180];

function formatDateOnly(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function startOfToday(): Date {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return today;
}

@Injectable()
export class AnalyticsService {
  constructor(
    @InjectModel(Subject.name)
    private readonly subjectModel: Model<Subject>,
    @InjectModel(Submission.name)
    private readonly submissionModel: Model<Submission>,
    @InjectModel(DataQuery.name)
    private readonly queryModel: Model<DataQuery>,
    @InjectModel(Study.name)
    private readonly studyModel: Model<Study>,
  ) {}

  async overview(): Promise<OverviewAnalytics> {
    const [subjects, submissions, queries, studies] = await Promise.all([
      this.subjectModel
        .find()
        .select('_id subjectNo name status enrollmentDate studyId')
        .lean()
        .exec(),
      this.submissionModel
        .find()
        .select('subjectId stage status submittedAt')
        .lean()
        .exec(),
      this.queryModel
        .find()
        .select('status createdAt resolvedAt')
        .lean()
        .exec(),
      this.studyModel
        .find()
        .select('_id followUpDays')
        .lean()
        .exec(),
    ]);

    const total = subjects.length;
    const today = startOfToday();

    const enrollmentTrend = this.buildEnrollmentTrend(subjects);
    const stageCompletion = this.buildStageCompletion(submissions, total);
    const queryTrend = this.buildQueryTrend(queries);
    const overdueFollowUps = this.buildOverdueFollowUps(
      subjects,
      submissions,
      studies,
      today,
    );
    const subjectStatus = this.buildStatusCounts(subjects);

    return {
      enrollmentTrend,
      stageCompletion,
      queryTrend,
      overdueFollowUps,
      subjectStatus,
    };
  }

  private buildEnrollmentTrend(
    subjects: Array<{ enrollmentDate?: string }>,
  ): Array<{ month: string; count: number }> {
    const months: string[] = [];
    const now = new Date();
    for (let offset = 5; offset >= 0; offset -= 1) {
      const date = new Date(now.getFullYear(), now.getMonth() - offset, 1);
      months.push(
        `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`,
      );
    }
    const counter = new Map(months.map((month) => [month, 0]));
    for (const subject of subjects) {
      const month = (subject.enrollmentDate ?? '').slice(0, 7);
      if (counter.has(month)) {
        counter.set(month, (counter.get(month) ?? 0) + 1);
      }
    }
    return months.map((month) => ({ month, count: counter.get(month) ?? 0 }));
  }

  private buildStageCompletion(
    submissions: Array<{ stage: string; status: string }>,
    total: number,
  ): Array<{ stage: StageKey; submitted: number; total: number; rate: number }> {
    const submittedMap = new Map<string, number>();
    for (const submission of submissions) {
      if (submission.status === 'submitted') {
        submittedMap.set(
          submission.stage,
          (submittedMap.get(submission.stage) ?? 0) + 1,
        );
      }
    }
    return STAGES.map((stage) => {
      const submitted = submittedMap.get(stage) ?? 0;
      return {
        stage,
        submitted,
        total,
        rate: total > 0 ? Math.round((submitted / total) * 100) : 0,
      };
    });
  }

  private buildQueryTrend(
    queries: Array<{ createdAt?: Date; resolvedAt?: Date | null }>,
  ): Array<{ date: string; created: number; resolved: number }> {
    const days: string[] = [];
    const today = startOfToday();
    for (let offset = 6; offset >= 0; offset -= 1) {
      days.push(formatDateOnly(new Date(today.getTime() - offset * DAY_MS)));
    }
    const created = new Map(days.map((day) => [day, 0]));
    const resolved = new Map(days.map((day) => [day, 0]));
    for (const query of queries) {
      if (query.createdAt) {
        const key = formatDateOnly(new Date(query.createdAt));
        if (created.has(key)) {
          created.set(key, (created.get(key) ?? 0) + 1);
        }
      }
      if (query.resolvedAt) {
        const key = formatDateOnly(new Date(query.resolvedAt));
        if (resolved.has(key)) {
          resolved.set(key, (resolved.get(key) ?? 0) + 1);
        }
      }
    }
    return days.map((date) => ({
      date,
      created: created.get(date) ?? 0,
      resolved: resolved.get(date) ?? 0,
    }));
  }

  private buildOverdueFollowUps(
    subjects: Array<{
      _id: unknown;
      subjectNo: string;
      name: string;
      enrollmentDate?: string;
      studyId?: string;
    }>,
    submissions: Array<{
      subjectId: string;
      stage: string;
      status: string;
      submittedAt?: Date | null;
    }>,
    studies: Array<{ _id: unknown; followUpDays?: number[] }>,
    today: Date,
  ): OverviewAnalytics['overdueFollowUps'] {
    const studyDays = new Map<string, number[]>();
    for (const study of studies) {
      studyDays.set(
        String(study._id),
        study.followUpDays && study.followUpDays.length > 0
          ? study.followUpDays
          : DEFAULT_FOLLOW_UP_DAYS,
      );
    }

    const submittedStages = new Set<string>();
    for (const submission of submissions) {
      if (submission.status === 'submitted') {
        submittedStages.add(`${submission.subjectId}:${submission.stage}`);
      }
    }

    const items: OverviewAnalytics['overdueFollowUps'] = [];
    for (const subject of subjects) {
      if (!subject.enrollmentDate || !/^\d{4}-\d{2}-\d{2}$/.test(subject.enrollmentDate)) {
        continue;
      }
      const enrollment = new Date(`${subject.enrollmentDate}T00:00:00`);
      if (Number.isNaN(enrollment.getTime())) {
        continue;
      }
      const offsets =
        studyDays.get(subject.studyId ?? '') ?? DEFAULT_FOLLOW_UP_DAYS;
      const subjectId = String(subject._id);
      FOLLOWUP_STAGES.forEach((stage, index) => {
        if (submittedStages.has(`${subjectId}:${stage}`)) {
          return;
        }
        const offsetDays = offsets[index] ?? DEFAULT_FOLLOW_UP_DAYS[index];
        const planned = new Date(enrollment.getTime() + offsetDays * DAY_MS);
        if (planned.getTime() >= today.getTime()) {
          return;
        }
        items.push({
          subjectId,
          subjectNo: subject.subjectNo,
          name: subject.name,
          stage,
          plannedDate: formatDateOnly(planned),
          daysOverdue: Math.floor(
            (today.getTime() - planned.getTime()) / DAY_MS,
          ),
        });
      });
    }

    return items.sort((a, b) => b.daysOverdue - a.daysOverdue).slice(0, 10);
  }

  private buildStatusCounts(
    subjects: Array<{ status: string }>,
  ): Array<{ status: SubjectStatus; count: number }> {
    const counter = new Map<string, number>();
    for (const subject of subjects) {
      counter.set(subject.status, (counter.get(subject.status) ?? 0) + 1);
    }
    return Array.from(counter.entries()).map(([status, count]) => ({
      status: status as SubjectStatus,
      count,
    }));
  }
}
