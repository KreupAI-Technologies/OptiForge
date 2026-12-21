import { EntityManager } from 'typeorm';
import { TenantContext } from '../../../common/tenancy/tenant-context';

/**
 * Raw SQL on the Prisma-owned loan, advance and bonus tables, run on the
 * payroll's TypeORM transaction so that reserving an instalment or a bonus
 * for a slip, and settling it when the slip is paid, commits or rolls back
 * together with the payroll itself. Prisma runs on its own connection and
 * cannot join that transaction.
 *
 * Every statement filters by the caller's companyId when a request is scoped
 * to a company (raw SQL bypasses the tenant filters).
 */
export type DeductionTable = 'loan' | 'advance' | 'bonus';

const TABLE: Record<DeductionTable, string> = {
  loan: 'payroll_loan_repayments',
  advance: 'payroll_advance_recoveries',
  bonus: 'payroll_bonus_calculations',
};

/** Status a row must have to be reserved by a slip. */
const OPEN_STATUS: Record<DeductionTable, string> = {
  loan: 'Pending',
  advance: 'Pending',
  bonus: 'Approved',
};

/** Rows of an UPDATE ... RETURNING / SELECT, whatever shape the driver gives. */
function rowsOf(result: any): any[] {
  if (
    Array.isArray(result) &&
    result.length === 2 &&
    Array.isArray(result[0]) &&
    typeof result[1] === 'number'
  ) {
    return result[0];
  }
  return Array.isArray(result) ? result : [];
}

/** `AND "companyId" = $n` for the current company, or nothing outside a company scope. */
function companyFilter(params: unknown[], alias = ''): string {
  const companyId = TenantContext.companyId();
  if (!companyId) return '';
  params.push(companyId);
  return ` AND ${alias}"companyId" = $${params.length}`;
}

/**
 * Lock the given rows and return the ids that can still be reserved (open
 * status, no slip yet). Held until the transaction ends, so a concurrent run
 * waits and then sees them reserved.
 */
export async function lockReservable(
  manager: EntityManager,
  table: DeductionTable,
  ids: string[],
): Promise<Set<string>> {
  if (!ids.length) return new Set();
  const params: unknown[] = [[...new Set(ids)].sort(), OPEN_STATUS[table]];
  const rows = rowsOf(
    await manager.query(
      `SELECT id FROM "${TABLE[table]}"
        WHERE id = ANY($1::text[]) AND status = $2 AND "payslipId" IS NULL${companyFilter(params)}
        ORDER BY id FOR UPDATE`,
      params,
    ),
  );
  return new Set(rows.map((r) => String(r.id)));
}

/** Reserve a locked row for a slip; false when it is no longer reservable. */
export async function reserve(
  manager: EntityManager,
  table: DeductionTable,
  id: string,
  slipId: string,
): Promise<boolean> {
  const params: unknown[] = [id, slipId, OPEN_STATUS[table]];
  const rows = rowsOf(
    await manager.query(
      `UPDATE "${TABLE[table]}" SET "payslipId" = $2, "updatedAt" = now()
        WHERE id = $1 AND status = $3 AND "payslipId" IS NULL${companyFilter(params)}
        RETURNING id`,
      params,
    ),
  );
  return rows.length === 1;
}

/** Release the open rows reserved by slips that are discarded or cancelled. */
export async function releaseReservations(
  manager: EntityManager,
  slipIds: string[],
): Promise<void> {
  if (!slipIds.length) return;
  for (const table of Object.keys(TABLE) as DeductionTable[]) {
    const params: unknown[] = [slipIds, OPEN_STATUS[table]];
    await manager.query(
      `UPDATE "${TABLE[table]}" SET "payslipId" = NULL, "updatedAt" = now()
        WHERE "payslipId" = ANY($1::text[]) AND status = $2${companyFilter(params)}`,
      params,
    );
  }
}

