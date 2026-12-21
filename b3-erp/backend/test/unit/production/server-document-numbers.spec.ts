/**
 * Document numbers are the server's: production NCRs, schedule lines and
 * quality non-conformances get their number on create, a client-sent one is
 * ignored, and an update cannot change it.
 */
jest.mock('../../../src/common/numbering', () => ({
  nextDocumentNumber: jest.fn(
    async (_repo: unknown, field: string, opts: { format: (n: number) => string }) =>
      `${field}:${opts.format(7)}`,
  ),
}));

import { NcrService } from '../../../src/modules/production/services/ncr.service';
import { ScheduleLineService } from '../../../src/modules/production/services/schedule-line.service';
import { NonConformanceService } from '../../../src/modules/quality/services/non-conformance.service';

function repo(existing: Record<string, unknown> = {}) {
  return {
    create: jest.fn((x: object) => ({ ...x })),
    save: jest.fn(async (x: object) => ({ id: 'id-1', ...x })),
    findOne: jest.fn(async () => ({ id: 'id-1', ...existing })),
  };
}

const year = new Date().getFullYear();

describe('server-assigned document numbers', () => {
  it('numbers a production NCR and ignores the client number', async () => {
    const r = repo();
    const saved = await new NcrService(r as any).create({
      ncrNumber: 'NCR-FAKE',
      title: 'x',
    } as any);
    expect(saved.ncrNumber).toBe(`ncrNumber:PNCR-${year}-0007`);
  });

  it('keeps the NCR number on update', async () => {
    const r = repo({ ncrNumber: 'PNCR-2026-0001' });
    const saved = await new NcrService(r as any).update('id-1', {
      ncrNumber: 'X',
      title: 't',
    } as any);
    expect(saved.ncrNumber).toBe('PNCR-2026-0001');
    expect((saved as any).title).toBe('t');
  });

  it('numbers a schedule line and keeps it on update', async () => {
    const r = repo({ scheduleCode: 'SCH-2026-0003' });
    const svc = new ScheduleLineService(r as any);
    expect((await svc.create({ scheduleCode: 'SCH-2026-1111' } as any)).scheduleCode).toBe(
      `scheduleCode:SCH-${year}-0007`,
    );
    expect((await svc.update('id-1', { scheduleCode: 'Y' } as any)).scheduleCode).toBe(
      'SCH-2026-0003',
    );
  });

  it('numbers a quality non-conformance without a client number', async () => {
    const r = repo();
    const svc = new NonConformanceService(r as any);
    const created: any = await svc.create({
      title: 't',
      description: 'd',
      ncrType: 'Product',
      severity: 'Minor',
      reportedDate: '2026-12-19',
    } as any);
    expect(r.create).toHaveBeenCalledWith(
      expect.objectContaining({ ncrNumber: `ncrNumber:NC-${year}-0007` }),
    );
    expect(created).toBeDefined();
    await svc.create({ ncrNumber: 'NCR-CLIENT', title: 't' } as any);
    expect(r.create).toHaveBeenLastCalledWith(
      expect.objectContaining({ ncrNumber: `ncrNumber:NC-${year}-0007` }),
    );
  });
});
