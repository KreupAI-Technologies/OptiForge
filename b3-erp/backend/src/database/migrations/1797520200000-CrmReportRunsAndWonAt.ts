import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * GAP-23 CRM reports: saved reports keep a run count, schedule recipients and
 * next run time (the scheduler emails the CSV); leads record when they were
 * won so the conversion report can measure time to won.
 */
export class CrmReportRunsAndWonAt1797520200000 implements MigrationInterface {
  name = 'CrmReportRunsAndWonAt1797520200000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "crm_saved_reports" ADD COLUMN IF NOT EXISTS "runCount" integer NOT NULL DEFAULT 0`,
    );
    await queryRunner.query(
      `ALTER TABLE "crm_saved_reports" ADD COLUMN IF NOT EXISTS "recipients" text`,
    );
    await queryRunner.query(
      `ALTER TABLE "crm_saved_reports" ADD COLUMN IF NOT EXISTS "nextRunAt" TIMESTAMP`,
    );
    await queryRunner.query(
      `ALTER TABLE "crm_saved_reports" ADD COLUMN IF NOT EXISTS "lastError" character varying`,
    );
    await queryRunner.query(`ALTER TABLE "crm_leads" ADD COLUMN IF NOT EXISTS "wonAt" TIMESTAMP`);
    // Leads already won: the last update is the best record of when that happened.
    await queryRunner.query(
      `UPDATE "crm_leads" SET "wonAt" = "updatedAt" WHERE "status" = 'won' AND "wonAt" IS NULL`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "crm_leads" DROP COLUMN IF EXISTS "wonAt"`);
    await queryRunner.query(`ALTER TABLE "crm_saved_reports" DROP COLUMN IF EXISTS "lastError"`);
    await queryRunner.query(`ALTER TABLE "crm_saved_reports" DROP COLUMN IF EXISTS "nextRunAt"`);
    await queryRunner.query(`ALTER TABLE "crm_saved_reports" DROP COLUMN IF EXISTS "recipients"`);
    await queryRunner.query(`ALTER TABLE "crm_saved_reports" DROP COLUMN IF EXISTS "runCount"`);
  }
}
