import 'reflect-metadata';
import { DataSource } from 'typeorm';
import { installTenantQueryFilter, TenantSubscriber } from '../../src/common/tenancy';
import { TenantContext } from '../../src/common/tenancy/tenant-context';
import { ENTITIES_GLOB, MIGRATIONS_GLOB, MIGRATIONS_TABLE } from '../../src/database/data-source';
import { ExpenseApprovalRule } from '../../src/modules/hr/entities/expense-approval-rule.entity';
import { ExpenseCategory } from '../../src/modules/hr/entities/expense-category.entity';
import { ExpenseClaim } from '../../src/modules/hr/entities/expense-claim.entity';
import { TravelAdvance } from '../../src/modules/hr/entities/travel-advance.entity';
import { TravelRequest } from '../../src/modules/hr/entities/travel-request.entity';
import { ExpenseClaimService } from '../../src/modules/hr/services/expense-claim.service';
import { TravelAdvanceService } from '../../src/modules/hr/services/travel-advance.service';
import { TravelRequestService } from '../../src/modules/hr/services/travel-request.service';

/**
 * GAP-23 HR expenses and travel: claims, travel requests and advances are
 * approved by someone other than who raised them, move only along their
 * workflow, and stay inside their company.
 */
const baseUrl = process.env.TENANT_TEST_DATABASE_URL;
const describePg = baseUrl ? describe : describe.skip;
const DB = 'hr_expenses_it';
const A = '00000000-0000-4000-8000-0000000000a1';
const B = '00000000-0000-4000-8000-0000000000b2';
const as = <T>(username: string, fn: () => Promise<T>, companyId = A) =>
  TenantContext.run({ companyId, userId: username, username, isSystemAdmin: false }, fn);
const emp = <T>(fn: () => Promise<T>) => as('emp', fn);
const mgr = <T>(fn: () => Promise<T>) => as('mgr', fn);

