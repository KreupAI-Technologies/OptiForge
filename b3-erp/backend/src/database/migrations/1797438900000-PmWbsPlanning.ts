import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * WBS nodes belong to a project, carry a description, their finish-to-start
 * dependencies on other nodes and the latest progress note. Schedule tasks
 * keep a baseline (the dates when the plan was last baselined) so slippage
 * can be compared against it.
 */
export class PmWbsPlanning1797438900000 implements MigrationInterface {
  name = 'PmWbsPlanning1797438900000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "pm_wbs_nodes"
      ADD "project_id" character varying,
      ADD "description" text,
      ADD "dependencies" text,
      ADD "progress_notes" text`);
    await queryRunner.query(
      `CREATE INDEX "IDX_pm_wbs_nodes_company_project" ON "pm_wbs_nodes" ("company_id", "project_id")`,
    );
    await queryRunner.query(`ALTER TABLE "pm_schedule_tasks"
      ADD "baseline_start" character varying,
      ADD "baseline_end" character varying,
      ADD "baselined_at" TIMESTAMP,
      ADD "baselined_by" character varying`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "pm_schedule_tasks"
      DROP COLUMN "baselined_by",
      DROP COLUMN "baselined_at",
      DROP COLUMN "baseline_end",
      DROP COLUMN "baseline_start"`);
    await queryRunner.query(`DROP INDEX "IDX_pm_wbs_nodes_company_project"`);
    await queryRunner.query(`ALTER TABLE "pm_wbs_nodes"
      DROP COLUMN "progress_notes",
      DROP COLUMN "dependencies",
      DROP COLUMN "description",
      DROP COLUMN "project_id"`);
  }
}
