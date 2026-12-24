// Maps the production MRP backend rows (material requirements, planned
// orders, shortage records) onto the MRP screens' row shapes. GAP-23.

const num = (v: unknown) => {
  const n = Number(v ?? 0);
  return Number.isFinite(n) ? n : 0;
};
const day = (v: unknown) => (v ? String(v).slice(0, 10) : '');
const daysUntil = (v: unknown) => {
  if (!v) return 0;
  const t = new Date(String(v)).getTime();
  return Number.isFinite(t) ? Math.ceil((t - Date.now()) / 86400000) : 0;
};

/** Legacy rows carry no supply type and were all treated as purchases. */
const isPurchase = (supplyType: unknown) => !supplyType || supplyType === 'purchase';

export function mapRequirement(r: any) {
  const gross = num(r?.grossRequirement);
  const receipts = num(r?.scheduledReceipts);
  const onHand = num(r?.onHandQuantity);
  const safety = num(r?.safetyStock);
  const net = num(r?.netRequirement);
  const available = num(r?.projectedAvailable ?? onHand + receipts - gross);
  const unitCost = num(r?.unitCost);
  const release = num(r?.plannedOrderRelease);
  const status: 'Critical' | 'Warning' | 'Normal' =
    net > 0 && daysUntil(r?.requiredDate) <= num(r?.leadTimeDays) ? 'Critical' : net > 0 ? 'Warning' : 'Normal';
  const wos = Array.isArray(r?.pegging)
    ? r.pegging.map((p: any) => p?.workOrderId).filter(Boolean)
    : r?.sourceDocumentNumber
      ? [String(r.sourceDocumentNumber)]
      : [];
  return {
    id: String(r?.id ?? ''),
    itemCode: r?.itemCode ?? '',
    itemName: r?.itemName ?? '',
    description: r?.requirementSource ? `${r.requirementType ?? ''} from ${r.requirementSource}`.trim() : '',
    category: r?.requirementType ?? '',
    uom: r?.uom ?? '',
    grossRequirement: gross,
    scheduledReceipts: receipts,
    onHandInventory: onHand,
    allocatedQty: Math.max(0, onHand - Math.max(available, 0)),
    availableQty: available,
    safetyStock: safety,
    netRequirement: net,
    plannedOrderRelease: release,
    /** Replenishment from the MRP run (`purchase`, `production`, `transfer`, `customer_provided`); '' on legacy rows. */
    supplyType: String(r?.supplyType ?? ''),
    suggestedAction: (net > 0 && isPurchase(r?.supplyType)
      ? 'Purchase'
      : net > 0 && r?.supplyType === 'transfer'
        ? 'Transfer'
        : 'None') as 'Purchase' | 'Transfer' | 'None',
    leadTimeDays: num(r?.leadTimeDays),
    requiredDate: day(r?.requiredDate),
    preferredVendor: r?.preferredVendor ?? '',
    unitCost,
    totalCost: unitCost * (release || net),
    status,
    affectedWOs: wos as string[],
  };
}

export type MappedRequirement = ReturnType<typeof mapRequirement>;

export function mapShortage(s: any) {
  const sev = String(s?.severity ?? 'medium').toLowerCase();
  const affected = Array.isArray(s?.affectedOrders) ? s.affectedOrders : [];
  return {
    id: String(s?.id ?? ''),
    itemCode: s?.itemCode ?? '',
    itemName: s?.itemName ?? '',
    shortageQty: num(s?.shortageQuantity),
    requiredDate: day(s?.shortageDate),
    daysUntilRequired: daysUntil(s?.shortageDate),
    severity: (sev === 'critical' ? 'Critical' : sev === 'high' ? 'High' : 'Medium') as 'Critical' | 'High' | 'Medium',
    affectedWOs: affected.map((o: any) => o?.orderNumber ?? o?.orderId).filter(Boolean) as string[],
    impactDescription:
      affected.length > 0
        ? `Affects ${affected.length} order(s): ${affected.map((o: any) => o?.orderNumber ?? o?.orderId).join(', ')}`
        : `${num(s?.requiredQuantity)} required, ${num(s?.availableQuantity)} available`,
    recommendedAction: s?.resolutionNotes || s?.recommendedAction || 'Raise a purchase requisition',
    uom: s?.uom ?? '',
    status: s?.status ?? 'open',
  };
}

