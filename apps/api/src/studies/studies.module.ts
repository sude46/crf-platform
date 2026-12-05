import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { Subject, SubjectSchema } from '../subjects/subject.schema';
import { Study, StudySchema } from './study.schema';
import { StudiesController } from './studies.controller';
import { StudiesService } from './studies.service';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: Study.name, schema: StudySchema },
      { name: Subject.name, schema: SubjectSchema },
    ]),
  ],
  controllers: [StudiesController],
  providers: [StudiesService],
  exports: [StudiesService],
})
export class StudiesModule {}
