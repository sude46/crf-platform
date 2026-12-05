import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import type { HydratedDocument } from 'mongoose';

@Schema({
  timestamps: true,
  collection: 'attachments',
  toJSON: {
    transform: (_doc, ret: Record<string, unknown>) => {
      ret.id = String(ret._id);
      delete ret._id;
      delete ret.__v;
      return ret;
    },
  },
})
export class Attachment {
  @Prop({ required: true, index: true })
  subjectId: string;

  @Prop({ default: '' })
  subjectNo: string;

  @Prop({ required: true })
  filename: string;

  @Prop({ required: true })
  originalName: string;

  @Prop({ default: '' })
  mimeType: string;

  @Prop({ default: 0 })
  size: number;

  @Prop({ default: '' })
  stage: string;

  @Prop({ default: '' })
  fieldKey: string;

  @Prop({ default: '' })
  fieldLabel: string;

  @Prop({ default: '' })
  uploadedBy: string;

  @Prop({ default: '' })
  uploadedByName: string;
}

export type AttachmentDocument = HydratedDocument<Attachment>;

export const AttachmentSchema = SchemaFactory.createForClass(Attachment);
AttachmentSchema.index({ subjectId: 1, stage: 1, createdAt: -1 });
