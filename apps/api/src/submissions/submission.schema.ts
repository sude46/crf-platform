import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import type { StageKey, SubmissionStatus } from '@crf/shared';
import { SchemaTypes, type HydratedDocument } from 'mongoose';

@Schema({
  timestamps: true,
  collection: 'submissions',
  toJSON: {
    transform: (_doc, ret: Record<string, unknown>) => {
      ret.id = String(ret._id);
      delete ret._id;
      delete ret.__v;
      return ret;
    },
  },
})
export class Submission {
  @Prop({ required: true, index: true })
  subjectId: string;

  @Prop({ required: true, index: true })
  templateId: string;

  @Prop({ default: 0 })
  templateVersion: number;

  @Prop({ required: true })
  stage: StageKey;

  @Prop({ type: SchemaTypes.Mixed, default: {} })
  data: Record<string, unknown>;

  @Prop({
    type: String,
    enum: ['draft', 'submitted'],
    default: 'draft',
  })
  status: SubmissionStatus;

  @Prop({ default: '' })
  createdBy: string;

  @Prop({ default: '' })
  updatedBy: string;

  @Prop({ type: Date, default: null })
  submittedAt: Date | null;

  @Prop({ type: String, default: '' })
  lastReopenReason: string;

  @Prop({ default: '' })
  lastReopenBy: string;

  @Prop({ default: '' })
  lastReopenByName: string;

  @Prop({ type: Date, default: null })
  lastReopenedAt: Date | null;

  @Prop({ default: '' })
  signedBy: string;

  @Prop({ default: '' })
  signedByName: string;

  @Prop({ type: Date, default: null })
  signedAt: Date | null;

  @Prop({ type: String, default: '' })
  signatureMeaning: string;
}

export type SubmissionDocument = HydratedDocument<Submission>;

export const SubmissionSchema = SchemaFactory.createForClass(Submission);
SubmissionSchema.index({ subjectId: 1, stage: 1 }, { unique: true });
