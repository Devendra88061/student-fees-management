import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, Types } from 'mongoose';

export type FeeStatus = 'Pending' | 'Paid';

export type FeeDocument = Fee & Document;

@Schema({ timestamps: true })
export class Fee {
  @Prop({ required: true })
  studentId: string;

  @Prop({ required: true })
  studentName: string;

  @Prop({ required: true })
  amount: number;

  @Prop({ required: true })
  feeType: string;

  @Prop({ required: true })
  dueDate: Date;

  @Prop({ required: true, enum: ['Pending', 'Paid'], default: 'Pending' })
  status: FeeStatus;

  // Business rule: a Fee can only be 'Paid' when this is set.
  // Enforced in the service layer (transactional create) — never set
  // status to 'Paid' directly without creating the linked receipt first.
  @Prop({ type: Types.ObjectId, ref: 'FeeReceipt', default: null })
  receiptId: Types.ObjectId | null;
}

export const FeeSchema = SchemaFactory.createForClass(Fee);
