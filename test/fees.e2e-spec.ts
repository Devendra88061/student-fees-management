import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import * as request from 'supertest';
import { MongooseModule } from '@nestjs/mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { AppModule } from '../src/app.module';

describe('Fees (e2e)', () => {
  let app: INestApplication;
  let mongod: MongoMemoryServer;
  let feeId: string;

  beforeAll(async () => {
    mongod = await MongoMemoryServer.create();
    process.env.MONGODB_URI = mongod.getUri();

    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
    await app.init();
  });

  afterAll(async () => {
    await app.close();
    await mongod.stop();
  });

  it('REJECTS a student trying to create a fee (403 Forbidden)', async () => {
    const res = await request(app.getHttpServer())
      .post('/fees')
      .set('x-role', 'STUDENT')
      .set('x-user-id', 'student-001')
      .send({
        studentId: 'student-001',
        studentName: 'Asha Rao',
        amount: 5000,
        feeType: 'Tuition',
        dueDate: '2026-12-31',
      });
    expect(res.status).toBe(403);
  });

  it('ALLOWS an admin to create a fee record', async () => {
    const res = await request(app.getHttpServer())
      .post('/fees')
      .set('x-role', 'ADMIN')
      .set('x-user-id', 'admin-1')
      .send({
        studentId: 'student-001',
        studentName: 'Asha Rao',
        amount: 5000,
        feeType: 'Tuition',
        dueDate: '2026-12-31',
      });
    expect(res.status).toBe(201);
    expect(res.body.status).toBe('Pending');
    feeId = res.body._id;
  });

  it('BLOCKS receipt retrieval before payment', async () => {
    const res = await request(app.getHttpServer())
      .get(`/fees/${feeId}/receipt`)
      .set('x-role', 'ADMIN')
      .set('x-user-id', 'admin-1');
    expect(res.status).toBe(400);
  });

  it('ALLOWS an admin to record a Cash payment, creating a linked receipt', async () => {
    const res = await request(app.getHttpServer())
      .post(`/fees/${feeId}/pay`)
      .set('x-role', 'ADMIN')
      .set('x-user-id', 'admin-1')
      .send({ mode: 'Cash' });
    expect(res.status).toBe(201);
    expect(res.body.fee.status).toBe('Paid');
    expect(res.body.receipt.receiptNumber).toMatch(/^RCPT-/);
  });

  it('ALLOWS the owning student to view their printable receipt', async () => {
    const res = await request(app.getHttpServer())
      .get(`/fees/${feeId}/receipt`)
      .set('x-role', 'STUDENT')
      .set('x-user-id', 'student-001');
    expect(res.status).toBe(200);
    expect(res.body.receiptNumber).toMatch(/^RCPT-/);
  });

  it('REJECTS a different student viewing someone else\'s receipt (403)', async () => {
    const res = await request(app.getHttpServer())
      .get(`/fees/${feeId}/receipt`)
      .set('x-role', 'STUDENT')
      .set('x-user-id', 'student-999');
    expect(res.status).toBe(403);
  });

  it('REJECTS deleting a paid fee', async () => {
    const res = await request(app.getHttpServer())
      .delete(`/fees/${feeId}`)
      .set('x-role', 'ADMIN')
      .set('x-user-id', 'admin-1');
    expect(res.status).toBe(400);
  });
});
