/**
 * E-marketplace dashboard figures.
 *
 * Marketplace orders are the requisitions created by the marketplace cart
 * checkout (MARKETPLACE_PR_NOTE); their lines point at catalogue items
 * (itemId = catalogue item id). Suppliers are the ones with active catalogue
 * items; their rating comes from the vendor master and their performance
 * from their latest vendor evaluation.
 */

export const MARKETPLACE_PR_NOTE = 'Created from the e-marketplace cart';

export interface CatalogRow {
  id: string;
  supplierId: string;
  supplierName: string;
  sku: string;
  name: string;
  category?: string | null;
  uom?: string | null;
  unitPrice: number | string;
  status: string;
}

export interface MarketplacePr {
  id: string;
  prNumber: string;
  prDate: Date | string | null;
  status: string;
  totalAmount: number | string;
  notes?: string | null;
  items?:
    | {
        itemId?: string;
        itemCode?: string;
        itemName?: string;
        quantity: number | string;
        estimatedTotal: number | string;
        estimatedUnitPrice?: number | string;
      }[]
    | null;
  purchaseOrders?: { poId: string; poNumber: string }[] | null;
  requesterName?: string | null;
}

export interface VendorRow {
  id: string;
  name: string;
  rating?: number | string | null;
  createdAt?: Date | string | null;
}

export interface EvaluationRow {
  vendorId: string;
  evaluationDate: Date | string | null;
  status: string;
  qualityScore: number | string;
  deliveryScore: number | string;
  priceScore: number | string;
  responsivenessScore: number | string;
  complianceScore: number | string;
  onTimeDeliveryPercentage?: number | string | null;
}

