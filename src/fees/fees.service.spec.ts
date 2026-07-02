import { Test, TestingModule } from '@nestjs/testing';
import { getModelToken, MongooseModule } from '@nestjs/mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { connect, Connection, Model } from 'mongoose';
import { ForbiddenException, BadRequestException } from '@nestjs/common';
import { FeesService } from './fees.service';
import { Fee, FeeDocument, FeeSchema } from './schemas/fee.schema';
import {
  FeeReceipt,
  FeeReceiptDocument,
  FeeReceiptSchema,
} from './schemas/fee-receipt.schema';
import { Role } from '../auth/permission.enum';

describe('FeesService', () => {
  let mongod: MongoMemoryServer;
  let mongoConnection: Connection;
  let service: FeesService;
  let feeModel: Model<FeeDocument>;
  let feeReceiptModel: Model<FeeReceiptDocument>;
  let module: TestingModule;

  const adminUser = { userId: 'admin-1', role: Role.ADMIN, permissions: [101, 102, 103, 104] };
  const studentUser = (id: string) => ({
    userId: id,
    role: Role.STUDENT,
    permissions: [101],
  });

  beforeAll(async () => {
    mongod = await MongoMemoryServer.create();
    const uri = mongod.getUri();
    mongoConnection = (await connect(uri)).connection;

    module = await Test.createTestingModule({
      imports: [
        MongooseModule.forRoot(uri),
        MongooseModule.forFeature([
          { name: Fee.name, schema: FeeSchema },
          { name: FeeReceipt.name, schema: FeeReceiptSchema },
        ]),
      ],
      providers: [FeesService],
    }).compile();

    service = module.get<FeesService>(FeesService);
    feeModel = module.get<Model<FeeDocument>>(getModelToken(Fee.name));
    feeReceiptModel = module.get<Model<FeeReceiptDocument>>(
      getModelToken(FeeReceipt.name),
    );
  });

  afterEach(async () => {
    await feeModel.deleteMany({});
    await feeReceiptModel.deleteMany({});
  });

  afterAll(async () => {
    await mongoConnection.close();
    await mongod.stop();
    await module.close();
  });

  const baseFeeDto = {
    studentId: 'student-001',
    studentName: 'Asha Rao',
    amount: 5000,
    feeType: 'Tuition',
    dueDate: '2026-12-31',
  };

  it('creates a fee record in Pending status with no receipt', async () => {
    const fee = await service.createFee(baseFeeDto);
    expect(fee.status).toBe('Pending');
    expect(fee.receiptId).toBeNull();
  });

  it('BUSINESS RULE: cannot fetch a receipt for an unpaid fee', async () => {
    const fee = await service.createFee(baseFeeDto);
    await expect(
      service.getReceipt(fee._id.toString(), adminUser),
    ).rejects.toThrow(BadRequestException);
  });

  it('BUSINESS RULE: recording a payment creates a linked FeeReceipt and marks fee Paid', async () => {
    const fee = await service.createFee(baseFeeDto);

    const { fee: updatedFee, receipt } = await service.recordPayment(
      fee._id.toString(),
      { mode: 'Cash' as any },
    );

    expect(updatedFee.status).toBe('Paid');
    expect(updatedFee.receiptId).not.toBeNull();
    expect(receipt.feeId.toString()).toBe(fee._id.toString());
    expect(receipt.amount).toBe(baseFeeDto.amount);
    expect(receipt.mode).toBe('Cash');

    // Confirm a FeeReceipt document genuinely exists and is linked.
    const persistedReceipt = await feeReceiptModel.findById(
      updatedFee.receiptId,
    );
    expect(persistedReceipt).not.toBeNull();
    expect(persistedReceipt!.feeId.toString()).toBe(fee._id.toString());
  });

  it('BUSINESS RULE: cannot pay the same fee twice', async () => {
    const fee = await service.createFee(baseFeeDto);
    await service.recordPayment(fee._id.toString(), { mode: 'QR' as any });

    await expect(
      service.recordPayment(fee._id.toString(), { mode: 'DD' as any }),
    ).rejects.toThrow(BadRequestException);
  });

  it('BUSINESS RULE: a paid fee cannot be modified or deleted', async () => {
    const fee = await service.createFee(baseFeeDto);
    await service.recordPayment(fee._id.toString(), { mode: 'Cash' as any });

    await expect(
      service.update(fee._id.toString(), { amount: 1000 }),
    ).rejects.toThrow(BadRequestException);

    await expect(service.remove(fee._id.toString())).rejects.toThrow(
      BadRequestException,
    );
  });

  it('a student can retrieve a printable receipt for their own paid fee', async () => {
    const fee = await service.createFee(baseFeeDto);
    await service.recordPayment(fee._id.toString(), { mode: 'DD' as any });

    const receipt = await service.getReceipt(
      fee._id.toString(),
      studentUser('student-001'),
    );
    expect(receipt.studentId).toBe('student-001');
    expect(receipt.receiptNumber).toMatch(/^RCPT-/);
  });

  it('OWNERSHIP: a student cannot view another student\'s fee record', async () => {
    const fee = await service.createFee(baseFeeDto);

    await expect(
      service.findOne(fee._id.toString(), studentUser('someone-else')),
    ).rejects.toThrow(ForbiddenException);
  });

  it('findCompletedPayments only returns Paid fees, scoped to the student', async () => {
    const feeA = await service.createFee(baseFeeDto);
    const feeB = await service.createFee({ ...baseFeeDto, studentId: 'student-002' });

    await service.recordPayment(feeA._id.toString(), { mode: 'Cash' as any });
    // feeB stays unpaid

    const adminView = await service.findCompletedPayments(adminUser);
    expect(adminView.length).toBe(1);
    expect(adminView[0].studentId).toBe('student-001');

    const studentView = await service.findCompletedPayments(
      studentUser('student-001'),
    );
    expect(studentView.length).toBe(1);

    const otherStudentView = await service.findCompletedPayments(
      studentUser('student-002'),
    );
    expect(otherStudentView.length).toBe(0);
  });
});
