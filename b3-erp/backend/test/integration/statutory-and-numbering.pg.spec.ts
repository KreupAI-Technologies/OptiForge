import 'reflect-metadata';
import { BadRequestException, ConflictException } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { nextPurchaseRequisitionNumber } from '../../src/common/numbering';
import { TenantContext } from '../../src/common/tenancy/tenant-context';
import {
  GstReturn,
  TdsChallan,
  TdsReturn,
} from '../../src/modules/finance/entities/statutory-return.entity';
import { GstReturnService } from '../../src/modules/finance/services/gst-return.service';
import { TdsReturnService } from '../../src/modules/finance/services/tds-return.service';
import { PurchaseRequisition } from '../../src/modules/procurement/entities/purchase-requisition.entity';
import { PurchaseRequisitionService } from '../../src/modules/procurement/services/purchase-requisition.service';

/**
 * Filing records keep the reference the portal issued (they used to invent a
 * random acknowledgement), and purchase requisitions share one locked
 * PR-YYYYMM-NNNNN series. Set TENANT_TEST_DATABASE_URL to run it.
 */
const url = process.env.TENANT_TEST_DATABASE_URL;
const describePg = url ? describe : describe.skip;

describePg('Statutory filings and document numbers on a real PostgreSQL', () => {
  let ds: DataSource;
  let gst: GstReturnService;
  let tds: TdsReturnService;
  let prs: PurchaseRequisitionService;

  beforeAll(async () => {
    ds = new DataSource({
      type: 'postgres',
      url,
      entities: [GstReturn, TdsReturn, TdsChallan, PurchaseRequisition],
      synchronize: true,
      dropSchema: true,
    });
    await ds.initialize();
    await ds.query(`DO $$ DECLARE r record; BEGIN
      FOR r IN SELECT column_name FROM information_schema.columns
               WHERE table_name = 'purchase_requisitions' AND is_nullable = 'NO' AND column_default IS NULL
                 AND column_name NOT IN ('id', 'prNumber') LOOP
        EXECUTE format('ALTER TABLE purchase_requisitions ALTER COLUMN %I DROP NOT NULL', r.column_name);
      END LOOP; END $$;`);
    gst = new GstReturnService(ds.getRepository(GstReturn));
    tds = new TdsReturnService(ds.getRepository(TdsReturn), ds.getRepository(TdsChallan));
    prs = new PurchaseRequisitionService(ds.getRepository(PurchaseRequisition));
  });

  afterAll(async () => {
    await ds?.destroy();
  });

  it('records a GST return as filed only with the portal ARN', async () => {
    const draft = await gst.fileReturn({
      returnType: 'GSTR-3B',
      period: '2026-11',
      outputTax: 100,
      inputTax: 40,
    });
    expect(draft.status).toBe('Ready to File');
    expect(draft.ackNo ?? null).toBeNull();

    const filed = await gst.fileReturn({
      returnType: 'GSTR-3B',
      period: '2026-11',
      ackNo: ' aa271120261234567 ',
      filedDate: '2026-12-10',
    });
    expect(filed).toMatchObject({ status: 'Filed', ackNo: 'AA271120261234567' });
    expect(new Date(filed.filedDate).toISOString().slice(0, 10)).toBe('2026-12-10');

    await expect(
      gst.fileReturn({ returnType: 'GSTR-3B', period: '2026-11', ackNo: 'AA2711202699999' }),
    ).rejects.toBeInstanceOf(ConflictException);
    await expect(
      gst.fileReturn({ returnType: 'GSTR-1', period: '2026-11', ackNo: 'x' }),
    ).rejects.toBeInstanceOf(BadRequestException);
    await expect(
      gst.fileReturn({
        returnType: 'GSTR-1',
        period: '2026-11',
        ackNo: 'AA27112026000',
        filedDate: '2999-01-01',
      }),
    ).rejects.toThrow(/future/);
  });

  it('records a TDS return as filed only with the TRACES token, and needs the bank challan number', async () => {
    expect((await tds.fileReturn({ formType: '26Q', quarter: 'Q2-2026' })).status).toBe(
      'Ready to File',
    );
    const filed = await tds.fileReturn({
      formType: '26Q',
      quarter: 'Q2-2026',
      acknowledgementNumber: '123456789012345',
    });
    expect(filed).toMatchObject({ status: 'Filed', acknowledgementNumber: '123456789012345' });

    await expect(tds.createChallan({ section: '194C', amount: 5000 })).rejects.toThrow(
      /challanNumber is required/,
    );
    const ch = await tds.createChallan({
      section: '194C',
      amount: 5000,
      challanNumber: '00511',
      challanDate: '2026-12-07',
    });
    expect(ch.challanNumber).toBe('00511');
  });

  it('gives purchase requisitions one gap-safe series, even under concurrency', async () => {
    const first = await prs.create({ items: [{ estimatedTotal: 10 }] } as any);
    expect(first.prNumber).toMatch(/^PR-\d{6}-00001$/);

    // Ten creations at once, mixing the service with another raiser (MRP, reorder).
    const results = await Promise.all([
      ...Array.from({ length: 5 }, () =>
        prs.create({ items: [{ estimatedTotal: 1 }] } as any).then((r) => r.prNumber),
      ),
      ...Array.from({ length: 5 }, () =>
        ds.transaction((m) =>
          nextPurchaseRequisitionNumber(m).then(async (n) => {
            await m.getRepository(PurchaseRequisition).save({ prNumber: n } as any);
            return n;
          }),
        ),
      ),
    ]);
    expect(new Set(results).size).toBe(10);
    const tails = results.map((n) => Number(n.slice(-5))).sort((a, b) => a - b);
    expect(tails).toEqual([2, 3, 4, 5, 6, 7, 8, 9, 10, 11]);

    // A deleted number is not reused.
    await ds.getRepository(PurchaseRequisition).delete({ prNumber: first.prNumber });
    const next = await prs.create({ items: [] } as any);
    expect(next.prNumber.endsWith('00012')).toBe(true);
  });

  it('numbers each company in its own series, and two companies may hold the same number', async () => {
    const A = '00000000-0000-4000-8000-00000000000a';
    const B = '00000000-0000-4000-8000-00000000000b';
    const raise = (companyId: string) =>
      TenantContext.run({ companyId, isSystemAdmin: false }, () =>
        ds.transaction((m) =>
          nextPurchaseRequisitionNumber(m).then(async (n) => {
            await m.getRepository(PurchaseRequisition).save({ prNumber: n, companyId } as any);
            return n;
          }),
        ),
      );
    const [a1, b1] = await Promise.all([raise(A), raise(B)]);
    expect(a1.slice(-5)).toBe('00001');
    expect(b1).toBe(a1);
    const [a2, a3, b2] = await Promise.all([raise(A), raise(A), raise(B)]);
    expect([a2, a3].map((n) => n.slice(-5)).sort()).toEqual(['00002', '00003']);
    expect(b2.slice(-5)).toBe('00002');
  });
});