export interface PaidPrice {
  itemCode: string;
  unitPrice: number | string;
  poDate: Date | string | null;
  vendorName?: string | null;
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const DAY = 86_400_000;
const num = (v: unknown) => {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
};
const round2 = (n: number) => Math.round(n * 100) / 100;
const round1 = (n: number) => Math.round(n * 10) / 10;
const time = (v: Date | string | null | undefined) => {
  if (!v) return 0;
  const t = new Date(v).getTime();
  return Number.isFinite(t) ? t : 0;
};
const day = (v: Date | string | null | undefined) =>
  v ? new Date(v).toISOString().slice(0, 10) : '';

export const isMarketplaceOrder = (pr: Pick<MarketplacePr, 'notes'>) =>
  (pr.notes ?? '').includes(MARKETPLACE_PR_NOTE);

const LIVE = (s: string) => s !== 'Cancelled' && s !== 'Rejected';

export function marketplaceInsights(input: {
  catalog: CatalogRow[];
  requisitions: MarketplacePr[];
  vendors: VendorRow[];
  evaluations: EvaluationRow[];
  paidPrices: PaidPrice[];
  today?: Date;
}) {
  const today = input.today ?? new Date();
  const now = today.getTime();
  const active = input.catalog.filter((c) => c.status === 'active');
  const catalogById = new Map(input.catalog.map((c) => [c.id, c]));
  const orders = input.requisitions.filter(isMarketplaceOrder);
  const vendorById = new Map(input.vendors.map((v) => [v.id, v]));

  // Latest evaluation per vendor (approved/completed first).
  const latestEval = new Map<string, EvaluationRow>();
  const sorted = [...input.evaluations]
    .filter((e) => e.status !== 'Rejected')
    .sort((a, b) => {
      const fa = a.status === 'Approved' || a.status === 'Completed' ? 1 : 0;
      const fb = b.status === 'Approved' || b.status === 'Completed' ? 1 : 0;
      return fb - fa || time(b.evaluationDate) - time(a.evaluationDate);
    });
  for (const e of sorted) if (!latestEval.has(e.vendorId)) latestEval.set(e.vendorId, e);

  // ---- suppliers ----
  const supplierMap = new Map<
    string,
    { id: string; name: string; items: number; categories: Set<string> }
  >();
  for (const c of active) {
    const s = supplierMap.get(c.supplierId) ?? {
      id: c.supplierId,
      name: c.supplierName,
      items: 0,
      categories: new Set<string>(),
    };
    s.items++;
    if (c.category) s.categories.add(c.category);
    supplierMap.set(c.supplierId, s);
  }
  const orderLines = orders
    .filter((o) => LIVE(o.status))
    .flatMap((o) => (o.items ?? []).map((l) => ({ o, l })));
  const ordersBySupplier = new Map<string, Set<string>>();
  for (const { o, l } of orderLines) {
    const c = l.itemId ? catalogById.get(l.itemId) : undefined;
    if (!c) continue;
    const set = ordersBySupplier.get(c.supplierId) ?? new Set<string>();
    set.add(o.id);
    ordersBySupplier.set(c.supplierId, set);
  }
  const suppliers = [...supplierMap.values()]
    .map((s) => {
      const v = vendorById.get(s.id);
      const e = latestEval.get(s.id);
      // Vendor master rating 0 is the column default: treat as not rated.
      const rating = v && num(v.rating) > 0 ? num(v.rating) : null;
      return {
        id: s.id,
        name: v?.name || s.name,
        catalogItems: s.items,
        categories: [...s.categories].sort(),
        rating,
        memberSince: v?.createdAt ? day(v.createdAt) : null,
        onTimeDelivery:
          e && e.onTimeDeliveryPercentage !== null && e.onTimeDeliveryPercentage !== undefined
            ? num(e.onTimeDeliveryPercentage)
            : null,
        marketplaceOrders: ordersBySupplier.get(s.id)?.size ?? 0,
        inVendorMaster: !!v,
      };
    })
    .sort(
      (a, b) =>
        b.marketplaceOrders - a.marketplaceOrders ||
        (b.rating ?? -1) - (a.rating ?? -1) ||
        a.name.localeCompare(b.name),
    );

  const catSuppliers = new Map<string, Set<string>>();
  for (const c of active) {
    const k = c.category?.trim() || 'Uncategorised';
    const set = catSuppliers.get(k) ?? new Set<string>();
    set.add(c.supplierId);
    catSuppliers.set(k, set);
  }
  const suppliersByCategory = [...catSuppliers.entries()]
    .map(([category, set]) => ({ category, suppliers: set.size }))
    .sort((a, b) => b.suppliers - a.suppliers);

  const bands = [
    { name: '4.5 – 5', test: (r: number) => r >= 4.5 },
    { name: '4 – 4.5', test: (r: number) => r >= 4 && r < 4.5 },
    { name: '3.5 – 4', test: (r: number) => r >= 3.5 && r < 4 },
    { name: 'below 3.5', test: (r: number) => r < 3.5 },
  ];
  const ratingDistribution = [
    ...bands.map((b) => ({
      name: b.name,
      value: suppliers.filter((s) => s.rating !== null && b.test(s.rating)).length,
    })),
    { name: 'unrated', value: suppliers.filter((s) => s.rating === null).length },
  ].filter((b) => b.value > 0);

  const evals = suppliers.map((s) => latestEval.get(s.id)).filter((e): e is EvaluationRow => !!e);
  const avgEval = (pick: (e: EvaluationRow) => unknown) =>
    evals.length ? round1(evals.reduce((a, e) => a + num(pick(e)), 0) / evals.length) : null;
  const supplierPerformance = {
    evaluatedSuppliers: evals.length,
    criteria: [
      { metric: 'Quality', value: avgEval((e) => e.qualityScore) },
      { metric: 'Delivery', value: avgEval((e) => e.deliveryScore) },
      { metric: 'Price', value: avgEval((e) => e.priceScore) },
      { metric: 'Responsiveness', value: avgEval((e) => e.responsivenessScore) },
      { metric: 'Compliance', value: avgEval((e) => e.complianceScore) },
    ],
  };

  // ---- orders ----
  const monthStart = new Date(today.getFullYear(), today.getMonth(), 1).getTime();
  const live = orders.filter((o) => LIVE(o.status));
  const thisMonth = live.filter((o) => time(o.prDate) >= monthStart);
  const orderSummary = {
    ordersThisMonth: thisMonth.length,
    valueThisMonth: round2(thisMonth.reduce((s, o) => s + num(o.totalAmount), 0)),
    awaitingApproval: live.filter((o) => o.status === 'Draft' || o.status === 'Submitted').length,
    approvedNotOrdered: live.filter((o) => o.status === 'Approved').length,
    convertedToPo: live.filter((o) => (o.purchaseOrders ?? []).length > 0).length,
    totalOrders: live.length,
  };

  const trend: { month: string; key: string; orders: number; value: number }[] = [];
  for (let i = 5; i >= 0; i--) {
    const d = new Date(today.getFullYear(), today.getMonth() - i, 1);
    trend.push({
      month: `${MONTHS[d.getMonth()]} ${String(d.getFullYear()).slice(2)}`,
      key: `${d.getFullYear()}-${d.getMonth()}`,
      orders: 0,
      value: 0,
    });
  }
  for (const o of live) {
    const t = time(o.prDate);
    if (!t) continue;
    const d = new Date(t);
    const b = trend.find((m) => m.key === `${d.getFullYear()}-${d.getMonth()}`);
    if (b) {
      b.orders++;
      b.value = round2(b.value + num(o.totalAmount));
    }
  }

  const catValue = new Map<string, number>();
  for (const { l } of orderLines) {
    const c = l.itemId ? catalogById.get(l.itemId) : undefined;
    const k = c?.category?.trim() || 'Uncategorised';
    catValue.set(k, round2((catValue.get(k) ?? 0) + num(l.estimatedTotal)));
  }
  const categoryDistribution = [...catValue.entries()]
    .map(([name, value]) => ({ name, value }))
    .sort((a, b) => b.value - a.value);

  const recentOrders = [...orders]
    .sort((a, b) => time(b.prDate) - time(a.prDate))
    .slice(0, 10)
    .map((o) => {
      const supplierNames = new Set<string>();
      for (const l of o.items ?? []) {
        const c = l.itemId ? catalogById.get(l.itemId) : undefined;
        if (c) supplierNames.add(c.supplierName);
      }
      return {
        id: o.prNumber,
        prId: o.id,
        date: day(o.prDate),
        supplier: [...supplierNames].join(', ') || '—',
        items: (o.items ?? []).length,
        total: round2(num(o.totalAmount)),
        status: o.status,
        purchaseOrders: (o.purchaseOrders ?? []).map((p) => ({
          poId: p.poId,
          poNumber: p.poNumber,
        })),
        requester: o.requesterName ?? null,
      };
    });

  // Trending: catalogue items by quantity ordered in the last 90 days vs the 90 before.
  const window = 90 * DAY;
  const qty = new Map<string, { recent: number; prior: number; orders: Set<string> }>();
  for (const { o, l } of orderLines) {
    if (!l.itemId || !catalogById.has(l.itemId)) continue;
    const age = now - time(o.prDate);
    const row = qty.get(l.itemId) ?? { recent: 0, prior: 0, orders: new Set<string>() };
    if (age >= 0 && age < window) {
      row.recent += num(l.quantity);
      row.orders.add(o.id);
    } else if (age >= window && age < 2 * window) row.prior += num(l.quantity);
    qty.set(l.itemId, row);
  }
  const trendingProducts = [...qty.entries()]
    .filter(([, r]) => r.recent > 0)
    .map(([id, r]) => {
      const c = catalogById.get(id)!;
      return {
        id,
        name: c.name,
        supplier: c.supplierName,
        orders: r.orders.size,
        quantity: r.recent,
        growth: r.prior > 0 ? Math.round(((r.recent - r.prior) / r.prior) * 100) : null,
      };
    })
    .sort((a, b) => b.quantity - a.quantity)
    .slice(0, 5);

  // Catalogue price vs the last price paid on a PO for the same SKU.
  const lastPaid = new Map<string, PaidPrice>();
  for (const p of input.paidPrices) {
    if (!p.itemCode) continue;
    const cur = lastPaid.get(p.itemCode);
    if (!cur || time(p.poDate) > time(cur.poDate)) lastPaid.set(p.itemCode, p);
  }
  const priceCheck = active
    .filter((c) => lastPaid.has(c.sku))
    .map((c) => {
      const p = lastPaid.get(c.sku)!;
      const paid = num(p.unitPrice);
      const catalogPrice = num(c.unitPrice);
      return {
        sku: c.sku,
        name: c.name,
        supplier: c.supplierName,
        catalogPrice,
        lastPaid: paid,
        lastPaidOn: day(p.poDate),
        lastPaidFrom: p.vendorName ?? null,
        differencePct: paid ? round1(((catalogPrice - paid) / paid) * 100) : null,
      };
    })
    .sort((a, b) => Math.abs(b.differencePct ?? 0) - Math.abs(a.differencePct ?? 0))
    .slice(0, 10);

  // Savings: recent marketplace lines where another supplier lists the same SKU cheaper.
  const cheapestBySku = new Map<string, CatalogRow>();
  for (const c of active) {
    const cur = cheapestBySku.get(c.sku);
    if (!cur || num(c.unitPrice) < num(cur.unitPrice)) cheapestBySku.set(c.sku, c);
  }
  const alternatives: {
    sku: string;
    name: string;
    boughtFrom: string;
    cheaperFrom: string;
    quantity: number;
    saving: number;
  }[] = [];
  for (const { o, l } of orderLines) {
    if (now - time(o.prDate) > window) continue;
    const c = l.itemId ? catalogById.get(l.itemId) : undefined;
    if (!c) continue;
    const best = cheapestBySku.get(c.sku);
    const paid = num(l.estimatedUnitPrice ?? c.unitPrice);
    if (!best || best.supplierId === c.supplierId || num(best.unitPrice) >= paid) continue;
    alternatives.push({
      sku: c.sku,
      name: c.name,
      boughtFrom: c.supplierName,
      cheaperFrom: best.supplierName,
      quantity: num(l.quantity),
      saving: round2((paid - num(best.unitPrice)) * num(l.quantity)),
    });
  }
  const multiSourced = [...new Set(active.map((c) => c.sku))].filter(
    (sku) => new Set(active.filter((c) => c.sku === sku).map((c) => c.supplierId)).size > 1,
  ).length;

  return {
    summary: {
      connectedSuppliers: suppliers.length,
      catalogItems: active.length,
      categories: catSuppliers.size,
      marketplaceOrders: live.length,
    },
    suppliers,
    suppliersByCategory,
    ratingDistribution,
    supplierPerformance,
    orderSummary,
    orderTrend: trend.map(({ key: _k, ...rest }) => rest),
    categoryDistribution,
    recentOrders,
    trendingProducts,
    priceCheck,
    savings: {
      alternatives: alternatives.sort((a, b) => b.saving - a.saving).slice(0, 10),
      alternativeSaving: round2(alternatives.reduce((s, a) => s + a.saving, 0)),
      multiSourcedSkus: multiSourced,
    },
  };
}
