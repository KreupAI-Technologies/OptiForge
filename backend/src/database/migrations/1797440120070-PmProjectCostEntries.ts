import { MigrationInterface, QueryRunner } from 'typeorm';

/** Project cost sheets take posted cost entries and an approval request (GAP-23). */
export class PmProjectCostEntries1797440120070 implements MigrationInterface {
  name = 'PmProjectCostEntries1797440120070';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "pm_project_costs"
      ADD "entries" jsonb,
      ADD "approval_status" character varying NOT NULL DEFAULT 'none',
      ADD "submitted_by" character varying,
      ADD "approver" character varying,
      ADD "approval_comments" text,
      ADD "approved_by" character varying,
      ADD "approved_at" TIMESTAMP`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "pm_project_costs"
      DROP COLUMN "approved_at",
      DROP COLUMN "approved_by",
      DROP COLUMN "approval_comments",
      DROP COLUMN "approver",
      DROP COLUMN "submitted_by",
      DROP COLUMN "approval_status",
      DROP COLUMN "entries"`);
  }
}
