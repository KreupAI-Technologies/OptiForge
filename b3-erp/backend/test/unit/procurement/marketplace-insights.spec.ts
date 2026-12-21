import {
  MARKETPLACE_PR_NOTE,
  marketplaceInsights,
  type CatalogRow,
  type MarketplacePr,
} from '../../../src/modules/procurement/services/marketplace-insights';

const today = new Date('2026-12-19T10:00:00');
const cat = (over: Partial<CatalogRow>): CatalogRow => ({
  id: 'c1',
  supplierId: 's1',
  supplierName: 'Acme',
  sku: 'BOLT-8',
  name: 'M8 bolt',
  category: 'Fasteners',
  uom: 'EA',
  unitPrice: 10,
  status: 'active',
  ...over,
});
const pr = (over: Partial<MarketplacePr>): MarketplacePr => ({
  id: 'p1',
  prNumber: 'PR-1',
  prDate: '2026-12-10',
  status: 'Submitted',
  totalAmount: 100,
  notes: MARKETPLACE_PR_NOTE,
  items: [
    { itemId: 'c1', itemCode: 'BOLT-8', quantity: 10, estimatedUnitPrice: 10, estimatedTotal: 100 },
  ],
  purchaseOrders: [],
  ...over,
});

describe('marketplace insights', () => {
  const catalog = [
    cat({}),
    cat({ id: 'c2', supplierId: 's2', supplierName: 'Bolt Co', unitPrice: 8 }),
    cat({
      id: 'c3',
      supplierId: 's2',
      supplierName: 'Bolt Co',
      sku: 'GLOVE',
      name: 'Gloves',
      category: 'Safety',
      unitPrice: 5,
    }),
    cat({ id: 'c4', supplierId: 's3', supplierName: 'Old', status: 'inactive' }),
  ];
  const requisitions = [
    pr({}),
    pr({
      id: 'p2',
      prNumber: 'PR-2',
      prDate: '2026-09-01',
      status: 'Fully Ordered',
      totalAmount: 50,
      purchaseOrders: [{ poId: 'po1', poNumber: 'PO-1' }],
      items: [{ itemId: 'c3', quantity: 10, estimatedTotal: 50 }],
    }),
    pr({ id: 'p3', prNumber: 'PR-3', status: 'Rejected', totalAmount: 999 }),
    pr({ id: 'p4', prNumber: 'PR-4', notes: 'typed by hand', totalAmount: 7777 }),
  ];
  const out = marketplaceInsights({
    catalog,
    requisitions,
    vendors: [
      { id: 's1', name: 'Acme Ltd', rating: 4.6, createdAt: '2025-01-01' },
      { id: 's2', name: 'Bolt Co', rating: 0 },
    ],
    evaluations: [
      {
        vendorId: 's1',
        evaluationDate: '2026-11-01',
        status: 'Approved',
        qualityScore: 90,
        deliveryScore: 80,
        priceScore: 70,
        responsivenessScore: 60,
        complianceScore: 100,
        onTimeDeliveryPercentage: 95,
      },
      {
        vendorId: 's1',
        evaluationDate: '2026-12-01',
        status: 'Draft',
        qualityScore: 10,
        deliveryScore: 10,
        priceScore: 10,
        responsivenessScore: 10,
        complianceScore: 10,
      },
    ],
    paidPrices: [
      { itemCode: 'BOLT-8', unitPrice: 9, poDate: '2026-10-01', vendorName: 'Acme' },
      { itemCode: 'BOLT-8', unitPrice: 12, poDate: '2026-06-01' },
    ],
    today,
  });

  it('counts only cart orders that are still live', () => {
    expect(out.summary).toEqual({
      connectedSuppliers: 2,
      catalogItems: 3,
      categories: 2,
      marketplaceOrders: 2,
    });
    expect(out.orderSummary).toMatchObject({
      ordersThisMonth: 1,
      valueThisMonth: 100,
      awaitingApproval: 1,
      convertedToPo: 1,
      totalOrders: 2,
    });
    expect(out.orderTrend.map((m) => m.orders)).toEqual([0, 0, 1, 0, 0, 1]);
    expect(out.categoryDistribution).toEqual([
      { name: 'Fasteners', value: 100 },
      { name: 'Safety', value: 50 },
    ]);
    expect(out.recentOrders.map((o) => [o.id, o.supplier])).toEqual([
      ['PR-1', 'Acme'],
      ['PR-3', 'Acme'],
      ['PR-2', 'Bolt Co'],
    ]);
  });

  it('describes suppliers from vendor master and approved evaluations', () => {
    const acme = out.suppliers.find((s) => s.id === 's1')!;
    expect(acme).toMatchObject({
      name: 'Acme Ltd',
      catalogItems: 1,
      rating: 4.6,
      onTimeDelivery: 95,
      marketplaceOrders: 1,
      memberSince: '2025-01-01',
    });
    expect(out.suppliers.find((s) => s.id === 's2')).toMatchObject({
      rating: null,
      catalogItems: 2,
      categories: ['Fasteners', 'Safety'],
    });
    expect(out.ratingDistribution).toEqual([
      { name: '4.5 – 5', value: 1 },
      { name: 'unrated', value: 1 },
    ]);
    expect(out.supplierPerformance.criteria[0]).toEqual({ metric: 'Quality', value: 90 });
    expect(out.suppliersByCategory[0]).toEqual({ category: 'Fasteners', suppliers: 2 });
  });

  it('price check, trending and cheaper alternatives', () => {
    expect(out.priceCheck.find((p) => p.supplier === 'Acme')).toMatchObject({
      lastPaid: 9,
      catalogPrice: 10,
      differencePct: 11.1,
    });
    expect(out.trendingProducts[0]).toMatchObject({ name: 'M8 bolt', quantity: 10, growth: null });
    expect(out.savings).toMatchObject({ alternativeSaving: 20, multiSourcedSkus: 1 });
    expect(out.savings.alternatives[0]).toMatchObject({
      boughtFrom: 'Acme',
      cheaperFrom: 'Bolt Co',
      saving: 20,
    });
  });
});
