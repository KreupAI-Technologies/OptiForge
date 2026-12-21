import { ProjectFinancialsService } from '../../../src/modules/project-management/services/project-financials.service';

/** The financials widget shows the latest five transactions; "View All" asks for the full list. */
describe('ProjectFinancialsService.getFinancialBreakdown transactions', () => {
  const repo = (rows: any[]) => ({ find: jest.fn().mockResolvedValue(rows), findOne: jest.fn() });

  const build = () => {
    const invoices = Array.from({ length: 8 }, (_, i) => ({
      id: `inv-${i}`,
      invoiceNumber: `INV-${i}`,
      invoiceDate: new Date(Date.UTC(2026, 0, i + 1)),
      totalAmount: 100,
      status: 'Posted',
    }));
    const projectRepo = repo([]);
    projectRepo.findOne.mockResolvedValue({
      id: 'p1',
      projectCode: 'PRJ-1',
      budgetAllocated: 1000,
    });
    return new ProjectFinancialsService(
      projectRepo as any,
      repo(invoices) as any,
      repo([]) as any,
      repo([]) as any,
      repo([]) as any,
      repo([]) as any,
      repo([]) as any,
      {} as any,
    );
  };

  it('returns the latest five by default, newest first', async () => {
    const result = await build().getFinancialBreakdown('p1');
    expect(result.recentTransactions.map((t) => t.id)).toEqual([
      'inv-7',
      'inv-6',
      'inv-5',
      'inv-4',
      'inv-3',
    ]);
  });

  it('returns every transaction when allTransactions is set', async () => {
    const result = await build().getFinancialBreakdown('p1', { allTransactions: true });
    expect(result.recentTransactions).toHaveLength(8);
    expect(result.recentTransactions[7].id).toBe('inv-0');
  });
});
