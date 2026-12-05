import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import type { DeviationStatus, DeviationType } from '@crf/shared';
import type { HydratedDocument } from 'mongoose';

@Schema({
  timestamps: true,
  collection: 'deviations',
  toJSON: {
    transform: (_doc, ret: Record<string, unknown>) => {
      ret.id = String(ret._id);
      delete ret._id;
      delete ret.__v;
      return ret;
    },
  },
})
export class Deviation {
  @Prop({ required: true, index: true })
  subjectId: string;

  @Prop({ default: '' })
  subjectNo: string;

  @Prop({ default: '' })
  subjectName: string;

  @Prop({ default: '', index: true })
  studyId: string;

  @Prop({
    type: String,
    enum: [
      'visit_window',
      'missing_visit',
      'prohibited_medication',
      'consent',
      'procedure',
      'other',
    ],
    default: 'other',
  })
  type: DeviationType;

  @Prop({ default: '' })
  occurredAt: string;

  @Prop({ required: true })
  description: string;

  @Prop({ default: '' })
  action: string;

  @Prop({ type: String, enum: ['open', 'handled'], default: 'open', index: true })
  status: DeviationStatus;

  @Prop({ default: '' })
  handleNote: string;

  @Prop({ type: Date, default: null })
  handledAt: Date | null;

  @Prop({ default: '' })
  handledBy: string;

  @Prop({ default: '' })
  handledByName: string;

  @Prop({ default: '' })
  createdBy: string;

  @Prop({ default: '' })
  createdByName: string;

  @Prop({ default: '' })
  updatedBy: string;
}

export type DeviationDocument = HydratedDocument<Deviation>;

export const DeviationSchema = SchemaFactory.createForClass(Deviation);
DeviationSchema.index({ subjectId: 1, createdAt: -1 });
