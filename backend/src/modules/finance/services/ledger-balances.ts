import { EntityManager, Repository } from 'typeorm';
import { ChartOfAccounts } from '../entities/chart-of-accounts.entity';
import { EntryStatus, GeneralLedger } from '../entities/general-ledger.entity';

/** Same entries as the financial statements count: a reversal is an entry of its own. */
const COUNTED = [EntryStatus.POSTED, EntryStatus.REVERSED];

type Movement = { debit: number; credit: number };
type WithBalances = Pick<
  ChartOfAccounts,
  'id' | 'normalBalance' | 'openingBalance' | 'currentBalance' | 'debitTotal' | 'creditTotal'
>;

/** An account's opening balance as a net debit (it is stored on the account's normal side). */
export const openingNet = (a: Pick<ChartOfAccounts, 'normalBalance' | 'openingBalance'>): number =>
  (a.normalBalance === 'Credit' ? -1 : 1) * (Number(a.openingBalance) || 0);

/** Net debit balance of one account: opening balance plus every counted line up to `upTo`. */
export async function ledgerBalanceOf(
  manager: EntityManager,
  accountId: string,
  upTo?: string,
): Promise<number> {
  const query = manager
    .getRepository(GeneralLedger)
    .createQueryBuilder('gl')
    .select('COALESCE(SUM(gl.debitAmount - gl.creditAmount), 0)', 'balance')
    .where('gl.accountId = :accountId', { accountId })
    .andWhere('gl.status IN (:...statuses)', { statuses: COUNTED });
  if (upTo) query.andWhere('gl.postingDate <= :upTo', { upTo });
  const raw = await query.getRawOne<{ balance: string }>();
  const account = await manager.findOne(ChartOfAccounts, { where: { id: accountId } });
  return cents((account ? openingNet(account) : 0) + Number(raw?.balance ?? 0));
}

const cents = (n: number) => Math.round(n * 100) / 100;

/**
 * Fills each account's debit total, credit total and current balance from the
 * posted ledger lines. Posting does not write these columns, so the stored
 * values stay at zero; the ledger is the only record of them. The balance is
 * on the account's normal side: a credit account in credit is positive.
 */
export async function withLedgerBalances<T extends WithBalances>(
  ledger: Repository<GeneralLedger>,
  accounts: T[],
  upTo?: string,
): Promise<T[]> {
  if (accounts.length === 0) return accounts;
  const query = ledger
    .createQueryBuilder('g')
    .select('g.accountId', 'accountId')
    .addSelect('COALESCE(SUM(g.debitAmount), 0)', 'debit')
    .addSelect('COALESCE(SUM(g.creditAmount), 0)', 'credit')
    .where('g.status IN (:...statuses)', { statuses: COUNTED });
  if (upTo) query.andWhere('g.postingDate <= :upTo', { upTo });
  const rows = await query
    .groupBy('g.accountId')
    .getRawMany<{ accountId: string; debit: string; credit: string }>();
  const moved = new Map<string, Movement>(
    rows.map((r) => [r.accountId, { debit: Number(r.debit), credit: Number(r.credit) }]),
  );
  for (const account of accounts) {
    const { debit, credit } = moved.get(account.id) ?? { debit: 0, credit: 0 };
    const net = account.normalBalance === 'Credit' ? credit - debit : debit - credit;
    account.debitTotal = cents(debit);
    account.creditTotal = cents(credit);
    account.currentBalance = cents(Number(account.openingBalance ?? 0) + net);
  }
  return accounts;
}
