import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Project change orders become a workflow (GAP-23): Draft -> Submitted ->
 * Approved | Rejected, then In Progress -> Completed. Approval adds the cost and
 * schedule impact to the project once (applied_to_project), and every
 * transition is kept in history.
 *
 * Older rows: Pending and Under Review were waiting for a decision, so they
 * become Submitted.
 */
export class PmChangeOrderWorkflow1797437176881 implements MigrationInterface {
  name = 'PmChangeOrderWorkflow1797437176881';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "pm_change_orders"
      ADD "created_by" character varying,
      ADD "submitted_by" character varying,
      ADD "submitted_at" TIMESTAMP,
      ADD "rejected_by" character varying,
      ADD "rejected_at" TIMESTAMP,
      ADD "rejection_reason" text,
      ADD "implementation_progress" integer NOT NULL DEFAULT 0,
      ADD "implementation_notes" text,
      ADD "applied_to_project" boolean NOT NULL DEFAULT false,
      ADD "history" jsonb`);
    await queryRunner.query(
      `ALTER TABLE "pm_change_orders" ALTER COLUMN "status" SET DEFAULT 'Draft'`,
    );
    await queryRunner.query(
      `UPDATE "pm_change_orders" SET "status" = 'Submitted' WHERE "status" IN ('Pending', 'Under Review')`,
    );
    // Approved before this workflow existed: treat the impact as already in the project budget.
    await queryRunner.query(
      `UPDATE "pm_change_orders" SET "applied_to_project" = true WHERE "status" IN ('Approved', 'In Progress', 'Completed')`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_pm_change_orders_company_project" ON "pm_change_orders" ("company_id", "project_id")`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX IF EXISTS "IDX_pm_change_orders_company_project"`);
    await queryRunner.query(
      `UPDATE "pm_change_orders" SET "status" = 'Pending' WHERE "status" IN ('Draft', 'Submitted')`,
    );
    await queryRunner.query(
      `ALTER TABLE "pm_change_orders" ALTER COLUMN "status" SET DEFAULT 'Pending'`,
    );
    await queryRunner.query(`ALTER TABLE "pm_change_orders"
      DROP COLUMN "history",
      DROP COLUMN "applied_to_project",
      DROP COLUMN "implementation_notes",
      DROP COLUMN "implementation_progress",
      DROP COLUMN "rejection_reason",
      DROP COLUMN "rejected_at",
      DROP COLUMN "rejected_by",
      DROP COLUMN "submitted_at",
      DROP COLUMN "submitted_by",
      DROP COLUMN "created_by"`);
  }
}
