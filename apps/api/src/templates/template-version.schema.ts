import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import type { SectionSchema } from '@crf/shared';
import { SchemaTypes, type HydratedDocument } from 'mongoose';

@Schema({
  timestamps: true,
  collection: 'template_versions',
  toJSON: {
    transform: (_doc, ret: Record<string, unknown>) => {
      ret.id = String(ret._id);
      delete ret._id;
      delete ret.__v;
      return ret;
    },
  },
})
export class TemplateVersion {
  @Prop({ required: true, index: true })
  templateId: string;

  @Prop({ required: true })
  version: number;

  @Prop({ type: [SchemaTypes.Mixed], required: true, default: [] })
  sections: SectionSchema[];

  @Prop({ default: '' })
  publishedBy: string;

  @Prop({ default: '' })
  note: string;
}

export type TemplateVersionDocument = HydratedDocument<TemplateVersion>;

export const TemplateVersionSchema = SchemaFactory.createForClass(TemplateVersion);
TemplateVersionSchema.index({ templateId: 1, version: 1 }, { unique: true });
