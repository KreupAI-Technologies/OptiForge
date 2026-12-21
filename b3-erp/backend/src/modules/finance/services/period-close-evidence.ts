/**
 * What each period-close step can be checked against, and what stops it
 * being marked complete. Pure: PeriodCloseService gathers the facts.
 */

export type CloseStepKey =
  | 'inventory_valuation'
  | 'accruals_provisions'
  | 'bank_reconciliation'
  | 'depreciation'
  | 'management_review';

export interface CloseFacts {
  period: { start: string; end: string; isCurrent: boolean };
  stock: { value: number; items: number } | null;
  ledgerInventory: number | null;
  accruals: {
    posted: number;
    postedAmount: number;
    open: { journalNumber: string; status: string }[];
  };
  openJournals: { journalNumber: string; status: string }[];
  banks: { name: string; reconciledThrough: string | null }[];
  depreciation: { active: number; missing: { assetCode: string; assetName: string }[] };
  pnl: { revenue: number; cogs: number; grossProfit: number; expenses: number; net: number };
  otherStepsOpen: string[];
}

export interface StepEvidence {
  figures: { label: string; value: string | number | null }[];
  warnings: string[];
  /** Reasons the step can't be marked complete (unless a note explains why). */
  blocking: string[];
}

const r2 = (n: number) => Math.round(n * 100) / 100;
const list = (xs: string[], n = 5) =>
  xs.slice(0, n).join(', ') + (xs.length > n ? ` and ${xs.length - n} more` : '');

export function closeEvidence(f: CloseFacts): Record<CloseStepKey, StepEvidence> {
  const inv: StepEvidence = {
    figures: [
      { label: 'Items in stock', value: f.stock?.items ?? null },
      { label: 'Stock value (current)', value: f.stock ? r2(f.stock.value) : null },
      {
        label: `Inventory ledger at ${f.period.end}`,
        value: f.ledgerInventory === null ? null : r2(f.ledgerInventory),
      },
    ],
    warnings: [],
    blocking: [],
  };
  if (!f.period.isCurrent) {
    inv.warnings.push(
      "Stock value is today's; compare the ledger figure with your stock count at period end.",
    );
  } else if (
    f.stock &&
    f.ledgerInventory !== null &&
    Math.abs(f.stock.value - f.ledgerInventory) >= 1
  ) {
    inv.warnings.push(
      `Stock value and the inventory ledger differ by ${r2(f.stock.value - f.ledgerInventory)}; post an adjustment or explain it.`,
    );
  }
  if (!f.stock) inv.warnings.push('Stock value could not be read.');

  const acc: StepEvidence = {
    figures: [
      { label: 'Accrual journals posted', value: f.accruals.posted },
      { label: 'Accrued amount posted', value: r2(f.accruals.postedAmount) },
      { label: 'Accrual journals not posted', value: f.accruals.open.length },
    ],
    warnings: f.accruals.posted === 0 ? ['No accrual journal is posted in this period.'] : [],
    blocking: f.accruals.open.length
      ? [
          `Post or reject the accrual journals first: ${list(f.accruals.open.map((j) => `${j.journalNumber} (${j.status})`))}`,
        ]
      : [],
  };

  const unreconciled = f.banks.filter(
    (b) => !b.reconciledThrough || b.reconciledThrough < f.period.end,
  );
  const bank: StepEvidence = {
    figures: [
      { label: 'Active bank accounts', value: f.banks.length },
      { label: `Reconciled through ${f.period.end}`, value: f.banks.length - unreconciled.length },
    ],
    warnings: f.banks.length === 0 ? ['No active bank account is set up.'] : [],
    blocking: unreconciled.length
      ? [
          `Reconcile ${list(
            unreconciled.map((b) =>
              b.reconciledThrough
                ? `${b.name} (last to ${b.reconciledThrough})`
                : `${b.name} (never)`,
            ),
          )} through ${f.period.end}`,
        ]
      : [],
  };

  const dep: StepEvidence = {
    figures: [
      { label: 'Assets being depreciated', value: f.depreciation.active },
      { label: 'Not yet depreciated for this period', value: f.depreciation.missing.length },
    ],
    warnings: [],
    blocking: f.depreciation.missing.length
      ? [
          `Run depreciation for ${list(f.depreciation.missing.map((a) => `${a.assetCode} ${a.assetName}`))}`,
        ]
      : [],
  };

  const margin = f.pnl.revenue ? r2((f.pnl.net / f.pnl.revenue) * 100) : null;
  const review: StepEvidence = {
    figures: [
      { label: 'Revenue', value: r2(f.pnl.revenue) },
      { label: 'Cost of goods sold', value: r2(f.pnl.cogs) },
      { label: 'Gross profit', value: r2(f.pnl.grossProfit) },
      { label: 'Operating expenses', value: r2(f.pnl.expenses) },
      { label: 'Net profit', value: r2(f.pnl.net) },
      { label: 'Net margin %', value: margin },
      { label: 'Journals not posted', value: f.openJournals.length },
    ],
    warnings: [],
    blocking: [
      ...(f.otherStepsOpen.length
        ? [`Complete the other steps first: ${f.otherStepsOpen.join(', ')}`]
        : []),
      ...(f.openJournals.length
        ? [
            `${f.openJournals.length} journal(s) in the period are not posted: ${list(f.openJournals.map((j) => `${j.journalNumber} (${j.status})`))}`,
          ]
        : []),
    ],
  };

  return {
    inventory_valuation: inv,
    accruals_provisions: acc,
    bank_reconciliation: bank,
    depreciation: dep,
    management_review: review,
  };
}
