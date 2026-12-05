import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import type {
  SubjectCriterionResult,
  SubjectSex,
  SubjectStatus,
} from '@crf/shared';
import type { HydratedDocument } from 'mongoose';
import { Schema as MongooseSchema } from 'mongoose';

const SubjectCriterionResultSchema = new MongooseSchema(
  {
    criterionId: { type: String, required: true },
    type: { type: String, enum: ['inclusion', 'exclusion'], required: true },
    text: { type: String, default: '' },
    passed: { type: Boolean, default: false },
  },
  { _id: false },
);

@Schema({
  timestamps: true,
  collection: 'subjects',
  toJSON: {
    transform: (_doc, ret: Record<string, unknown>) => {
      ret.id = String(ret._id);
      delete ret._id;
      delete ret.__v;
      return ret;
    },
  },
})
export class Subject {
  @Prop({ required: true, unique: true, index: true })
  subjectNo: string;

  @Prop({ required: true, trim: true })
  name: string;

  @Prop({ type: String, enum: ['male', 'female'], default: 'male' })
  sex: SubjectSex;

  @Prop({ default: '' })
  birthDate: string;

  @Prop({ default: '' })
  phone: string;

  @Prop({
    type: String,
    enum: ['screening', 'enrolled', 'completed', 'withdrawn', 'screen_failed'],
    default: 'screening',
  })
  status: SubjectStatus;

  @Prop({
    type: [SubjectCriterionResultSchema],
    default: [],
  })
  criterionResults: SubjectCriterionResult[];

  @Prop({ default: '' })
  screenFailureReason: string;

  @Prop({ default: '' })
  note: string;

  @Prop({ default: '', index: true })
  studyId: string;

  @Prop({ default: '' })
  studyName: string;

  @Prop({ default: '' })
  screeningDate: string;

  @Prop({ default: '' })
  enrollmentDate: string;

  @Prop({ default: '' })
  withdrawalDate: string;

  @Prop({ required: true, index: true })
  templateId: string;

  @Prop({ default: '' })
  templateName: string;

  @Prop({ default: 0 })
  templateVersion: number;

  @Prop({ default: '' })
  createdBy: string;

  @Prop({ default: '' })
  updatedBy: string;
}

export type SubjectDocument = HydratedDocument<Subject>;

export const SubjectSchema = SchemaFactory.createForClass(Subject);