export function buildPurchaseSuggestions(plannedOrders: any[], requirements: MappedRequirement[]) {
  // Only purchase planned orders go to procurement: manufactured and transfer
  // components get production/transfer orders, customer-provided ones none.
  // Requirements stand in only for legacy runs, which wrote no planned
  // orders and no supply type on their requirements. A current run records
  // the supply type and writes a planned order for every purchase it needs,
  // so an empty planned-order list there means nothing is to be bought
  // (e.g. only customer-provided material is short).
  const purchases = (plannedOrders ?? []).filter((p) => (p?.orderType ?? 'purchase') === 'purchase');
  const legacy = (plannedOrders ?? []).length === 0 && !requirements.some((r) => r.supplyType);
  if (!legacy) {
    return purchases.map((p) => {
      const qty = num(p?.quantity);
      const cost = num(p?.estimatedCost);
      const prio = num(p?.priority);
      return {
        id: String(p?.id ?? ''),
        itemCode: p?.itemCode ?? '',
        itemName: p?.itemName ?? '',
        suggestedQty: qty,
        uom: p?.uom ?? '',
        preferredVendor: p?.supplierName ?? p?.supplierId ?? '',
        unitCost: qty > 0 ? cost / qty : 0,
        totalCost: cost,
        requiredDate: day(p?.dueDate),
        leadTimeDays: num(p?.leadTimeDays),
        orderByDate: day(p?.plannedStartDate),
        priority: (prio >= 8 ? 'High' : prio >= 4 ? 'Medium' : 'Low') as 'High' | 'Medium' | 'Low',
        selected: false, currency: p?.currency,
      };
    });
  }
  return requirements
    .filter((r) => r.netRequirement > 0 && isPurchase(r.supplyType))
    .map((r) => {
      const qty = r.plannedOrderRelease || r.netRequirement;
      const orderBy = r.requiredDate
        ? new Date(new Date(r.requiredDate).getTime() - r.leadTimeDays * 86400000).toISOString().slice(0, 10)
        : '';
      return {
        id: r.id,
        itemCode: r.itemCode,
        itemName: r.itemName,
        suggestedQty: qty,
        uom: r.uom,
        preferredVendor: r.preferredVendor,
        unitCost: r.unitCost,
        totalCost: r.unitCost * qty,
        requiredDate: r.requiredDate,
        leadTimeDays: r.leadTimeDays,
        orderByDate: orderBy,
        priority: (r.status === 'Critical' ? 'High' : 'Medium') as 'High' | 'Medium' | 'Low',
        selected: false,
      };
    });
}

export function buildExcessStock(requirements: any[]) {
  return (requirements ?? [])
    .map((r) => ({ r, excess: num(r?.onHandQuantity) + num(r?.scheduledReceipts) - num(r?.grossRequirement) - num(r?.safetyStock) }))
    .filter(({ excess }) => excess > 0)
    .map(({ r, excess }) => {
      const last = r?.updatedAt ?? r?.createdAt;
      const since = last ? Math.max(0, -daysUntil(last)) : 0;
      return {
        id: String(r?.id ?? ''),
        itemCode: r?.itemCode ?? '',
        itemName: r?.itemName ?? '',
        excessQty: excess,
        valueAmount: excess * num(r?.unitCost),
        lastMovementDate: day(last),
        daysSinceMovement: since,
        classification: (since > 180 ? 'Obsolete' : since > 90 ? 'Slow Moving' : 'Excess') as
          | 'Slow Moving'
          | 'Obsolete'
          | 'Excess',
        suggestedDisposition: 'Reduce safety stock or transfer to another site',
      };
    });
}

function weekStart(d: Date) {
  const x = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
  const dow = (x.getUTCDay() + 6) % 7; // Monday = 0
  x.setUTCDate(x.getUTCDate() - dow);
  return x;
}

function isoWeek(d: Date) {
  const t = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
  t.setUTCDate(t.getUTCDate() + 4 - (t.getUTCDay() || 7));
  const y0 = new Date(Date.UTC(t.getUTCFullYear(), 0, 1));
  return Math.ceil(((t.getTime() - y0.getTime()) / 86400000 + 1) / 7);
}

/** Groups requirements by ISO week of their required date; projected on hand starts from all free stock. */
export function buildTimePhases(requirements: any[]) {
  const weeks = new Map<string, { start: Date; gross: number; receipts: number; release: number; onHand: number }>();
  for (const r of requirements ?? []) {
    if (!r?.requiredDate) continue;
    const d = new Date(String(r.requiredDate));
    if (!Number.isFinite(d.getTime())) continue;
    const s = weekStart(d);
    const key = s.toISOString().slice(0, 10);
    const w = weeks.get(key) ?? { start: s, gross: 0, receipts: 0, release: 0, onHand: 0 };
    w.gross += num(r.grossRequirement);
    w.receipts += num(r.scheduledReceipts);
    w.release += num(r.plannedOrderRelease);
    w.onHand += num(r.onHandQuantity);
    weeks.set(key, w);
  }
  const sorted = Array.from(weeks.values()).sort((a, b) => a.start.getTime() - b.start.getTime());
  // The run splits an item's free stock across its requirements (one per
  // supply type), which can fall in different weeks: all of it is on hand
  // before the first week, so it opens the projection once.
  let projected = sorted.reduce((sum, w) => sum + w.onHand, 0);
  return sorted.map((w) => {
    projected = projected + w.receipts - w.gross;
    const end = new Date(w.start.getTime() + 6 * 86400000);
    return {
      week: `Week ${isoWeek(w.start)}`,
      weekStart: w.start.toISOString().slice(0, 10),
      weekEnd: end.toISOString().slice(0, 10),
      grossRequirement: w.gross,
      scheduledReceipts: w.receipts,
      projectedOnHand: projected,
      plannedOrderRelease: w.release,
      status: (projected < 0 ? 'Critical' : projected < w.gross * 0.2 ? 'Warning' : 'OK') as 'OK' | 'Warning' | 'Critical',
    };
  });
}
