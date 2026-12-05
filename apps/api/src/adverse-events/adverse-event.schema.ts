import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import type {
  AeOutcome,
  AeRelation,
  AeReportStatus,
  AeSeverity,
} from '@crf/shared';
import type { HydratedDocument } from 'mongoose';

@Schema({
  timestamps: true,
  collection: 'adverse_events',
  toJSON: {
    transform: (_doc, ret: Record<string, unknown>) => {
      ret.id = String(ret._id);
      delete ret._id;
      delete ret.__v;
      return ret;
    },
  },
})
export class AdverseEvent {
  @Prop({ required: true, index: true })
  subjectId: string;

  @Prop({ default: '' })
  subjectNo: string;

  @Prop({ default: '' })
  subjectName: string;

  @Prop({ default: '', index: true })
  studyId: string;

  @Prop({ required: true })
  term: string;

  @Prop({ default: '' })
  startDate: string;

  @Prop({ default: '' })
  endDate: string;

  @Prop({ type: String, enum: ['mild', 'moderate', 'severe'], default: 'mild' })
  severity: AeSeverity;

  @Prop({ default: false })
  serious: boolean;

  @Prop({
    type: String,
    enum: ['unrelated', 'unlikely', 'possible', 'probable', 'definite'],
    default: 'unrelated',
  })
  relation: AeRelation;

  @Prop({ default: '' })
  treatment: string;

  @Prop({
    type: String,
    enum: ['ongoing', 'recovered', 'recovered_with_sequelae', 'died', 'unknown'],
    default: 'ongoing',
  })
  outcome: AeOutcome;

  @Prop({
    type: String,
    enum: ['not_reported', 'reported', 'closed'],
    default: 'not_reported',
  })
  reportStatus: AeReportStatus;

  @Prop({ default: '' })
  reportNote: string;

  @Prop({ default: '' })
  createdBy: string;

  @Prop({ default: '' })
  createdByName: string;

  @Prop({ default: '' })
  updatedBy: string;
}

export type AdverseEventDocument = HydratedDocument<AdverseEvent>;

export const AdverseEventSchema = SchemaFactory.createForClass(AdverseEvent);
AdverseEventSchema.index({ subjectId: 1, createdAt: -1 });
