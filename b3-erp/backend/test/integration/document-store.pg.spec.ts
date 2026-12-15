import 'reflect-metadata';
import { ConflictException } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { AppDocument, AppDocumentCounter, DocumentStore } from '../../src/common/persistence';
import { ServiceBillingService } from '../../src/modules/after-sales-service/service-billing/service-billing.service';
import { ServiceRequestsService } from '../../src/modules/after-sales-service/service-requests/service-requests.service';
import { WarrantiesService } from '../../src/modules/after-sales-service/warranties/warranties.service';

/**
 * Formerly in-memory after-sales services, now stored in app_documents, on a
 * real PostgreSQL. Set TENANT_TEST_DATABASE_URL to run it.
 */
const url = process.env.TENANT_TEST_DATABASE_URL;
const describePg = url ? describe : describe.skip;

describePg('DocumentStore and after-sales services on a real PostgreSQL', () => {
  let ds: DataSource;
  let store: DocumentStore;

  beforeAll(async () => {
    ds = new DataSource({
      type: 'postgres',
      url,
      entities: [AppDocument, AppDocumentCounter],
      synchronize: true,
      dropSchema: true,
    });
    await ds.initialize();
    store = new DocumentStore(ds.getRepository(AppDocument), ds.getRepository(AppDocumentCounter));
  });

  afterAll(async () => {
    await ds?.destroy();
  });

  it('keeps records across service instances (i.e. across restarts)', async () => {
    const first = new ServiceRequestsService(store);
    const created = await first.create({
      customerId: 'C1',
      description: 'Oven not heating',
      priority: 'p2_high',
    } as any);
    expect(created.id).toMatch(/^SR-\d{6}$/);

    const afterRestart = new ServiceRequestsService(store);
    const found = await afterRestart.findOne(created.id);
    expect(found?.description).toBe('Oven not heating');
    expect(found?.responseDeadline).toBeInstanceOf(Date);

    await afterRestart.acknowledgeRequest(created.id, 'tech-1');
    expect((await first.findOne(created.id))?.status).toBe('acknowledged');
    expect((await first.getSLADashboard()).totalRequests).toBe(1);
  });

  it('hands out unique numbers under concurrency', async () => {
    const svc = new ServiceRequestsService(store);
    const made = await Promise.all(
      Array.from({ length: 10 }, () => svc.create({ customerId: 'C2', description: 'x' } as any)),
    );
    expect(new Set(made.map((r) => r.id)).size).toBe(10);
  });

  it('records payments and refuses a write from a stale read', async () => {
    const billing = new ServiceBillingService(store);
    const invoice = await billing.createInvoice({
      customerId: 'C1',
      customerName: 'Acme',
      invoiceType: 'service',
      totalAmount: 1000,
      lineItems: [{ description: 'Repair', itemType: 'labor', quantity: 1, unitPrice: 1000 }],
      invoiceDate: new Date(),
      dueDate: new Date(Date.now() + 86_400_000),
    } as any);

    await billing.recordPayment(invoice.id, {
      amount: 400,
      paymentMethod: 'bank',
      paymentDate: new Date(),
      recordedBy: 'u1',
    });
    const after = await billing.findOneInvoice(invoice.id);
    expect(after?.paidAmount).toBe(400);
    expect((await billing.getPaymentHistory('C1')).length).toBe(1);

    const collection = store.collection<any>('after-sales.service-invoices');
    const a = await collection.get(invoice.id);
    const b = await collection.get(invoice.id);
    a.paidAmount = 1000;
    await collection.save(a);
    b.paidAmount = 999;
    await expect(collection.save(b)).rejects.toBeInstanceOf(ConflictException);
    expect((await collection.get(invoice.id)).paidAmount).toBe(1000);
    // The usual spread update keeps the loaded version and stays checked.
    const c = await collection.get(invoice.id);
    const d = await collection.get(invoice.id);
    await collection.save({ ...c, paidAmount: 10 });
    await expect(collection.save({ ...d, paidAmount: 20 })).rejects.toBeInstanceOf(
      ConflictException,
    );
    expect(JSON.stringify({ ...c })).not.toContain('documentVersion');
  });

  it('rolls back every write of a failed transaction', async () => {
    const col = store.collection<any>('tx-probe');
    await col.insert({ id: 'a', n: 1 });
    await expect(
      store.transaction(async (tx) => {
        const t = tx.collection<any>('tx-probe');
        const a = await t.get('a');
        await t.save({ ...a, n: 2 });
        await t.insert({ id: 'b', n: 1 });
        throw new Error('boom');
      }),
    ).rejects.toThrow('boom');
    expect((await col.get('a')).n).toBe(1);
    expect(await col.get('b')).toBeNull();
  });

  it('no longer seeds demo warranty claims', async () => {
    const warranties = new WarrantiesService(store);
    expect(await warranties.findAllClaims()).toEqual([]);
  });

  it('records a warranty claim and its count together', async () => {
    const svc = new WarrantiesService(store);
    const w = await svc.create({ customerId: 'C9', productId: 'P1', durationMonths: 12 } as any);
    const claim = await svc.createClaim(w.id, { issueDescription: 'x' } as any);
    expect(claim?.id).toMatch(/^CLAIM-/);
    expect((await svc.findOne(w.id))?.totalClaims).toBe(1);
    await svc.closeClaim(claim!.id, 'fixed', 'tech', 500);
    expect((await svc.findOne(w.id))?.totalClaimCost).toBe(500);
  });
});
