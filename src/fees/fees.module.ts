import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { FeesController } from './fees.controller';
import { FeesService } from './fees.service';
import { Fee, FeeSchema } from './schemas/fee.schema';
import { FeeReceipt, FeeReceiptSchema } from './schemas/fee-receipt.schema';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: Fee.name, schema: FeeSchema },
      { name: FeeReceipt.name, schema: FeeReceiptSchema },
    ]),
  ],
  controllers: [FeesController],
  providers: [FeesService],
  exports: [FeesService],
})
export class FeesModule {}
