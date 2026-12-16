import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Daily progress entries are submitted and then approved or returned by
 * another user; KPI targets for progress are stored per company.
 */
export class PmProgressWorkflow1797439500000 implements MigrationInterface {
  name = 'PmProgressWorkflow1797439500000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "pm_progress_entries"
      ADD "submitted_by" character varying,
      ADD "submitted_at" TIMESTAMP,
      ADD "approved_by" character varying,
      ADD "approved_at" TIMESTAMP,
      ADD "review_notes" text`);
    await queryRunner.query(`CREATE TABLE "pm_progress_kpis" (
      "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
      "company_id" character varying NOT NULL,
      "project_key" character varying NOT NULL DEFAULT 'all',
      "target_progress" integer NOT NULL DEFAULT 80,
      "task_completion" integer NOT NULL DEFAULT 90,
      "budget_variance" integer NOT NULL DEFAULT 5,
      "updated_by" character varying,
      "created_at" TIMESTAMP NOT NULL DEFAULT now(),
      "updated_at" TIMESTAMP NOT NULL DEFAULT now(),
      CONSTRAINT "PK_pm_progress_kpis" PRIMARY KEY ("id"))`);
    await queryRunner.query(
      `CREATE UNIQUE INDEX "UQ_pm_progress_kpis_company_project" ON "pm_progress_kpis" ("company_id", "project_key")`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE "pm_progress_kpis"`);
    await queryRunner.query(`ALTER TABLE "pm_progress_entries"
      DROP COLUMN "review_notes",
      DROP COLUMN "approved_at",
      DROP COLUMN "approved_by",
      DROP COLUMN "submitted_at",
      DROP COLUMN "submitted_by"`);
  }
}
