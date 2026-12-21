import { BadRequestException } from '@nestjs/common';
import { EntityManager } from 'typeorm';
import { ProcurementBudget } from '../entities/procurement-budget.entity';

/**
 * Budget control for purchase orders, over the procurement_budgets rows the
 * budget screen maintains (one row per department and fiscal year).
 *
 * A PO is checked against the budget of its department when it is approved:
 * if the department has a budget and the order does not fit in what is left
 * (budget - spent - committed), approval is refused. If it fits, the order
 * total is committed. Cancelling the PO releases the commitment; closing it
 * moves what was received to "spent" and releases the rest.
 *
 * A department with no budget row is not controlled (nothing to check).
 * The commitment is recorded on the PO (customFields.budgetCommitment) so it
 * is released exactly once against the same row.
 */
export interface BudgetCommitment {
  budgetId: string;
  budgetName: string;
  amount: number;
  committedAt: string;
}

const num = (v: unknown): number => Number(v) || 0;
const round2 = (v: number): number => Math.round(v * 100) / 100;

/** The department budget row that applies today, if there is one. */
export async function findDepartmentBudget(
  m: EntityManager,
  companyId: string | null | undefined,
  department: string | null | undefined,
  today: Date = new Date(),
): Promise<ProcurementBudget | null> {
  if (!department) return null;
  const qb = m
    .getRepository(ProcurementBudget)
    .createQueryBuilder('b')
    .setLock('pessimistic_write')
    .where('LOWER(b.name) = LOWER(:department)', { department })
    .andWhere("COALESCE(b.budgetType, 'department') = 'department'");
  if (companyId) qb.andWhere('b.companyId = :companyId', { companyId });
  const rows = await qb.orderBy('b.createdAt', 'DESC').getMany();
  if (!rows.length) return null;
  const year = String(today.getFullYear());
  return (
    rows.find((r) => (r.fiscalYear || '').includes(year)) ?? rows.find((r) => !r.fiscalYear) ?? null
  );
}

function recompute(b: ProcurementBudget): void {
  b.available = round2(num(b.budget) - num(b.spent) - num(b.committed));
}

/** Check the order fits and commit it. Returns null when no budget applies. */
export async function commitBudget(
  m: EntityManager,
  companyId: string | null | undefined,
  department: string | null | undefined,
  amount: number,
): Promise<BudgetCommitment | null> {
  const budget = await findDepartmentBudget(m, companyId, department);
  if (!budget) return null;
  const available = num(budget.budget) - num(budget.spent) - num(budget.committed);
  if (amount > available + 0.005) {
    throw new BadRequestException(
      `Budget exceeded: ${budget.name} has ${round2(available)} available, this order needs ${round2(amount)}`,
    );
  }
  budget.committed = round2(num(budget.committed) + amount);
  recompute(budget);
  await m.getRepository(ProcurementBudget).save(budget);
  return {
    budgetId: budget.id,
    budgetName: budget.name,
    amount: round2(amount),
    committedAt: new Date().toISOString(),
  };
}

/**
 * Release a commitment; `spentAmount` of it (what was actually received) is
 * moved to spent. Safe when the budget row was deleted meanwhile.
 */
export async function releaseBudget(
  m: EntityManager,
  commitment: BudgetCommitment | null | undefined,
  spentAmount = 0,
): Promise<void> {
  if (!commitment?.budgetId) return;
  const repo = m.getRepository(ProcurementBudget);
  const budget = await repo
    .createQueryBuilder('b')
    .setLock('pessimistic_write')
    .where('b.id = :id', { id: commitment.budgetId })
    .getOne();
  if (!budget) return;
  budget.committed = round2(Math.max(num(budget.committed) - num(commitment.amount), 0));
  budget.spent = round2(
    num(budget.spent) + Math.min(Math.max(spentAmount, 0), num(commitment.amount)),
  );
  recompute(budget);
  await repo.save(budget);
}
