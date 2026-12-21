import 'reflect-metadata';
import { ConflictException } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { AppDocument, AppDocumentCounter, DocumentStore } from '../../src/common/persistence';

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

  it('keeps records across collection instances (i.e. across restarts)', async () => {
    await store
      .collection<any>('probe-invoices')
      .insert({ id: 'INV-1', customerName: 'Acme', invoiceDate: new Date() });
    const afterRestart = store.collection<any>('probe-invoices');
    const found: any = await afterRestart.get('INV-1');
    expect(found?.customerName).toBe('Acme');
    expect(found?.invoiceDate).toBeInstanceOf(Date);
  });

  it('hands out unique numbers under concurrency', async () => {
    const col = store.collection<any>('probe-numbers');
    const made = await Promise.all(Array.from({ length: 10 }, () => col.nextNumber()));
    expect(new Set(made).size).toBe(10);
  });

  it('refuses a write from a stale read', async () => {
    const invoice = await store
      .collection<any>('probe-stale')
      .insert({ id: 'INV-2', paidAmount: 0 });
    const collection = store.collection<any>('probe-stale');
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
});
