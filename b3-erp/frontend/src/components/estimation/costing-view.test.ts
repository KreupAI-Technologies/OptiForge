import { costingEvents, costLines } from './costing-view';

describe('costing-view', () => {
  it('turns breakdowns into lines', () => {
    const lines = costLines({
      materialCostBreakdown: [{ categoryName: 'Steel', amount: 500, items: [{ itemName: 'SS304 sheet', quantity: 2, unitCost: 250, totalCost: 500 }] }, { categoryName: 'Misc', amount: 40 }],
      laborCostBreakdown: [{ roleName: 'Welder', hours: 10, hourlyRate: 300, totalCost: 3000 }],
    });
    expect(lines.map((l) => [l.category, l.description, l.totalCost])).toEqual([
      ['materials', 'SS304 sheet', 500],
      ['materials', 'Misc', 40],
      ['labor', 'Welder', 3000],
    ]);
  });

  it('lists recorded steps newest first', () => {
    const ev = costingEvents({ createdAt: '2026-12-01', submittedAt: '2026-12-02', submittedBy: 'asha', approvedAt: '2026-12-03', approvedBy: 'ravi', status: 'Rejected', updatedAt: '2026-12-04' });
    expect(ev.map((e) => e.title)).toEqual(['Last updated', 'Rejected', 'Submitted for approval', 'Estimate created']);
  });
});
