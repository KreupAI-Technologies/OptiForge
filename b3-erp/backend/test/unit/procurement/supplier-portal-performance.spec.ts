import { supplierPortalPerformance } from '../../../src/modules/procurement/services/supplier-portal-performance';

const LABELS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const today = new Date(2026, 11, 19, 15, 0); // Saturday

const orders = [
  {
    id: 'p1',
    poNumber: 'PO-1',
    status: 'Approved',
    poDate: '2026-12-15',
    deliveryDate: '2026-12-18',
    totalAmount: 1000,
  },
  {
    id: 'p2',
    poNumber: 'PO-2',
    status: 'Fully Received',
    poDate: '2026-11-02',
    deliveryDate: '2026-11-10',
    totalAmount: 500,
  },
  {
    id: 'p3',
    poNumber: 'PO-3',
    status: 'Closed',
    poDate: '2025-03-01',
    deliveryDate: '2025-03-10',
    totalAmount: 750,
  },
  { id: 'p4', poNumber: 'PO-4', status: 'Draft', poDate: '2026-12-16', totalAmount: 9999 },
  {
    id: 'p5',
    poNumber: 'PO-5',
    status: 'Submitted',
    poDate: '2026-12-08',
    deliveryDate: '2027-01-10',
    totalAmount: 300,
  },
];
const receipts = [
  {
    grnNumber: 'GRN-1',
    purchaseOrderId: 'p2',
    purchaseOrderNumber: 'PO-2',
    status: 'Accepted',
    grnDate: '2026-11-12',
    totalAcceptedAmount: 450,
    totalRejectedAmount: 50,
  },
  {
    grnNumber: 'GRN-0',
    purchaseOrderId: 'p3',
    status: 'Accepted',
    grnDate: '2025-03-09',
    totalAcceptedAmount: 750,
    totalRejectedAmount: 0,
  },
];

describe('supplier portal performance', () => {
  const r = supplierPortalPerformance({
    orders,
    receipts,
    evaluations: [
      { status: 'Approved', evaluationDate: '2026-12-01', overallScore: 84, qualityScore: 88 },
      { status: 'Rejected', evaluationDate: '2026-12-10', overallScore: 10 },
    ],
    messages: [
      {
        subject: 'Drawing',
        createdAt: new Date(2026, 11, 1, 9),
        respondedAt: new Date(2026, 11, 1, 13),
      },
      { subject: 'Payment', createdAt: new Date(2026, 11, 10, 9), status: 'open' },
    ],
    invoices: [
      {
        vendorInvoiceNumber: 'INV-9',
        status: 'Approved',
        invoiceDate: '2026-11-15',
        dueDate: '2026-12-15',
        totalAmount: 450,
      },
      {
        vendorInvoiceNumber: 'INV-8',
        status: 'Paid',
        invoiceDate: '2026-10-01',
        updatedAt: new Date(2026, 10, 1),
      },
    ],
    quotes: [
      {
        itemName: 'Bolt',
        reference: 'RFQ-1',
        status: 'submitted',
        createdAt: new Date(2026, 11, 5),
      },
    ],
    documents: [
      { documentType: 'ISO 9001', expiryDate: '2027-01-05' },
      { documentType: 'GST', expiryDate: '2027-12-31' },
    ],
    today,
    monthLabels: LABELS,
  });

  it('kpis from orders, receipts, evaluation and messages', () => {
    expect(r.kpis).toMatchObject({
      ordersThisWeek: 1,
      ordersLastWeek: 1,
      ordersThisMonth: 2,
      ordersLastMonth: 1,
      revenueYtd: 1500,
      revenuePriorYtd: 750,
      revenueGrowth: 100,
      onTimeRate: 0,
      timedReceipts: 1,
      acceptanceRate: 90,
      evaluationScore: 84,
      qualityScore: 88,
      evaluatedAt: '2026-12-01',
      messages: 2,
      responseRate: 50,
      avgResponseHours: 4,
    });
    expect(r.monthly.find((m) => m.month === 'Nov')).toEqual({
      month: 'Nov',
      receipts: 1,
      onTimeRate: 0,
      acceptanceRate: 90,
    });
    expect(r.openInvoices).toBe(1);
  });

  it('activity and next steps', () => {
    expect(r.activity.slice(0, 2).map((a) => a.kind)).toEqual(['quote', 'evaluation']);
    expect(r.activity.find((a) => a.kind === 'receipt' && a.date === '2026-11-12')!.text).toBe(
      'GRN-1 received for PO-2 2 day(s) late',
    );
    expect(r.nextSteps.map((s) => s.kind)).toEqual([
      'overdue-po',
      'document',
      'invoice',
      'message',
    ]);
    expect(r.nextSteps[0].text).toContain('PO-1');
    expect(r.nextSteps[1].text).toBe('ISO 9001 expires 2027-01-05');
  });
});
