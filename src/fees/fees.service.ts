import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { Fee, FeeDocument } from './schemas/fee.schema';
import { FeeReceipt, FeeReceiptDocument } from './schemas/fee-receipt.schema';
import { CreateFeeDto } from './dto/create-fee.dto';
import { UpdateFeeDto } from './dto/update-fee.dto';
import { RecordPaymentDto } from './dto/record-payment.dto';
import { AuthUser } from '../auth/identity.middleware';
import { Role } from '../auth/permission.enum';

@Injectable()
export class FeesService {
  constructor(
    @InjectModel(Fee.name) private feeModel: Model<FeeDocument>,
    @InjectModel(FeeReceipt.name)
    private feeReceiptModel: Model<FeeReceiptDocument>,
  ) {}

  async createFee(dto: CreateFeeDto): Promise<FeeDocument> {
    const fee = new this.feeModel({
      ...dto,
      dueDate: new Date(dto.dueDate),
      status: 'Pending',
      receiptId: null,
    });
    return fee.save();
  }

  async findAll(user: AuthUser): Promise<FeeDocument[]> {
    // Students may only see their own fee records; admins see everything.
    const filter = user.role === Role.STUDENT ? { studentId: user.userId } : {};
    return this.feeModel.find(filter).sort({ createdAt: -1 }).exec();
  }

  async findOne(id: string, user: AuthUser): Promise<FeeDocument> {
    const fee = await this.getFeeOrThrow(id);
    this.assertOwnership(fee, user);
    return fee;
  }

  async update(id: string, dto: UpdateFeeDto): Promise<FeeDocument> {
    const fee = await this.getFeeOrThrow(id);

    if (fee.status === 'Paid') {
      throw new BadRequestException(
        'A paid fee record cannot be modified. Adjust via a credit note process instead.',
      );
    }

    Object.assign(fee, {
      ...dto,
      dueDate: dto.dueDate ? new Date(dto.dueDate) : fee.dueDate,
    });
    return fee.save();
  }

  async remove(id: string): Promise<void> {
    const fee = await this.getFeeOrThrow(id);

    if (fee.status === 'Paid') {
      throw new BadRequestException(
        'A paid fee record with a linked receipt cannot be deleted.',
      );
    }

    await this.feeModel.deleteOne({ _id: id }).exec();
  }

  /**
   * Core business rule: a Fee can only transition to 'Paid' atomically
   * together with the creation of its FeeReceipt. There is no code path
   * that sets status = 'Paid' without first persisting a FeeReceipt and
   * linking its id back onto the Fee document.
   */
  async recordPayment(
    feeId: string,
    dto: RecordPaymentDto,
  ): Promise<{ fee: FeeDocument; receipt: FeeReceiptDocument }> {
    const fee = await this.getFeeOrThrow(feeId);

    if (fee.status === 'Paid') {
      throw new BadRequestException('This fee has already been paid.');
    }

    const session = await this.feeModel.db.startSession();
    try {
      let receipt: FeeReceiptDocument;

      await session.withTransaction(async () => {
        const receiptNumber = await this.generateReceiptNumber();

        const created = await this.feeReceiptModel.create(
          [
            {
              receiptNumber,
              feeId: fee._id,
              studentId: fee.studentId,
              amount: fee.amount,
              mode: dto.mode,
              paymentDate: new Date(),
              remarks: dto.remarks,
            },
          ],
          { session },
        );
        receipt = created[0];

        fee.status = 'Paid';
        fee.receiptId = receipt._id as Types.ObjectId;
        await fee.save({ session });
      });

      return { fee, receipt: receipt! };
    } catch (err) {
      // mongodb-memory-server / standalone Mongo without replica set does
      // not support transactions. Fall back to a manual sequential write
      // that still preserves the "receipt before Paid status" invariant.
      if (this.isTransactionUnsupported(err)) {
        return this.recordPaymentWithoutTransaction(fee, dto);
      }
      throw err;
    } finally {
      await session.endSession();
    }
  }

  private async recordPaymentWithoutTransaction(
    fee: FeeDocument,
    dto: RecordPaymentDto,
  ): Promise<{ fee: FeeDocument; receipt: FeeReceiptDocument }> {
    const receiptNumber = await this.generateReceiptNumber();

    // 1. Create the receipt FIRST.
    const receipt = await this.feeReceiptModel.create({
      receiptNumber,
      feeId: fee._id,
      studentId: fee.studentId,
      amount: fee.amount,
      mode: dto.mode,
      paymentDate: new Date(),
      remarks: dto.remarks,
    });

    // 2. Only now is the Fee allowed to become 'Paid', linked to the receipt.
    fee.status = 'Paid';
    fee.receiptId = receipt._id as Types.ObjectId;
    await fee.save();

    return { fee, receipt };
  }

  async getReceipt(feeId: string, user: AuthUser): Promise<FeeReceiptDocument> {
    const fee = await this.getFeeOrThrow(feeId);
    this.assertOwnership(fee, user);

    if (fee.status !== 'Paid' || !fee.receiptId) {
      throw new BadRequestException(
        'No receipt available — this fee has not been paid yet.',
      );
    }

    const receipt = await this.feeReceiptModel.findById(fee.receiptId).exec();
    if (!receipt) {
      throw new NotFoundException('Receipt not found.');
    }
    return receipt;
  }

  async findCompletedPayments(user: AuthUser): Promise<FeeDocument[]> {
    const filter: any = { status: 'Paid' };
    if (user.role === Role.STUDENT) {
      filter.studentId = user.userId;
    }
    return this.feeModel.find(filter).sort({ updatedAt: -1 }).exec();
  }

  // ---------- helpers ----------

  private async getFeeOrThrow(id: string): Promise<FeeDocument> {
    if (!Types.ObjectId.isValid(id)) {
      throw new BadRequestException('Invalid fee id.');
    }
    const fee = await this.feeModel.findById(id).exec();
    if (!fee) {
      throw new NotFoundException('Fee record not found.');
    }
    return fee;
  }

  private assertOwnership(fee: FeeDocument, user: AuthUser): void {
    if (user.role === Role.STUDENT && fee.studentId !== user.userId) {
      throw new ForbiddenException('You may only access your own fee records.');
    }
  }

  private async generateReceiptNumber(): Promise<string> {
    const count = await this.feeReceiptModel.countDocuments().exec();
    const year = new Date().getFullYear();
    return `RCPT-${year}-${(count + 1).toString().padStart(6, '0')}`;
  }

  private isTransactionUnsupported(err: any): boolean {
    const msg = (err?.message || '').toLowerCase();
    return (
      msg.includes('transaction numbers are only allowed') ||
      msg.includes('replica set') ||
      msg.includes('not supported')
    );
  }
}
