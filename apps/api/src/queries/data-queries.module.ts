import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import {
  Submission,
  SubmissionSchema,
} from '../submissions/submission.schema';
import { Subject, SubjectSchema } from '../subjects/subject.schema';
import { StudiesModule } from '../studies/studies.module';
import { DataQuery, DataQuerySchema } from './data-query.schema';
import { DataQueriesController } from './data-queries.controller';
import { DataQueriesService } from './data-queries.service';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: DataQuery.name, schema: DataQuerySchema },
      { name: Subject.name, schema: SubjectSchema },
      { name: Submission.name, schema: SubmissionSchema },
    ]),
    StudiesModule,
  ],
  controllers: [DataQueriesController],
  providers: [DataQueriesService],
  exports: [DataQueriesService],
})
export class DataQueriesModule {}
