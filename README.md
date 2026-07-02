# Student Fee & Receipt Backend

NestJS + MongoDB module for recording student fee payments and issuing receipts, with role-based API permissions.

## Stack
- NestJS 10, TypeScript
- MongoDB via Mongoose
- Jest + mongodb-memory-server (no real DB needed to run tests)
- class-validator for request validation

## 1. Install

```bash
cd student-fee-backend
npm install
```

## 2. Configure

Copy the example env file and point it at your MongoDB instance:

```bash
cp .env.example .env
```

`.env`:
```
MONGODB_URI=mongodb://localhost:27017/student-fee-db
PORT=3000
```

If you don't have Mongo running locally, the quickest option is Docker:
```bash
docker run -d -p 27017:27017 --name fee-mongo mongo:7
```

## 3. Run

```bash
npm run start:dev
```

Server starts on `http://localhost:3000`.

## 4. Run tests

```bash
npm test          # unit/integration tests (spins up an in-memory MongoDB)
npm run test:e2e  # end-to-end HTTP tests
```

No real database connection is required for tests — `mongodb-memory-server` provides an ephemeral in-process MongoDB.

---

## Authentication model (simulated)

No specific auth provider was requested, so identity is simulated via request headers, read by `IdentityMiddleware` and attached to `req.user`. Swap this middleware for real JWT verification later — guards/controllers don't need to change.

| Header           | Meaning                                   | Example          |
|-------------------|--------------------------------------------|-------------------|
| `x-role`          | `ADMIN` or `STUDENT` (defaults to STUDENT) | `ADMIN`           |
| `x-user-id`       | The acting user's id                        | `student-001`     |
| `x-permissions`   | Optional override, comma-separated codes   | `101,102`         |

Default permission sets:
- `ADMIN` → 101 (Read), 102 (Add), 103 (Modify), 104 (Delete)
- `STUDENT` → 101 (Read) only

Any route missing a required permission returns **403 Forbidden** via `PermissionsGuard` + `@RequirePermissions(...)`.

## API Reference

| Method | Route                  | Permission | Who                          | Description                                  |
|--------|-------------------------|------------|-------------------------------|-----------------------------------------------|
| POST   | `/fees`                | 102 (Add)  | Admin                          | Create a fee record (status: Pending)         |
| POST   | `/fees/:id/pay`         | 102 (Add)  | Admin                          | Record a Cash/QR/DD payment → creates Receipt |
| GET    | `/fees`                | 101 (Read) | Admin (all) / Student (own)    | List fee records                              |
| GET    | `/fees/completed`       | 101 (Read) | Admin (all) / Student (own)    | List completed (Paid) payments                |
| GET    | `/fees/:id`             | 101 (Read) | Admin / owning Student         | Fee record detail                             |
| GET    | `/fees/:id/receipt`     | 101 (Read) | Admin / owning Student         | Printable receipt for a paid fee              |
| PATCH  | `/fees/:id`             | 103 (Modify)| Admin                          | Modify a Pending fee record                   |
| DELETE | `/fees/:id`             | 104 (Delete)| Admin                          | Delete a Pending fee record                   |

### Example: Admin creates a fee
```bash
curl -X POST http://localhost:3000/fees \
  -H "Content-Type: application/json" \
  -H "x-role: ADMIN" -H "x-user-id: admin-1" \
  -d '{
    "studentId": "student-001",
    "studentName": "Devendra Patil",
    "amount": 5000,
    "feeType": "Tuition",
    "dueDate": "2026-5-31"
  }'
```

### Example: Admin records a payment
```bash
curl -X POST http://localhost:3000/fees/<feeId>/pay \
  -H "Content-Type: application/json" \
  -H "x-role: ADMIN" -H "x-user-id: admin-1" \
  -d '{ "mode": "Cash", "remarks": "Paid at front desk" }'
```

### Example: Student views their receipt
```bash
curl http://localhost:3000/fees/<feeId>/receipt \
  -H "x-role: STUDENT" -H "x-user-id: student-001"
```

### Example: 403 Forbidden (student attempting to create a fee)
```bash
curl -X POST http://localhost:3000/fees \
  -H "Content-Type: application/json" \
  -H "x-role: STUDENT" -H "x-user-id: student-001" \
  -d '{...}'
# -> 403 Forbidden: "Missing required permission(s): 102"
```

## Business rule: Paid requires a linked FeeReceipt

`FeesService.recordPayment()` is the **only** code path that sets `Fee.status = 'Paid'`. It:
1. Generates a unique `receiptNumber`.
2. Persists a `FeeReceipt` document linked to the fee (`feeId`).
3. Only then updates the `Fee` document: `status = 'Paid'`, `receiptId = <new receipt id>`.

Where the deployed MongoDB is a replica set, steps 2–3 run inside a Mongo transaction (`session.withTransaction`) so they succeed or fail together. Against a standalone MongoDB (transactions unsupported), the service falls back to a sequential write that still guarantees the receipt is created before the status flips to Paid.

Additional guards enforcing the rule:
- `getReceipt()` throws `400 Bad Request` if a fee's status isn't `Paid` or `receiptId` is missing.
- `update()` / `remove()` reject any fee already `Paid`, since a paid fee with a receipt is immutable through this module.
- `recordPayment()` rejects double-payment of an already-`Paid` fee.

## Project structure

```
src/
  auth/
    permission.enum.ts          # Permission codes (101/102/103/104) + role mapping
    permissions.decorator.ts    # @RequirePermissions(...)
    permissions.guard.ts        # Enforces 403 Forbidden
    identity.middleware.ts      # Simulated auth via headers -> req.user
    current-user.decorator.ts   # @CurrentUser() param decorator
    permissions.guard.spec.ts
  fees/
    schemas/fee.schema.ts
    schemas/fee-receipt.schema.ts
    dto/create-fee.dto.ts
    dto/update-fee.dto.ts
    dto/record-payment.dto.ts
    fees.service.ts             # Core business logic incl. Paid+Receipt rule
    fees.controller.ts          # RBAC-protected REST endpoints
    fees.module.ts
    fees.service.spec.ts        # Unit/integration tests (in-memory Mongo)
  app.module.ts
  main.ts
test/
  fees.e2e-spec.ts              # HTTP-level RBAC + business rule tests
  jest-e2e.json
```