describePg('HR expenses and travel', () => {
  jest.setTimeout(300_000);
  let admin: DataSource;
  let ds: DataSource;
  let claims: ExpenseClaimService;
  let trips: TravelRequestService;
  let advances: TravelAdvanceService;
  const url = () => {
    const u = new URL(baseUrl!);
    u.pathname = `/${DB}`;
    return u.toString();
  };

  beforeAll(async () => {
    admin = new DataSource({ type: 'postgres', url: baseUrl });
    await admin.initialize();
    await admin.query(`DROP DATABASE IF EXISTS ${DB} WITH (FORCE)`);
    await admin.query(`CREATE DATABASE ${DB}`);
    installTenantQueryFilter();
    ds = new DataSource({
      type: 'postgres',
      url: url(),
      entities: [ENTITIES_GLOB],
      migrations: [MIGRATIONS_GLOB],
      migrationsTableName: MIGRATIONS_TABLE,
      subscribers: [TenantSubscriber],
      extra: { max: 8 },
    });
    await ds.initialize();
    await ds.runMigrations({ transaction: 'each' });
    await ds.query(
      `INSERT INTO core_companies (id, name, "taxId") VALUES ($1, 'Company A', $2), ($3, 'Company B', $4)`,
      [A, A, B, B],
    );
    claims = new ExpenseClaimService(
      ds.getRepository(ExpenseClaim),
      ds.getRepository(ExpenseCategory),
      ds.getRepository(ExpenseApprovalRule),
      ds,
    );
    trips = new TravelRequestService(ds.getRepository(TravelRequest));
    advances = new TravelAdvanceService(
      ds.getRepository(TravelAdvance),
      ds.getRepository(TravelRequest),
    );
  });

  afterAll(async () => {
    await ds?.destroy();
    if (admin?.isInitialized) {
      await admin.query(`DROP DATABASE IF EXISTS ${DB} WITH (FORCE)`);
      await admin.destroy();
    }
  });

  it('runs a claim from draft through rejection, resubmission, approval and payment', async () => {
    const c = await emp(() =>
      claims.create({
        companyId: A,
        status: 'draft',
        employeeName: 'Asha',
        category: 'Meals',
        amount: 1200,
        approver: 'emp',
      } as any),
    );
    expect(c.status).toBe('draft');
    expect(c.claimNumber).toMatch(/^EXP-\d{4}-00001$/);
    expect(c.approver).toBeFalsy();
    await expect(
      emp(() => claims.create({ companyId: A, employeeName: 'Asha', amount: 0 })),
    ).rejects.toThrow(/more than zero/);

    await emp(() => claims.submit(c.id));
    await expect(emp(() => claims.update(c.id, { amount: 5 }))).rejects.toThrow(/can't be edited/);
    await expect(emp(() => claims.approve(c.id))).rejects.toThrow();
    await expect(mgr(() => claims.reject(c.id, ' '))).rejects.toThrow(/why/);
    await mgr(() => claims.reject(c.id, 'Attach the bill'));
    await emp(() => claims.update(c.id, { amount: 1100, receiptAttached: true }));
    const again = await emp(() => claims.submit(c.id));
    expect(again.rejectionReason).toBeNull();

    await expect(
      mgr(() => claims.pay(c.id, { paymentMethod: 'bank_transfer', paymentReference: 'UTR1' })),
    ).rejects.toThrow(/pending/);
    const ok = await mgr(() => claims.approve(c.id));
    expect(ok.approver).toBe('mgr');
    await expect(mgr(() => claims.approve(c.id))).rejects.toThrow(/approved/);
    const paid = await mgr(() =>
      claims.pay(c.id, { paymentMethod: 'bank_transfer', paymentReference: 'UTR1' }),
    );
    expect(paid.status).toBe('paid');
    expect(Number(paid.netPayable)).toBe(1100);
    await expect(emp(() => claims.remove(c.id))).rejects.toThrow(/draft/);

    expect(await as('x', () => claims.findAll(B))).toHaveLength(0);
    await expect(as('x', () => claims.findOne(c.id), B)).rejects.toThrow(/not found/);
  });

  it('approves a trip, then advances against it and settles the balance', async () => {
    await expect(
      emp(() =>
        trips.create({
          companyId: A,
          employeeName: 'Asha',
          toLocation: 'Pune',
          startDate: '2027-01-10',
          endDate: '2027-01-08',
        }),
      ),
    ).rejects.toThrow(/before it starts/);
    const t = await emp(() =>
      trips.create({
        companyId: A,
        employeeName: 'Asha',
        toLocation: 'Pune',
        startDate: '2027-01-10',
        endDate: '2027-01-12',
        estimatedCost: 20000,
      }),
    );
    expect(t.status).toBe('pending');
    expect(t.duration).toBe(3);
    expect(t.requestNumber).toMatch(/^TR-/);

    await expect(
      emp(() => advances.create({ companyId: A, travelRequestId: t.id, advanceAmount: 5000 })),
    ).rejects.toThrow(/approved trip/);
    await expect(emp(() => trips.approve(t.id))).rejects.toThrow();
    await mgr(() => trips.approve(t.id));

    await expect(
      emp(() => advances.create({ companyId: A, travelRequestId: t.id, advanceAmount: 25000 })),
    ).rejects.toThrow(/estimated cost/);
    const a = await emp(() =>
      advances.create({ companyId: A, tripNumber: t.requestNumber, advanceAmount: 8000 }),
    );
    expect(a.travelRequestId).toBe(t.id);
    expect(a.destination).toBe('Pune');
    await expect(
      emp(() => advances.create({ companyId: A, travelRequestId: t.id, advanceAmount: 1000 })),
    ).rejects.toThrow(/already has/);

    await expect(mgr(() => advances.disburse(a.id, { paymentReference: 'UTR9' }))).rejects.toThrow(
      /pending/,
    );
    await expect(emp(() => advances.approve(a.id))).rejects.toThrow();
    await mgr(() => advances.approve(a.id));
    await mgr(() => advances.disburse(a.id, { paymentReference: 'UTR9' }));
    const s = await mgr(() => advances.settle(a.id, { expensesSubmitted: 9500 }));
    expect(s.status).toBe('settled');
    expect(Number(s.balanceAmount)).toBe(-1500);

    await emp(() => trips.complete(t.id));
    await expect(emp(() => trips.cancel(t.id))).rejects.toThrow(/completed/);
  });
  it('enforces category policy and multi-level approval rules', async () => {
    const sys = <T>(username: string, fn: () => Promise<T>) =>
      TenantContext.run({ companyId: A, userId: username, username, isSystemAdmin: true }, fn);
    await emp(() =>
      ds.getRepository(ExpenseCategory).save({
        companyId: A,
        name: 'Hotel',
        maxAmount: 8000,
        requiresReceipt: true,
        receiptThreshold: 1000,
      } as any),
    );
    await emp(() =>
      ds.getRepository(ExpenseApprovalRule).save({
        companyId: A,
        name: 'Big hotel bills',
        category: 'Hotel',
        minAmount: 5000,
        levels: [
          { level: 1, role: 'MANAGER' },
          { level: 2, role: 'FINANCE' },
        ],
      } as any),
    );
    await expect(
      emp(() =>
        claims.create({
          companyId: A,
          employeeName: 'Asha',
          category: 'hotel',
          amount: 9000,
          receiptAttached: true,
        }),
      ),
    ).rejects.toThrow(/capped at 8000/);
    await expect(
      emp(() =>
        claims.create({ companyId: A, employeeName: 'Asha', category: 'Hotel', amount: 2000 }),
      ),
    ).rejects.toThrow(/need a receipt/);
    const small = await emp(() =>
      claims.create({ companyId: A, employeeName: 'Asha', category: 'Hotel', amount: 800 }),
    );
    expect((await mgr(() => claims.approve(small.id))).status).toBe('approved');

    const big = await emp(() =>
      claims.create({
        companyId: A,
        employeeName: 'Asha',
        category: 'Hotel',
        amount: 6000,
        receiptAttached: true,
      }),
    );
    await expect(mgr(() => claims.approve(big.id))).rejects.toThrow(
      /needs a holder of the MANAGER role/,
    );
    const l1 = await sys('boss', () => claims.approve(big.id));
    expect(l1.status).toBe('pending');
    expect(l1.approvalLevel).toBe(1);
    await expect(sys('boss', () => claims.approve(big.id))).rejects.toThrow(
      /already approved an earlier level/,
    );
    const l2 = await sys('cfo', () => claims.approve(big.id));
    expect(l2.status).toBe('approved');
    expect(l2.approvalTrail?.map((t) => t.by)).toEqual(['boss', 'cfo']);
  });
});
