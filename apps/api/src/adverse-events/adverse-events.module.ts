import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { Subject, SubjectSchema } from '../subjects/subject.schema';
import {
  AdverseEvent,
  AdverseEventSchema,
} from './adverse-event.schema';
import { AdverseEventsController } from './adverse-events.controller';
import { AdverseEventsService } from './adverse-events.service';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: AdverseEvent.name, schema: AdverseEventSchema },
      { name: Subject.name, schema: SubjectSchema },
    ]),
  ],
  controllers: [AdverseEventsController],
  providers: [AdverseEventsService],
  exports: [AdverseEventsService],
})
export class AdverseEventsModule {}
