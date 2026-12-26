import { round2 } from '../services/financial-statements';

/**
 * The sums behind the books (group summary, bills outstanding, monthly
 * ledger). Pure: the services load accounts and balances, these lay them out.
 * Balances are net debits: a credit balance is negative.
 */

export interface BookAccount {
  id: string;
  code: string;
  name: string;
  type: string;
  parentId: string | null;
}

export interface Movement {
  opening: number;
  debit: number;
  credit: number;
}

export interface GroupRow extends Movement {
  id: string;
  code: string;
  name: string;
  type: string;
  /** A group opens its own summary; a ledger opens its months. */
  isGroup: boolean;
  closing: number;
}

const NONE: Movement = { opening: 0, debit: 0, credit: 0 };

/**
 * One level of the chart of accounts with each row's total for everything
 * under it. Without a parent: the top level. Rows with no figures are left out.
 */
export function groupRows(
  accounts: BookAccount[],
  figures: Map<string, Movement>,
  parentId: string | null = null,
): GroupRow[] {
  const known = new Set(accounts.map((a) => a.id));
  const children = new Map<string | null, BookAccount[]>();
  for (const a of accounts) {
    const parent = a.parentId && known.has(a.parentId) ? a.parentId : null;
    children.set(parent, [...(children.get(parent) ?? []), a]);
  }
  const total = (a: BookAccount): Movement =>
    (children.get(a.id) ?? []).map(total).reduce(
      (s, m) => ({
        opening: s.opening + m.opening,
        debit: s.debit + m.debit,
        credit: s.credit + m.credit,
      }),
      figures.get(a.id) ?? NONE,
    );
  const row = (a: BookAccount, m: Movement, isGroup: boolean): GroupRow => ({
    id: a.id,
    code: a.code,
    name: a.name,
    type: a.type,
    isGroup,
    opening: round2(m.opening),
    debit: round2(m.debit),
    credit: round2(m.credit),
    closing: round2(m.opening + m.debit - m.credit),
  });
  const rows = (children.get(parentId) ?? []).map((a) => row(a, total(a), children.has(a.id)));
  // A group that was posted to directly keeps those lines as a row of their own.
  const own = parentId ? figures.get(parentId) : undefined;
  const parent = accounts.find((a) => a.id === parentId);
  if (own && parent) rows.unshift(row(parent, own, false));
  return rows
    .filter((r) => r.opening || r.debit || r.credit)
    .sort((x, y) => x.code.localeCompare(y.code));
}

/** The groups above an account, top first, for the path at the head of a page. */
export function groupPath(accounts: BookAccount[], id: string | null): BookAccount[] {
  const byId = new Map(accounts.map((a) => [a.id, a]));
  const path: BookAccount[] = [];
  for (let a = id ? byId.get(id) : undefined; a && !path.includes(a); ) {
    path.unshift(a);
    a = a.parentId ? byId.get(a.parentId) : undefined;
  }
  return path;
}

export interface MonthRow {
  month: string;
  debit: number;
  credit: number;
  closing: number;
}

/** Every month from `from` to `to` with the balance at its end. */
export function monthRows(
  opening: number,
  moved: Map<string, { debit: number; credit: number }>,
  from: string,
  to: string,
): MonthRow[] {
  const rows: MonthRow[] = [];
  let balance = opening;
  let [y, m] = from.split('-').map(Number);
  for (;;) {
    const month = `${y}-${String(m).padStart(2, '0')}`;
    if (month > to.slice(0, 7)) return rows;
    const { debit, credit } = moved.get(month) ?? { debit: 0, credit: 0 };
    balance = round2(balance + debit - credit);
    rows.push({ month, debit: round2(debit), credit: round2(credit), closing: balance });
    if (m === 12) [y, m] = [y + 1, 1];
    else m += 1;
  }
}

export interface OpenBill {
  id: string;
  number: string;
  /** Screen the bill opens on. */
  source: 'invoice' | 'supplier-invoice';
  date: string;
  dueDate: string;
  amount: number;
  pending: number;
  overdueDays: number;
}

export interface PartyBills {
  partyId: string;
  partyName: string;
  bills: OpenBill[];
  pending: number;
  /** Money or credit not set against a bill (negative: the party is owed it). */
  onAccount: number;
  /** What the ledger says the party owes (receivable) or is owed (payable). */
  ledgerBalance: number;
  overdue: number;
}

/**
 * Bills by party next to the party's ledger balance. Whatever the bills don't
 * explain is on account, so each party adds up to its ledger by construction.
 */
export function partyBills(
  bills: (OpenBill & { partyId: string; partyName: string })[],
  ledger: { partyId: string; partyName: string; balance: number }[],
): PartyBills[] {
  const parties = new Map<string, PartyBills>();
  const party = (id: string, name: string) => {
    let p = parties.get(id);
    if (!p) {
      p = {
        partyId: id,
        partyName: name,
        bills: [],
        pending: 0,
        onAccount: 0,
        ledgerBalance: 0,
        overdue: 0,
      };
      parties.set(id, p);
    }
    return p;
  };
  for (const { partyId, partyName, ...bill } of bills) {
    const p = party(partyId, partyName);
    p.bills.push(bill);
    p.pending = round2(p.pending + bill.pending);
    if (bill.overdueDays > 0) p.overdue = round2(p.overdue + bill.pending);
  }
  for (const l of ledger) party(l.partyId, l.partyName).ledgerBalance = round2(l.balance);
  return [...parties.values()]
    .map((p) => ({ ...p, onAccount: round2(p.ledgerBalance - p.pending) }))
    .filter((p) => p.bills.length || p.ledgerBalance)
    .sort((a, b) => b.ledgerBalance - a.ledgerBalance);
}

export const daysBetween = (from: string, to: string): number =>
  Math.max(0, Math.round((Date.parse(to) - Date.parse(from)) / 86_400_000));
