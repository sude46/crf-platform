import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { Subject, SubjectSchema } from '../subjects/subject.schema';
import { StudiesModule } from '../studies/studies.module';
import { Deviation, DeviationSchema } from './deviation.schema';
import { DeviationsController } from './deviations.controller';
import { DeviationsService } from './deviations.service';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: Deviation.name, schema: DeviationSchema },
      { name: Subject.name, schema: SubjectSchema },
    ]),
    StudiesModule,
  ],
  controllers: [DeviationsController],
  providers: [DeviationsService],
  exports: [DeviationsService],
})
export class DeviationsModule {}
