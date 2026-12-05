import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { AdverseEventsModule } from '../adverse-events/adverse-events.module';
import { AttachmentsModule } from '../attachments/attachments.module';
import { DeviationsModule } from '../deviations/deviations.module';
import { DataQueriesModule } from '../queries/data-queries.module';
import { StudiesModule } from '../studies/studies.module';
import { Submission, SubmissionSchema } from '../submissions/submission.schema';
import { TemplatesModule } from '../templates/templates.module';
import { Subject, SubjectSchema } from './subject.schema';
import { SubjectsController } from './subjects.controller';
import { SubjectsService } from './subjects.service';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: Subject.name, schema: SubjectSchema },
      { name: Submission.name, schema: SubmissionSchema },
    ]),
    TemplatesModule,
    StudiesModule,
    DataQueriesModule,
    DeviationsModule,
    AdverseEventsModule,
    AttachmentsModule,
  ],
  controllers: [SubjectsController],
  providers: [SubjectsService],
  exports: [SubjectsService],
})
export class SubjectsModule {}
