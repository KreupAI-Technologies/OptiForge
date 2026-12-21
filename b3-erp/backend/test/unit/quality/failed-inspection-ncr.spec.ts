import {
  NCRService,
  ncrForFailedInspection,
} from '../../../src/modules/quality/services/ncr.service';
import { NCRSeverity } from '../../../src/modules/quality/entities/ncr.entity';

describe('NCR for a failed inspection', () => {
  const failed = {
    inspectionId: '11111111-1111-4111-8111-111111111111',
    inspectionNumber: 'QI-7',
    itemName: 'Steel sheet',
    quantity: 40,
    unit: 'KG',
    referenceType: 'goods_receipt',
    reason: 'Thickness out of tolerance',
    defects: [
      { type: 'major', quantity: 3, severity: 'major' },
      { type: 'minor', quantity: 0, severity: 'minor' },
    ],
    userId: 'qc.lead',
  };

  it('describes the failure and takes the worst defect as severity', () => {
    const d = ncrForFailedInspection(failed);
    expect(d.title).toBe('Failed inspection QI-7: Steel sheet (40 KG)');
    expect(d.source).toBe('inspection: supplier QI-7');
    expect(d.severity).toBe(NCRSeverity.MAJOR);
    expect(d.description).toContain('Reason: Thickness out of tolerance');
    expect(d.description).toContain('Defects: 3 major');
    expect(d.reportedBy).toBe('qc.lead');
    expect(
      ncrForFailedInspection({
        ...failed,
        defects: [{ type: 'c', quantity: 1, severity: 'critical' }],
      }).severity,
    ).toBe(NCRSeverity.CRITICAL);
    expect(ncrForFailedInspection({ inspectionId: 'x', inspectionNumber: 'QI-8' }).severity).toBe(
      NCRSeverity.MAJOR,
    );
  });

  it('raises once per inspection', async () => {
    let stored: any = null;
    const repo: any = { findOne: jest.fn(async () => stored) };
    const svc = new NCRService(repo);
    jest.spyOn(svc, 'create').mockImplementation(async (dto: any) => {
      stored = { ...dto, id: 'n1', ncrNumber: 'NCR-2026-001' };
      return stored;
    });
    const first = await svc.raiseForFailedInspection(failed);
    const second = await svc.raiseForFailedInspection(failed);
    expect(first.created).toBe(true);
    expect(second).toMatchObject({
      created: false,
      ncr: { ncrNumber: 'NCR-2026-001', inspectionId: failed.inspectionId },
    });
    expect(svc.create).toHaveBeenCalledTimes(1);
  });
});
