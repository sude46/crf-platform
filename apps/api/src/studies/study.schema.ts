import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import type { StudyStatus } from '@crf/shared';
import type { HydratedDocument } from 'mongoose';

@Schema({
  timestamps: true,
  collection: 'studies',
  toJSON: {
    transform: (_doc, ret: Record<string, unknown>) => {
      ret.id = String(ret._id);
      delete ret._id;
      delete ret.__v;
      return ret;
    },
  },
})
export class Study {
  @Prop({ required: true, unique: true, index: true, trim: true })
  code: string;

  @Prop({ required: true, trim: true })
  name: string;

  @Prop({ default: '' })
  description: string;

  @Prop({
    type: String,
    enum: ['draft', 'active', 'completed', 'archived'],
    default: 'active',
  })
  status: StudyStatus;

  @Prop({ default: '' })
  startDate: string;

  @Prop({ default: '' })
  endDate: string;

  @Prop({ type: [Number], default: [30, 90, 180] })
  followUpDays: number[];

  @Prop({ type: [String], default: [] })
  inclusionCriteria: string[];

  @Prop({ type: [String], default: [] })
  exclusionCriteria: string[];

  @Prop({ default: false, index: true })
  dataLocked: boolean;

  @Prop({ default: '' })
  lockReason: string;

  @Prop({ type: Date, default: null })
  lockedAt: Date | null;

  @Prop({ default: '' })
  lockedBy: string;

  @Prop({ default: '' })
  lockedByName: string;

  @Prop({ default: '' })
  createdBy: string;

  @Prop({ default: '' })
  updatedBy: string;
}

export type StudyDocument = HydratedDocument<Study>;

export const StudySchema = SchemaFactory.createForClass(Study);
