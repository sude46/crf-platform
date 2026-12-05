import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { MongooseModule } from '@nestjs/mongoose';
import { AppController } from './app.controller';
import { AuditModule } from './audit/audit.module';
import { AuthModule } from './auth/auth.module';
import { DataQueriesModule } from './queries/data-queries.module';
import { StudiesModule } from './studies/studies.module';
import { SubmissionsModule } from './submissions/submissions.module';
import { SubjectsModule } from './subjects/subjects.module';
import { TemplatesModule } from './templates/templates.module';
import { UsersModule } from './users/users.module';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: ['.env'],
    }),
    MongooseModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        uri: config.get<string>(
          'MONGODB_URI',
          'mongodb://127.0.0.1:27017/crf_platform',
        ),
      }),
    }),
    UsersModule,
    AuthModule,
    AuditModule,
    TemplatesModule,
    SubjectsModule,
    StudiesModule,
    DataQueriesModule,
    SubmissionsModule,
  ],
  controllers: [AppController],
})
export class AppModule {}
