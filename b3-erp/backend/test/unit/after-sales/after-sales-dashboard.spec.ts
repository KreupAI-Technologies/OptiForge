import { afterSalesDashboard } from '../../../src/modules/after-sales-service/services/after-sales-dashboard';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const today = new Date(2026, 11, 19, 10);
const d = (y: number, m: number, day: number) => new Date(y, m - 1, day, 12);

describe('afterSalesDashboard', () => {
  const result = afterSalesDashboard({
    today,
    monthLabels: MONTHS,
    contracts: [
      {
        status: 'active',
        startDate: '2026-01-01',
        endDate: '2027-01-10',
        totalAmount: '100000',
        createdAt: d(2026, 12, 2),
      },
      {
        status: 'active',
        startDate: '2026-06-01',
        endDate: '2027-06-01',
        totalAmount: 50000,
        createdAt: d(2026, 11, 5),
      },
      {
        status: 'active',
        startDate: '2025-01-01',
        endDate: '2026-12-01',
        totalAmount: 999,
        createdAt: d(2025, 1, 1),
      }, // lapsed
      {
        status: 'draft',
        startDate: null,
        endDate: null,
        totalAmount: 5,
        createdAt: d(2026, 12, 3),
      },
    ],
    warranties: [
      { status: 'active', warrantyEndDate: '2027-03-01' },
      { status: 'active', warrantyEndDate: '2026-10-01', extendedWarrantyEnd: '2027-10-01' },
      { status: 'active', warrantyEndDate: '2026-10-01' },
      { status: 'void', warrantyEndDate: '2030-01-01' },
    ],
    claims: [
      { status: 'submitted', claimDate: d(2026, 12, 1) },
      { status: 'approved', claimDate: d(2026, 11, 1) },
    ],
    requests: [
      {
        status: 'open',
        priority: 'critical',
        createdAt: d(2026, 12, 18),
        completedAt: null,
        slaStatus: 'at_risk',
      },
      {
        status: 'in_progress',
        priority: 'high',
        createdAt: d(2026, 12, 10),
        completedAt: null,
        slaStatus: 'breached',
      },
      {
        status: 'resolved',
        priority: 'medium',
        createdAt: d(2026, 12, 1),
        completedAt: d(2026, 12, 2),
        slaStatus: 'met',
      },
      {
        status: 'closed',
        priority: 'low',
        createdAt: d(2026, 11, 1),
        completedAt: d(2026, 11, 3),
        slaStatus: 'met',
      },
      {
        status: 'closed',
        priority: 'low',
        createdAt: d(2026, 11, 4),
        completedAt: d(2026, 11, 20),
        slaStatus: 'breached',
      },
    ],
    installations: [
      { status: 'scheduled', scheduledDate: d(2026, 12, 22) },
      { status: 'in_progress', scheduledDate: null },
      { status: 'completed', scheduledDate: null },
    ],
    jobs: [
      { status: 'dispatched', scheduledDate: d(2026, 12, 19), actualEndTime: null },
      { status: 'completed', scheduledDate: d(2026, 12, 5), actualEndTime: d(2026, 12, 5) },
      { status: 'completed', scheduledDate: d(2026, 11, 5), actualEndTime: d(2026, 11, 5) },
    ],
    invoices: [
      {
        status: 'paid',
        invoiceDate: d(2026, 12, 5),
        dueDate: '2026-12-20',
        grandTotal: '1000',
        amountPaid: '1000',
        balanceDue: '0',
      },
      {
        status: 'posted',
        invoiceDate: d(2026, 11, 5),
        dueDate: '2026-12-05',
        grandTotal: '500',
        amountPaid: '0',
        balanceDue: '500',
      },
      {
        status: 'partially_paid',
        invoiceDate: d(2026, 7, 5),
        dueDate: '2027-01-05',
        grandTotal: '300',
        amountPaid: '100',
        balanceDue: '200',
      },
      {
        status: 'draft',
        invoiceDate: d(2026, 12, 6),
        dueDate: null,
        grandTotal: '9999',
        amountPaid: null,
        balanceDue: null,
      },
    ],
  });

  it('counts contracts in force and their value', () => {
    expect(result.contracts).toEqual({ active: 2, value: 150000, expiringIn30Days: 1 });
  });

  it('counts live warranties (extended end counts) and claims', () => {
    expect(result.warranties).toEqual({ active: 2, claims: 2, openClaims: 1 });
  });

  it('counts open tickets with their SLA state', () => {
    expect(result.tickets).toEqual({ open: 2, critical: 1, atRisk: 1, breachedOpen: 1 });
    expect(result.installations).toEqual({ scheduled: 1, inProgress: 1, pending: 0 });
    expect(result.fieldService).toEqual({ active: 1, completedThisMonth: 1 });
  });

  it('bills only posted invoices and flags overdue balances', () => {
    expect(result.billing).toEqual({
      invoiced: 1800,
      collected: 1100,
      outstanding: 700,
      overdue: 1,
    });
    expect(result.revenueByMonth).toEqual([
      { month: 'Jul', amount: 300 },
      { month: 'Aug', amount: 0 },
      { month: 'Sep', amount: 0 },
      { month: 'Oct', amount: 0 },
      { month: 'Nov', amount: 500 },
      { month: 'Dec', amount: 1000 },
    ]);
  });

  it('compares this calendar month with the last', () => {
    // contracts created: Dec 2 (Dec 3 draft) vs Nov 1 => +100%; tickets 3 vs 2 => +50%;
    // revenue 1000 vs 500 => +100%; SLA Dec 100% vs Nov 50% => +50 points.
    expect(result.trends).toEqual({ contracts: 100, tickets: 50, revenue: 100, slaPoints: 50 });
  });
});
