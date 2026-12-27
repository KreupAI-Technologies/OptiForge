/**
 * How the CRM screens read an opportunity (crm_opportunities), and the dates
 * that follow from a change of stage.
 */
export const CLOSED_WON = 'closed_won';
export const CLOSED_LOST = 'closed_lost';
export const isClosed = (stage?: string | null): boolean =>
  stage === CLOSED_WON || stage === CLOSED_LOST;

/** Chance of winning a deal in each stage, used when none is given with the stage. */
export const STAGE_PROBABILITY: Record<string, number> = {
  prospecting: 10,
  qualification: 25,
  proposal: 50,
  negotiation: 75,
  [CLOSED_WON]: 100,
  [CLOSED_LOST]: 0,
};

const DAY = 24 * 60 * 60 * 1000;
const num = (v: unknown): number => {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
};

export function daysBetween(from: unknown, to: unknown): number | null {
  if (!from || !to) return null;
  const days = (new Date(to as string).getTime() - new Date(from as string).getTime()) / DAY;
  return Number.isFinite(days) ? Math.max(0, Math.floor(days)) : null;
}

interface StageFields {
  stageChangedAt?: Date;
  actualCloseDate?: Date | null;
  probability?: number;
}

/**
 * Fields to store with a new stage: when it was entered, when the deal closed
 * (cleared on reopening), and the stage's probability when none was given.
 */
export function stageFields(
  before: { stage?: string | null } | null,
  data: {
    stage?: string | null;
    actualCloseDate?: Date | string | null;
    probability?: number | null;
  },
  now = new Date(),
): StageFields {
  const stage = data.stage ?? (before ? undefined : 'prospecting');
  if (!stage || stage === before?.stage) return {};
  const fields: StageFields = { stageChangedAt: now };
  if (isClosed(stage)) {
    if (!data.actualCloseDate) fields.actualCloseDate = now;
  } else if (isClosed(before?.stage)) fields.actualCloseDate = null;
  const probability = STAGE_PROBABILITY[stage];
  if (probability !== undefined && (data.probability == null || isClosed(stage)))
    fields.probability = probability;
  return fields;
}

/** One opportunity as the Pipeline, Won and Lost screens show it. */
export function opportunityView(o: Record<string, any>, now = new Date()) {
  const extra = (o.customFields ?? {}) as Record<string, any>;
  const person = [o.contact?.firstName, o.contact?.lastName].filter(Boolean).join(' ');
  const closed = isClosed(o.stage);
  const closeDate = closed ? (o.actualCloseDate ?? o.stageChangedAt ?? o.expectedCloseDate) : null;
  const products = [
    ...(Array.isArray(o.products) ? o.products : []).map((p: any) => p?.name ?? p?.productName),
    ...(Array.isArray(extra.productInterest) ? extra.productInterest : []),
  ].filter(Boolean);
  return {
    id: o.id,
    opportunityNumber: o.opportunityNumber,
    name: o.name,
    account: o.customerName ?? null,
    contact: person || extra.contactName || null,
    email: o.contact?.email ?? extra.contactEmail ?? null,
    phone: o.contact?.phone ?? extra.contactPhone ?? null,
    stage: o.stage,
    value: num(o.amount),
    currency: o.currency,
    probability: num(o.probability),
    weightedValue: Math.round((num(o.amount) * num(o.probability)) / 100),
    owner: o.ownerName ?? null,
    source: o.leadSource ?? null,
    products: [...new Set(products)],
    nextStep: extra.nextStep ?? null,
    createdAt: o.createdAt,
    expectedCloseDate: o.expectedCloseDate ?? null,
    closeDate,
    daysInStage: daysBetween(o.stageChangedAt ?? o.createdAt, now) ?? 0,
    daysToClose: closed ? daysBetween(o.createdAt, closeDate) : null,
    winReason: o.winReason ?? null,
    lossReason: o.lossReason ?? null,
    competitor: o.competitor ?? extra.competitors ?? null,
    tags: o.tags ?? [],
  };
}

/** Status a lead takes when the opportunity made from it reaches `stage`. */
export function leadStatusForStage(stage: string): string | null {
  switch (stage) {
    case CLOSED_WON:
      return 'won';
    case CLOSED_LOST:
      return 'lost';
    case 'proposal':
    case 'negotiation':
      return stage;
    case 'prospecting':
    case 'qualification':
      return 'qualified';
    default:
      return null;
  }
}

/** An opportunity as a deal row, in the field names the sales figures read. */
export function opportunityAsDeal(o: Record<string, any>) {
  return {
    id: o.id as string,
    status: leadStatusForStage(o.stage) ?? 'qualified',
    company: o.customerName ?? null,
    estimatedValue: num(o.amount),
    probability: num(o.probability),
    estimatedCloseDate: o.expectedCloseDate ?? null,
    assignedTo: o.ownerName ?? null,
    leadSource: o.leadSource ?? null,
    productInterest: Array.isArray(o.customFields?.productInterest)
      ? o.customFields.productInterest
      : [],
    createdAt: o.createdAt,
    updatedAt: o.updatedAt,
    wonAt: o.stage === CLOSED_WON ? (o.actualCloseDate ?? o.stageChangedAt ?? o.updatedAt) : null,
  };
}

/** The opportunity stage a configured pipeline stage stands for. */
export function stageKey(config: {
  name?: string | null;
  isWon?: boolean;
  isLost?: boolean;
}): string {
  if (config.isWon) return CLOSED_WON;
  if (config.isLost) return CLOSED_LOST;
  const name = String(config.name ?? '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_');
  if (name === 'new' || name.startsWith('prospect')) return 'prospecting';
  if (name.startsWith('qualif')) return 'qualification';
  if (name.startsWith('propos')) return 'proposal';
  if (name.startsWith('negotiat')) return 'negotiation';
  return name;
}

/** Deals, value and time per stage, for the stage settings screens. */
export function stageUsage(rows: Array<Record<string, any>>, now = new Date()) {
  const total = rows.reduce((s, o) => s + num(o.amount), 0);
  const days = rows.map((o) => daysBetween(o.stageChangedAt ?? o.createdAt, now) ?? 0);
  return {
    dealsCount: rows.length,
    totalValue: total,
    avgDealSize: rows.length ? Math.round(total / rows.length) : 0,
    avgDaysInStage: rows.length ? Math.round(days.reduce((s, d) => s + d, 0) / rows.length) : 0,
  };
}
