import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import type { DataQueryStatus, StageKey } from '@crf/shared';
import type { HydratedDocument } from 'mongoose';

@Schema({
  timestamps: true,
  collection: 'data_queries',
  toJSON: {
    transform: (_doc, ret: Record<string, unknown>) => {
      ret.id = String(ret._id);
      delete ret._id;
      delete ret.__v;
      return ret;
    },
  },
})
export class DataQuery {
  @Prop({ required: true, index: true })
  subjectId: string;

  @Prop({ default: '' })
  submissionId: string;

  @Prop({ required: true })
  stage: StageKey;

  @Prop({ default: '' })
  fieldKey: string;

  @Prop({ default: '' })
  fieldLabel: string;

  @Prop({ required: true, trim: true })
  message: string;

  @Prop({
    type: String,
    enum: ['open', 'resolved'],
    default: 'open',
    index: true,
  })
  status: DataQueryStatus;

  @Prop({ default: '' })
  resolution: string;

  @Prop({ default: '' })
  createdBy: string;

  @Prop({ default: '' })
  createdByName: string;

  @Prop({ type: Date, default: null })
  resolvedAt: Date | null;

  @Prop({ default: '' })
  resolvedBy: string;

  @Prop({ default: '' })
  resolvedByName: string;
}

export type DataQueryDocument = HydratedDocument<DataQuery>;

export const DataQuerySchema = SchemaFactory.createForClass(DataQuery);
DataQuerySchema.index({ subjectId: 1, createdAt: -1 });
