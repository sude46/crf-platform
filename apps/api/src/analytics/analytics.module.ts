import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { DataQuery, DataQuerySchema } from '../queries/data-query.schema';
import { Study, StudySchema } from '../studies/study.schema';
import { Subject, SubjectSchema } from '../subjects/subject.schema';
import {
  Submission,
  SubmissionSchema,
} from '../submissions/submission.schema';
import { AnalyticsController } from './analytics.controller';
import { AnalyticsService } from './analytics.service';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: Subject.name, schema: SubjectSchema },
      { name: Submission.name, schema: SubmissionSchema },
      { name: DataQuery.name, schema: DataQuerySchema },
      { name: Study.name, schema: StudySchema },
    ]),
  ],
  controllers: [AnalyticsController],
  providers: [AnalyticsService],
})
export class AnalyticsModule {}
