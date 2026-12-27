/** The stages an opportunity is stored with, and its row on the Pipeline, Won and Lost screens. */
export type OpportunityStage =
  | 'prospecting'
  | 'qualification'
  | 'proposal'
  | 'negotiation'
  | 'closed_won'
  | 'closed_lost';

export interface StageInfo {
  id: OpportunityStage;
  name: string;
  /** Chance of winning the server stores when a deal enters the stage. */
  probability: number;
}

export const OPPORTUNITY_STAGES: StageInfo[] = [
  { id: 'prospecting', name: 'Prospecting', probability: 10 },
  { id: 'qualification', name: 'Qualification', probability: 25 },
  { id: 'proposal', name: 'Proposal', probability: 50 },
  { id: 'negotiation', name: 'Negotiation', probability: 75 },
  { id: 'closed_won', name: 'Closed Won', probability: 100 },
  { id: 'closed_lost', name: 'Closed Lost', probability: 0 },
];

export const stageName = (id: string): string => OPPORTUNITY_STAGES.find((s) => s.id === id)?.name ?? id;

export const isClosedStage = (id: string): boolean => id === 'closed_won' || id === 'closed_lost';

export interface OpportunityRow {
  id: string;
  opportunityNumber: string;
  name: string;
  accountName: string;
  contactName: string;
  email: string;
  phone: string;
  stage: string;
  value: number;
  currency?: string;
  probability: number;
  owner: string;
  source: string;
  products: string[];
  nextStep: string;
  createdDate: string;
  expectedCloseDate: string;
  closeDate: string;
  daysInStage: number;
  daysToClose: number | null;
  winReason: string;
  lossReason: string;
  competitor: string;
}

/** 'trade_show' as Trade show; names people typed stay as they are. */
const sourceName = (source?: string | null): string => {
  const text = (source ?? '').replace(/_/g, ' ');
  return text.charAt(0).toUpperCase() + text.slice(1);
};

/** A row of /crm/opportunities-views as the screens use it. */
export function opportunityRow(o: Record<string, any>): OpportunityRow {
  return {
    id: String(o.id ?? ''),
    opportunityNumber: o.opportunityNumber ?? '',
    name: o.name ?? '',
    accountName: o.account ?? '',
    contactName: o.contact ?? '',
    email: o.email ?? '',
    phone: o.phone ?? '',
    stage: o.stage ?? '',
    value: Number(o.value) || 0,
    currency: o.currency ?? undefined,
    probability: Number(o.probability) || 0,
    owner: o.owner ?? '',
    source: sourceName(o.source),
    products: Array.isArray(o.products) ? o.products : [],
    nextStep: o.nextStep ?? '',
    createdDate: o.createdAt ?? '',
    expectedCloseDate: o.expectedCloseDate ?? '',
    closeDate: o.closeDate ?? '',
    daysInStage: Number(o.daysInStage) || 0,
    daysToClose: o.daysToClose ?? null,
    winReason: o.winReason ?? '',
    lossReason: o.lossReason ?? '',
    competitor: o.competitor ?? '',
  };
}

export type ClosePeriod = 'all' | 'thisMonth' | 'lastMonth' | 'thisQuarter' | 'thisYear';

/** Whether a closing date falls in the period picked on the Won and Lost screens. */
export function inClosePeriod(value: string, period: ClosePeriod, now = new Date()): boolean {
  if (period === 'all') return true;
  const d = new Date(value);
  if (!value || Number.isNaN(d.getTime())) return false;
  const month = d.getFullYear() * 12 + d.getMonth();
  const current = now.getFullYear() * 12 + now.getMonth();
  switch (period) {
    case 'thisMonth':
      return month === current;
    case 'lastMonth':
      return month === current - 1;
    case 'thisQuarter':
      return Math.floor(month / 3) === Math.floor(current / 3);
    case 'thisYear':
      return d.getFullYear() === now.getFullYear();
  }
}

/** The average of the days that are known, or null when none is. */
export function averageDays(days: Array<number | null>): number | null {
  const known = days.filter((d): d is number => d !== null);
  return known.length ? Math.round(known.reduce((s, d) => s + d, 0) / known.length) : null;
}

/** Counts per name, highest first; rows without one are left out. */
export function countBy(names: string[]): Array<[name: string, count: number]> {
  const counts = new Map<string, number>();
  for (const n of names) if (n) counts.set(n, (counts.get(n) ?? 0) + 1);
  return [...counts].sort((a, b) => b[1] - a[1]);
}
