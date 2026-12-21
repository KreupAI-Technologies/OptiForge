import { BadRequestException } from '@nestjs/common';
import { TenantContext } from '../../../src/common/tenancy/tenant-context';
import { ComplianceService } from '../../../src/modules/compliance/compliance.service';

/** GAP-23 Compliance: "Generate Report" stores a snapshot of the tenant's own requests. */
describe('ComplianceService.generateReport', () => {
  const yesterday = new Date(Date.now() - 2 * 86_400_000);
  const prisma = {
    complianceDataRequest: {
      findMany: jest.fn().mockResolvedValue([
        {
          reference: 'DSR-1',
          subject_name: 'A',
          request_type: 'access',
          status: 'open',
          deadline_at: yesterday,
        },
        {
          reference: 'DSR-2',
          subject_name: 'B',
          request_type: 'erasure',
          status: 'completed',
          deadline_at: yesterday,
        },
      ]),
    },
    complianceRegReport: {
      findMany: jest.fn().mockResolvedValue([{ report_type: 'GDPR' }]),
      create: jest.fn().mockImplementation(({ data }) => Promise.resolve({ id: 'r1', ...data })),
    },
  };
  const svc = new ComplianceService(prisma as any);
  const run = <T>(fn: () => Promise<T>) =>
    TenantContext.run(
      { companyId: 'co-1', userId: 'u1', username: 'auditor', isSystemAdmin: false },
      fn,
    );

  it('rejects unsupported report types', async () => {
    await expect(run(() => svc.generateReport('Tax'))).rejects.toBeInstanceOf(BadRequestException);
  });

  it('scopes to the tenant and records counts, overdue requests and the author', async () => {
    const report: any = await run(() => svc.generateReport('Internal'));
    expect(prisma.complianceDataRequest.findMany.mock.calls[0][0].where).toEqual({
      company_id: 'co-1',
    });
    expect(report.company_id).toBe('co-1');
    expect(report.generated_by).toBe('auditor');
    const snap = JSON.parse(report.notes);
    expect(snap.dataSubjectRequests.total).toBe(2);
    expect(snap.dataSubjectRequests.overdueCount).toBe(1);
    expect(snap.overdueRequests[0].reference).toBe('DSR-1');
    expect(snap.reportsOnFile).toEqual({ GDPR: 1 });
  });
});
