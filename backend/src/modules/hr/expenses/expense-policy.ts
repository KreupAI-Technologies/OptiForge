import type { ExpenseApprovalLevel } from '../entities/expense-approval-rule.entity';

export interface PolicyCategory {
  name: string;
  isActive: boolean;
  maxAmount: number | string | null;
  requiresReceipt: boolean;
  receiptThreshold: number | string | null;
  submissionWindowDays: number | null;
}

export interface PolicyRule {
  id: string;
  name: string;
  category: string | null;
  minAmount: number | string;
  maxAmount: number | string | null;
  levels: ExpenseApprovalLevel[];
  requireJustification: boolean;
  isActive: boolean;
}

export interface PolicyClaim {
  category?: string | null;
  amount?: number | string | null;
  receiptAttached?: boolean | null;
  documentsCount?: number | null;
  billDate?: string | null;
  description?: string | null;
}

const num = (v: unknown) => (v === null || v === undefined || v === '' ? null : Number(v));
const same = (a?: string | null, b?: string | null) =>
  (a ?? '').trim().toLowerCase() === (b ?? '').trim().toLowerCase();

/** Whole days from `from` to `to` (YYYY-MM-DD or ISO), or null if either is unreadable. */
function daysBetween(from: string, to: string): number | null {
  const a = Date.parse(from.slice(0, 10));
  const b = Date.parse(to.slice(0, 10));
  if (Number.isNaN(a) || Number.isNaN(b)) return null;
  return Math.floor((b - a) / 86_400_000);
}

/** The company category a claim names (case-insensitive), if any. */
export function findCategory<T extends PolicyCategory>(
  categories: T[],
  name?: string | null,
): T | undefined {
  if (!name?.trim()) return undefined;
  return categories.find((c) => same(c.name, name));
}

/**
 * Reasons a claim breaks its category's policy, in plain words. A claim whose
 * category isn't configured has no policy to break (companies that never set
 * up categories keep working).
 */
export function policyViolations(
  claim: PolicyClaim,
  category: PolicyCategory | undefined,
  today: string,
): string[] {
  if (!category) return [];
  const out: string[] = [];
  const amount = Number(claim.amount ?? 0);
  if (!category.isActive) out.push(`The ${category.name} category is no longer in use`);
  const cap = num(category.maxAmount);
  if (cap !== null && amount > cap)
    out.push(`${category.name} claims are capped at ${cap.toFixed(2)}`);
  const hasReceipt = !!claim.receiptAttached || Number(claim.documentsCount ?? 0) > 0;
  const threshold = num(category.receiptThreshold);
  if (category.requiresReceipt && !hasReceipt && (threshold === null || amount > threshold)) {
    out.push(
      threshold === null
        ? `${category.name} claims need a receipt`
        : `${category.name} claims above ${threshold.toFixed(2)} need a receipt`,
    );
  }
  if (
    category.submissionWindowDays !== null &&
    category.submissionWindowDays !== undefined &&
    claim.billDate
  ) {
    const age = daysBetween(claim.billDate, today);
    if (age !== null && age > category.submissionWindowDays) {
      out.push(
        `${category.name} claims must be submitted within ${category.submissionWindowDays} days of the bill date`,
      );
    }
  }
  return out;
}

/**
 * The approval rule for a claim: active rules whose amount band holds the
 * amount, the category-specific one before an any-category one, then the
 * narrowest band (highest minimum).
 */
export function matchRule<T extends PolicyRule>(
  rules: T[],
  category: string | null | undefined,
  amount: number,
): T | undefined {
  const fits = rules.filter((r) => {
    if (!r.isActive) return false;
    if (r.category && !same(r.category, category)) return false;
    const min = num(r.minAmount) ?? 0;
    const max = num(r.maxAmount);
    return amount >= min && (max === null || amount <= max);
  });
  fits.sort((a, b) => {
    const spec = Number(!!b.category) - Number(!!a.category);
    if (spec) return spec;
    return (num(b.minAmount) ?? 0) - (num(a.minAmount) ?? 0);
  });
  return fits[0];
}

/** The rule's levels in order (numbered 1..n even if stored out of order). */
export function orderedLevels(rule: PolicyRule | undefined): ExpenseApprovalLevel[] {
  if (!rule) return [];
  return [...(rule.levels ?? [])]
    .filter((l) => l?.role?.trim())
    .sort((a, b) => Number(a.level) - Number(b.level))
    .map((l, i) => ({ level: i + 1, role: l.role.trim() }));
}

/** Problems with an approval rule as entered. */
export function ruleProblems(rule: Partial<PolicyRule>): string[] {
  const out: string[] = [];
  if (!rule.name?.trim()) out.push('Give the rule a name');
  const min = num(rule.minAmount) ?? 0;
  const max = num(rule.maxAmount);
  if (min < 0) out.push('The minimum amount cannot be negative');
  if (max !== null && max < min) out.push('The maximum amount is below the minimum');
  if (!orderedLevels(rule as PolicyRule).length)
    out.push('Add at least one approval level with a role');
  return out;
}

export interface ApprovalTrailEntry {
  level: number;
  role: string | null;
  by: string;
  at: string;
}

/**
 * The next approval on a record that has `done` levels approved under
 * `levels` (empty = one approval by anyone). Returns the level to approve
 * (null when no rule applies), whether it completes the approval, and the
 * reason this user can't approve it, if any (apart from the role check,
 * which needs the database).
 */
export function nextApproval(
  levels: ExpenseApprovalLevel[],
  trail: ApprovalTrailEntry[],
  done: number,
  who: string,
): { level: ExpenseApprovalLevel | null; final: boolean; refusal?: string } {
  const level = levels[done] ?? null;
  if (!level) return { level: null, final: true };
  if (trail.some((t) => t.by === who)) {
    return {
      level,
      final: done + 1 >= levels.length,
      refusal: 'You already approved an earlier level; another approver must take this level',
    };
  }
  return { level, final: done + 1 >= levels.length };
}
