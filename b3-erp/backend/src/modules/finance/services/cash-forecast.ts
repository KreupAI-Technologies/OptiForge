/**
 * Cash forecast from what is already owed: open customer invoices come in on
 * their due date (plus any collection delay, scaled by the share expected to
 * be collected), open supplier invoices go out on their due date (plus any
 * payment delay). Anything already overdue falls in the first period. An
 * optional run rate spreads the other regular payments of the recent past
 * (salaries, rent, utilities: cash paid that was not against a supplier
 * invoice) evenly over the horizon.
 */

export interface OpenItem {
  documentNumber: string;
  partyName: string;
  dueDate: string; // YYYY-MM-DD
  amount: number;
}

export interface ForecastAssumptions {
  horizonDays: number;
  bucket: 'week' | 'month';
  /** Percent of open receivables expected to be collected (0-100). */
  collectionEfficiency: number;
  /** Days customers pay after the due date. */
  collectionDelayDays: number;
  /** Days we pay suppliers after the due date. */
  paymentDelayDays: number;
}

export interface ForecastPeriod {
  start: string;
  end: string;
  label: string;
  openingBalance: number;
  receipts: number;
  supplierPayments: number;
  otherPayments: number;
  payments: number;
  netCashFlow: number;
  closingBalance: number;
  status: 'surplus' | 'deficit' | 'critical';
}

const round2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;
const DAY_MS = 86_400_000;
const toMs = (d: string) => Date.parse(`${d}T00:00:00Z`);
const toDay = (ms: number) => new Date(ms).toISOString().slice(0, 10);
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** Consecutive periods from `today` covering `horizonDays` days (the last one is cut at the horizon). */
export function forecastPeriods(today: string, horizonDays: number, bucket: 'week' | 'month') {
  const last = toMs(today) + (horizonDays - 1) * DAY_MS;
  const out: { start: string; end: string; label: string }[] = [];
  let cursor = toMs(today);
  while (cursor <= last) {
    let end: number;
    if (bucket === 'week') {
      end = cursor + 6 * DAY_MS;
    } else {
      const d = new Date(cursor);
      end = Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0);
    }
    end = Math.min(end, last);
    const s = toDay(cursor);
    const e = toDay(end);
    const mon = (day: string) => `${day.slice(8, 10)} ${MONTHS[Number(day.slice(5, 7)) - 1]}`;
    const monthEnd = toDay(Date.UTC(Number(s.slice(0, 4)), Number(s.slice(5, 7)), 0));
    const whole = s.slice(8, 10) === '01' && e === monthEnd;
    const label =
      bucket === 'week' || !whole
        ? `${mon(s)} - ${mon(e)}`
        : `${MONTHS[Number(s.slice(5, 7)) - 1]} ${s.slice(0, 4)}`;
    out.push({ start: s, end: e, label });
    cursor = end + DAY_MS;
  }
  return out;
}

/** When an item is expected to settle: due date plus delay, never before today. */
export function expectedDay(due: string, delayDays: number, today: string): string {
  const ms = Math.max(toMs(due) + delayDays * DAY_MS, toMs(today));
  return toDay(ms);
}

export function buildCashForecast(input: {
  today: string;
  openingBalance: number;
  receivables: OpenItem[];
  payables: OpenItem[];
  /** Other regular payments per day (0 = none). */
  otherPaymentsPerDay: number;
  assumptions: ForecastAssumptions;
}) {
  const a = input.assumptions;
  const periods = forecastPeriods(input.today, a.horizonDays, a.bucket);
  const horizonEnd = periods.length ? periods[periods.length - 1].end : input.today;
  const share = Math.min(Math.max(a.collectionEfficiency, 0), 100) / 100;

  const place = (items: OpenItem[], delay: number, factor: number) => {
    const per = periods.map(() => 0);
    let later = 0;
    const dated = items.map((i) => ({
      ...i,
      expected: expectedDay(i.dueDate, delay, input.today),
      amount: round2(i.amount * factor),
    }));
    for (const i of dated) {
      const idx = periods.findIndex((p) => i.expected >= p.start && i.expected <= p.end);
      if (idx >= 0) per[idx] += i.amount;
      else later += i.amount;
    }
    return { per, later: round2(later), dated };
  };
  const rec = place(input.receivables, a.collectionDelayDays, share);
  const pay = place(input.payables, a.paymentDelayDays, 1);

  let balance = input.openingBalance;
  const rows: ForecastPeriod[] = periods.map((p, i) => {
    const days = Math.round((toMs(p.end) - toMs(p.start)) / DAY_MS) + 1;
    const other = round2(input.otherPaymentsPerDay * days);
    const receipts = round2(rec.per[i]);
    const supplierPayments = round2(pay.per[i]);
    const payments = round2(supplierPayments + other);
    const net = round2(receipts - payments);
    const opening = round2(balance);
    balance = round2(balance + net);
    return {
      ...p,
      openingBalance: opening,
      receipts,
      supplierPayments,
      otherPayments: other,
      payments,
      netCashFlow: net,
      closingBalance: balance,
      status: balance < 0 ? 'critical' : net < 0 ? 'deficit' : 'surplus',
    };
  });
  const lowest = rows.reduce<ForecastPeriod | null>(
    (m, r) => (!m || r.closingBalance < m.closingBalance ? r : m),
    null,
  );
  const firstShortfall = rows.find((r) => r.closingBalance < 0) ?? null;
  const top = (list: typeof rec.dated) =>
    list
      .filter((i) => i.expected <= horizonEnd)
      .sort((x, y) => x.expected.localeCompare(y.expected) || y.amount - x.amount)
      .slice(0, 15)
      .map((i) => ({
        documentNumber: i.documentNumber,
        partyName: i.partyName,
        dueDate: i.dueDate,
        expectedDate: i.expected,
        amount: i.amount,
      }));

  return {
    periods: rows,
    totals: {
      openingBalance: round2(input.openingBalance),
      receipts: round2(rows.reduce((s, r) => s + r.receipts, 0)),
      payments: round2(rows.reduce((s, r) => s + r.payments, 0)),
      closingBalance: round2(balance),
      receivablesAfterHorizon: rec.later,
      payablesAfterHorizon: pay.later,
      uncollectedReceivables: round2(
        input.receivables.reduce((s, i) => s + i.amount, 0) * (1 - share),
      ),
    },
    lowestBalance: lowest ? { period: lowest.label, amount: lowest.closingBalance } : null,
    firstShortfall: firstShortfall
      ? { period: firstShortfall.label, amount: firstShortfall.closingBalance }
      : null,
    expectedReceipts: top(rec.dated),
    expectedPayments: top(pay.dated),
  };
}
