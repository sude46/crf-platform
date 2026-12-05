import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import type { SectionSchema, TemplateStatus } from '@crf/shared';
import { SchemaTypes, type HydratedDocument } from 'mongoose';

@Schema({
  timestamps: true,
  collection: 'templates',
  toJSON: {
    transform: (_doc, ret: Record<string, unknown>) => {
      ret.id = String(ret._id);
      delete ret._id;
      delete ret.__v;
      return ret;
    },
  },
})
export class Template {
  @Prop({ required: true, trim: true })
  name: string;

  @Prop({ default: '' })
  description: string;

  @Prop({ required: true, unique: true, index: true })
  key: string;

  @Prop({
    type: String,
    enum: ['draft', 'published', 'archived'],
    default: 'draft',
  })
  status: TemplateStatus;

  @Prop({ default: 0 })
  currentVersion: number;

  @Prop({ type: [SchemaTypes.Mixed], default: [] })
  draftSections: SectionSchema[];

  @Prop({ type: Date, default: null })
  lastPublishedAt: Date | null;

  @Prop({ type: Date, default: null })
  draftUpdatedAt: Date | null;

  @Prop({ default: '' })
  createdBy: string;

  @Prop({ default: '' })
  updatedBy: string;
}

export type TemplateDocument = HydratedDocument<Template>;

export const TemplateSchema = SchemaFactory.createForClass(Template);