/**
 * Settle a loan EMI withheld by a paid slip: the instalment is Deducted and
 * the loan's balance and counters move on. Idempotent: an instalment that is
 * already settled is left alone (returns false).
 */
export async function settleLoanEmi(
  manager: EntityManager,
  id: string,
  slipId: string,
): Promise<boolean> {
  const params: unknown[] = [id, slipId];
  const cf = companyFilter(params);
  const rows = rowsOf(
    await manager.query(
      `WITH r AS (
         UPDATE "payroll_loan_repayments"
            SET status = 'Deducted', "paidAmount" = "emiAmount", "deductionDate" = now(),
                "payslipId" = $2, "paymentMode" = 'Salary', "updatedAt" = now()
          WHERE id = $1 AND status = 'Pending' AND ("payslipId" IS NULL OR "payslipId" = $2)${cf}
          RETURNING "loanId", "emiAmount"
       )
       UPDATE "payroll_employee_loans" l
          SET "paidEMIs" = l."paidEMIs" + 1,
              "remainingEMIs" = GREATEST(0, COALESCE(l."remainingEMIs", 0) - 1),
              "outstandingBalance" = GREATEST(0, COALESCE(l."outstandingBalance", 0) - r."emiAmount"),
              status = CASE WHEN COALESCE(l."remainingEMIs", 0) - 1 <= 0 THEN 'Closed' ELSE 'Active' END,
              "updatedAt" = now()
         FROM r
        WHERE l.id = r."loanId"
        RETURNING l.id`,
      params,
    ),
  );
  return rows.length > 0;
}

/** Settle a salary-advance instalment withheld by a paid slip (idempotent). */
export async function settleAdvanceInstalment(
  manager: EntityManager,
  id: string,
  slipId: string,
): Promise<boolean> {
  const params: unknown[] = [id, slipId];
  const cf = companyFilter(params);
  const rows = rowsOf(
    await manager.query(
      `WITH r AS (
         UPDATE "payroll_advance_recoveries"
            SET status = 'Deducted', "paidAmount" = amount, "deductionDate" = now(),
                "payslipId" = $2, "updatedAt" = now()
          WHERE id = $1 AND status = 'Pending' AND ("payslipId" IS NULL OR "payslipId" = $2)${cf}
          RETURNING "advanceId", amount
       )
       UPDATE "payroll_salary_advances" a
          SET "paidAmount" = COALESCE(a."paidAmount", 0) + r.amount,
              "balanceAmount" = GREATEST(0, COALESCE(a."balanceAmount", 0) - r.amount),
              status = CASE WHEN COALESCE(a."balanceAmount", 0) - r.amount <= 0 THEN 'Closed' ELSE 'Repaying' END,
              "updatedAt" = now()
         FROM r
        WHERE a.id = r."advanceId"
        RETURNING a.id`,
      params,
    ),
  );
  return rows.length > 0;
}

/** Mark a bonus paid with its slip (idempotent). */
export async function settleBonus(
  manager: EntityManager,
  id: string,
  slipId: string,
): Promise<boolean> {
  const params: unknown[] = [id, slipId];
  const rows = rowsOf(
    await manager.query(
      `UPDATE "payroll_bonus_calculations"
          SET status = 'Paid', "paidOn" = now(), "payslipId" = $2, "updatedAt" = now()
        WHERE id = $1 AND status = 'Approved' AND ("payslipId" IS NULL OR "payslipId" = $2)${companyFilter(params)}
        RETURNING id`,
      params,
    ),
  );
  return rows.length === 1;
}

/** Current status of a row, to tell "already settled" from "cannot be settled". */
export async function statusOf(
  manager: EntityManager,
  table: DeductionTable,
  id: string,
): Promise<string | null> {
  const params: unknown[] = [id];
  const rows = rowsOf(
    await manager.query(
      `SELECT status FROM "${TABLE[table]}" WHERE id = $1${companyFilter(params)}`,
      params,
    ),
  );
  return rows[0]?.status ?? null;
}
