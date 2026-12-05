import type { AuditAction, AuditEntityType } from '@crf/shared';
import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import type { HydratedDocument } from 'mongoose';

@Schema({
  timestamps: true,
  collection: 'audit_logs',
  toJSON: {
    transform: (_doc, ret: Record<string, unknown>) => {
      ret.id = String(ret._id);
      delete ret._id;
      delete ret.__v;
      return ret;
    },
  },
})
export class AuditLog {
  @Prop({ required: true, index: true })
  action: AuditAction;

  @Prop({ required: true, index: true })
  entityType: AuditEntityType;

  @Prop({ required: true, index: true })
  entityId: string;

  @Prop({ default: '', index: true })
  subjectId: string;

  @Prop({ default: '' })
  subjectNo: string;

  @Prop({ default: '' })
  stage: string;

  @Prop({ default: '' })
  fieldPath: string;

  @Prop({ default: '' })
  fieldLabel: string;

  @Prop({ type: String, default: '' })
  oldValue: string;

  @Prop({ type: String, default: '' })
  newValue: string;

  @Prop({ type: String, default: '' })
  reason: string;

  @Prop({ default: '' })
  operatorId: string;

  @Prop({ default: '' })
  operatorName: string;

  @Prop({ default: '' })
  operatorRole: string;

  @Prop({ default: '', index: true })
  prevHash: string;

  @Prop({ default: '', index: true })
  hash: string;
}

export type AuditLogDocument = HydratedDocument<AuditLog>;

export const AuditLogSchema = SchemaFactory.createForClass(AuditLog);
AuditLogSchema.index({ subjectId: 1, createdAt: -1 });
AuditLogSchema.index({ entityType: 1, entityId: 1, createdAt: -1 });
