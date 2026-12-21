import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * The CPQ approval matrix now decides which quotes need whose sign-off:
 * - cpq_quotes.approvalSignoffs keeps the sign-offs collected while pending;
 * - cpq_approval_matrix.autoEscalateAfterHours is dropped (nothing escalated);
 * - rules saved in the old demo shape ({field, operator: gt|between, min, max},
 *   approvers as a list of names) are converted; rules that can't be read
 *   (payment terms, custom flags) are switched off rather than guessed.
 */
type Legacy = Record<string, unknown>;

const FIELD_TO_TYPE: Record<string, string> = {
  discountPercentage: 'discount_percent',
  discount: 'discount_percent',
  totalValue: 'deal_value',
  totalAmount: 'deal_value',
  dealValue: 'deal_value',
  marginPercentage: 'margin_percent',
  margin: 'margin_percent',
};
const OPS: Record<string, string> = {
  gt: 'greater_than',
  lt: 'less_than',
  eq: 'equals',
  between: 'between',
};
const TYPES = ['deal_value', 'discount_percent', 'margin_percent'];

function convert(
  condition: Legacy | null,
  approvers: unknown,
): { condition: Legacy; approvers: unknown } | null {
  if (!condition) return null;
  let next: Legacy | null = null;
  if (typeof condition.type === 'string' && TYPES.includes(condition.type)) {
    next = condition;
  } else if (typeof condition.field === 'string' && FIELD_TO_TYPE[condition.field]) {
    const operator = OPS[String(condition.operator)] ?? String(condition.operator);
    const value =
      operator === 'between'
        ? [Number(condition.min), Number(condition.max)]
        : Number(condition.value);
    if (!['greater_than', 'less_than', 'equals', 'between'].includes(operator)) return null;
    if ([value].flat().some((v) => !Number.isFinite(v as number))) return null;
    next = { type: FIELD_TO_TYPE[condition.field], operator, value };
  }
  if (!next) return null;
  const list = Array.isArray(approvers) ? approvers : [];
  const fixed = list
    .map((a) => (typeof a === 'string' ? { role: a, count: 1 } : a))
    .filter(
      (a): a is { role: string; count: number } => !!a && typeof (a as Legacy).role === 'string',
    );
  if (!fixed.length) return null;
  return { condition: next, approvers: fixed };
}

export class CpqApprovalMatrixSignoffs1798060000000 implements MigrationInterface {
  name = 'CpqApprovalMatrixSignoffs1798060000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "cpq_quotes" ADD COLUMN IF NOT EXISTS "approvalSignoffs" json`,
    );
    await queryRunner.query(
      `ALTER TABLE "cpq_approval_matrix" DROP COLUMN IF EXISTS "autoEscalateAfterHours"`,
    );
    const rows: { id: string; condition: Legacy | null; requiredApprovers: unknown }[] =
      await queryRunner.query(
        `SELECT id, condition, "requiredApprovers" FROM "cpq_approval_matrix"`,
      );
    for (const row of rows) {
      const fixed = convert(row.condition, row.requiredApprovers);
      if (fixed) {
        await queryRunner.query(
          `UPDATE "cpq_approval_matrix" SET condition = $1::json, "requiredApprovers" = $2::json WHERE id = $3`,
          [JSON.stringify(fixed.condition), JSON.stringify(fixed.approvers), row.id],
        );
      } else {
        await queryRunner.query(
          `UPDATE "cpq_approval_matrix" SET "isActive" = false WHERE id = $1`,
          [row.id],
        );
      }
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "cpq_approval_matrix" ADD COLUMN IF NOT EXISTS "autoEscalateAfterHours" integer`,
    );
    await queryRunner.query(`ALTER TABLE "cpq_quotes" DROP COLUMN IF EXISTS "approvalSignoffs"`);
  }
}
