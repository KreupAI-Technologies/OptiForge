import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Expense categories with their claim policy and the approval matrix (the
 * settings screens kept these in the browser only), plus multi-level
 * approval progress on claims.
 */
export class ExpenseCategoriesAndApprovalRules1797620000000 implements MigrationInterface {
  name = 'ExpenseCategoriesAndApprovalRules1797620000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "hr_expense_categories" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "companyId" character varying(36) NOT NULL,
        "name" character varying(120) NOT NULL,
        "description" text,
        "maxAmount" numeric(14,2),
        "requiresReceipt" boolean NOT NULL DEFAULT true,
        "receiptThreshold" numeric(14,2),
        "submissionWindowDays" integer,
        "isActive" boolean NOT NULL DEFAULT true,
        "createdAt" TIMESTAMP NOT NULL DEFAULT now(),
        "updatedAt" TIMESTAMP NOT NULL DEFAULT now(),
        CONSTRAINT "PK_hr_expense_categories" PRIMARY KEY ("id")
      )`);
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_hr_expense_categories_companyId" ON "hr_expense_categories" ("companyId")`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS "UQ_hr_expense_categories_company_name" ON "hr_expense_categories" ("companyId", "name")`,
    );
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "hr_expense_approval_rules" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "companyId" character varying(36) NOT NULL,
        "name" character varying(160) NOT NULL,
        "category" character varying(120),
        "minAmount" numeric(14,2) NOT NULL DEFAULT 0,
        "maxAmount" numeric(14,2),
        "levels" jsonb NOT NULL DEFAULT '[]',
        "requireJustification" boolean NOT NULL DEFAULT false,
        "isActive" boolean NOT NULL DEFAULT true,
        "createdAt" TIMESTAMP NOT NULL DEFAULT now(),
        "updatedAt" TIMESTAMP NOT NULL DEFAULT now(),
        CONSTRAINT "PK_hr_expense_approval_rules" PRIMARY KEY ("id")
      )`);
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_hr_expense_approval_rules_companyId" ON "hr_expense_approval_rules" ("companyId")`,
    );
    await queryRunner.query(
      `ALTER TABLE "hr_expense_claims" ADD COLUMN IF NOT EXISTS "approvalLevel" integer NOT NULL DEFAULT 0`,
    );
    await queryRunner.query(
      `ALTER TABLE "hr_expense_claims" ADD COLUMN IF NOT EXISTS "approvalTrail" jsonb`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "hr_expense_claims" DROP COLUMN IF EXISTS "approvalTrail"`,
    );
    await queryRunner.query(
      `ALTER TABLE "hr_expense_claims" DROP COLUMN IF EXISTS "approvalLevel"`,
    );
    await queryRunner.query(`DROP TABLE IF EXISTS "hr_expense_approval_rules"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "hr_expense_categories"`);
  }
}
