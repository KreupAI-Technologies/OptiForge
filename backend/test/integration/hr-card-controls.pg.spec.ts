import 'reflect-metadata';
import { DataSource } from 'typeorm';
import { installTenantQueryFilter, TenantSubscriber } from '../../src/common/tenancy';
import { TenantContext } from '../../src/common/tenancy/tenant-context';
import { ENTITIES_GLOB, MIGRATIONS_GLOB, MIGRATIONS_TABLE } from '../../src/database/data-source';
import { CardReconciliation } from '../../src/modules/hr/entities/card-reconciliation.entity';
import { CardTransaction } from '../../src/modules/hr/entities/card-transaction.entity';
import { CorporateCard } from '../../src/modules/hr/entities/corporate-card.entity';
import { CardControlsService } from '../../src/modules/hr/cards/card-controls.service';

/**
 * GAP-23 corporate card controls: block / unblock with a reason, approve (a
 * receipt is required from 2000), reject, review, and monthly statement
 * reconciliation; company isolation.
 */
const baseUrl = process.env.TENANT_TEST_DATABASE_URL;
const describePg = baseUrl ? describe : describe.skip;
const DB = 'hr_card_controls_it';
const A = '00000000-0000-4000-8000-0000000000a1';
const B = '00000000-0000-4000-8000-0000000000b2';
const as = <T>(fn: () => Promise<T>, companyId = A) =>
  TenantContext.run({ companyId, userId: 'it', username: 'it', isSystemAdmin: false }, fn);

describePg('HR corporate card controls', () => {
  jest.setTimeout(300_000);
  let admin: DataSource;
  let ds: DataSource;
  let svc: CardControlsService;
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
    svc = new CardControlsService(
      ds.getRepository(CorporateCard),
      ds.getRepository(CardTransaction),
      ds.getRepository(CardReconciliation),
    );
  });

  afterAll(async () => {
    await ds?.destroy();
    if (admin?.isInitialized) {
      await admin.query(`DROP DATABASE IF EXISTS ${DB} WITH (FORCE)`);
      await admin.destroy();
    }
  });

  it('blocks and unblocks a card, approves, rejects and reconciles spends', async () => {
    const cards = ds.getRepository(CorporateCard);
    const txns = ds.getRepository(CardTransaction);
    const card = await as(() =>
      cards.save(
        cards.create({
          companyId: A,
          cardNumber: 'XXXX-1111',
          cardholderName: 'Ravi Shah',
          employeeCode: 'E1',
          status: 'active',
        }),
      ),
    );

    await expect(as(() => svc.block(card.id, ' '))).rejects.toThrow(/why/);
    const blocked = await as(() => svc.block(card.id, 'Lost'));
    expect([blocked.status, blocked.blockedReason, blocked.blockedBy]).toEqual([
      'blocked',
      'Lost',
      'it',
    ]);
    await expect(as(() => svc.block(card.id, 'again'))).rejects.toThrow(/already blocked/);
    const active = await as(() => svc.unblock(card.id));
    expect([active.status, active.blockedReason]).toEqual(['active', null]);
    await expect(as(() => svc.unblock(card.id))).rejects.toThrow(/Only a blocked/);

    const mk = (amount: number, day: string) =>
      as(() =>
        txns.save(
          txns.create({
            companyId: A,
            cardNumber: 'XXXX-1111',
            amount,
            transactionDate: `2026-11-${day}`,
            status: 'pending',
          }),
        ),
      );
    const small = await mk(500, '03');
    const big = await mk(5000, '10');
    const personal = await mk(1200, '15');

    expect((await as(() => svc.approve(small.id))).status).toBe('approved');
    await expect(as(() => svc.approve(small.id))).rejects.toThrow(/approved/);
    await expect(as(() => svc.approve(big.id))).rejects.toThrow(/receipt/);
    expect((await as(() => svc.review(big.id, 'Check hotel bill'))).status).toBe('under_review');
    await expect(as(() => svc.reject(personal.id, ''))).rejects.toThrow(/why/);
    expect((await as(() => svc.reject(personal.id, 'Personal spend'))).status).toBe('rejected');

    // statement matches the recorded total; the missing receipt is an issue, the rejected spend is recoverable
    let rec = await as(() =>
      svc.reconcile({ cardNumber: 'XXXX-1111', period: '2026-11', statementAmount: 6700 }),
    );
    expect(rec.reconciliationNumber).toMatch(/^CREC-202611-\d{4}$/);
    expect([
      Number(rec.recordedAmount),
      Number(rec.difference),
      rec.transactions,
      rec.reconciled,
      rec.pending,
      rec.discrepancies,
      Number(rec.recoverableAmount),
      rec.status,
    ]).toEqual([6700, 0, 3, 1, 1, 1, 1200, 'issues']);

    await as(() => svc.attachReceipt(big.id, '/attachments/r1', 'hotel.pdf'));
    expect((await as(() => svc.approve(big.id))).decidedBy).toBe('it');
    rec = await as(() => svc.refresh(rec.id, 6000));
    expect([Number(rec.difference), rec.discrepancies, rec.status]).toEqual([-700, 1, 'issues']);
    rec = await as(() => svc.refresh(rec.id, 6700));
    expect([
      rec.discrepancies,
      rec.status,
      rec.reconciledBy,
      Number(rec.recoverableAmount),
    ]).toEqual([0, 'completed', 'it', 1200]);
    await expect(
      as(() =>
        svc.reconcile({ cardNumber: 'XXXX-1111', period: '2026-11', statementAmount: 6700 }),
      ),
    ).rejects.toThrow(/already reconciled/);
    expect((await as(() => svc.list())).map((r) => r.id)).toEqual([rec.id]);

    // Statuses written by the travel-card page: unmatched keeps the month open,
    // personal is recovered, linked counts as reconciled.
    const mkS = (amount: number, status: string) =>
      as(() =>
        txns.save(
          txns.create({
            companyId: A,
            cardNumber: 'XXXX-1111',
            amount,
            transactionDate: '2026-10-05',
            status,
          }),
        ),
      );
    await mkS(300, 'unmatched');
    await mkS(400, 'personal');
    await mkS(800, 'linked');
    rec = await as(() =>
      svc.reconcile({ cardNumber: 'XXXX-1111', period: '2026-10', statementAmount: 1500 }),
    );
    expect([rec.reconciled, rec.pending, Number(rec.recoverableAmount), rec.status]).toEqual([
      1,
      1,
      400,
      'in_progress',
    ]);

    // Attaching a receipt does not undo a decision taken meanwhile.
    const raced = await mk(3000, '20');
    await txns.update({ id: raced.id }, { status: 'rejected' } as any);
    await expect(as(() => svc.attachReceipt(raced.id, '/attachments/r2'))).rejects.toThrow(
      /rejected/,
    );
  });

  it('keeps cards, transactions and reconciliations per company', async () => {
    const card = await as(() =>
      ds.getRepository(CorporateCard).findOneByOrFail({ cardNumber: 'XXXX-1111' }),
    );
    await expect(as(() => svc.block(card.id, 'x'), B)).rejects.toThrow(/not found/i);
    await expect(
      as(
        () => svc.reconcile({ cardNumber: 'XXXX-1111', period: '2026-11', statementAmount: 1 }),
        B,
      ),
    ).rejects.toThrow(/No card/);
    expect(await as(() => svc.list(), B)).toEqual([]);
  });
});
