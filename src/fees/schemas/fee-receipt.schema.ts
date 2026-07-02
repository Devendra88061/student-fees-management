import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, Types } from 'mongoose';

export type PaymentMode = 'Cash' | 'QR' | 'DD';

export type FeeReceiptDocument = FeeReceipt & Document;

@Schema({ timestamps: true })
export class FeeReceipt {
  @Prop({ required: true, unique: true })
  receiptNumber: string;

  @Prop({ type: Types.ObjectId, ref: 'Fee', required: true })
  feeId: Types.ObjectId;

  @Prop({ required: true })
  studentId: string;

  @Prop({ required: true })
  amount: number;

  @Prop({ required: true, enum: ['Cash', 'QR', 'DD'] })
  mode: PaymentMode;

  @Prop({ required: true })
  paymentDate: Date;

  @Prop()
  remarks?: string;
}

export const FeeReceiptSchema = SchemaFactory.createForClass(FeeReceipt);
