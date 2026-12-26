import type { PostingLine } from './ledger-posting.service';

/**
 * Turns balanced lines in a foreign currency into the company's. Rounding each
 * line can leave a cent; it goes to the largest line that names no party, so
 * what the customer or supplier owes stays exact.
 */
export function inCompanyCurrency(lines: PostingLine[], rate: number): PostingLine[] {
  if (rate === 1) return lines;
  const cents = (n: number) => Math.round(n * 100) / 100;
  const net = lines.map((l) => cents(((l.debit ?? 0) - (l.credit ?? 0)) * rate));
  const off = cents(net.reduce((s, n) => s + n, 0));
  if (off) {
    let at = -1;
    lines.forEach((l, i) => {
      if (!l.partyId && (at < 0 || Math.abs(net[i]) > Math.abs(net[at]))) at = i;
    });
    if (at >= 0) net[at] = cents(net[at] - off);
  }
  return lines.map((l, i) => ({
    ...l,
    debit: net[i] > 0 ? net[i] : 0,
    credit: net[i] < 0 ? -net[i] : 0,
  }));
}
