import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Support scheduled reports are now sent: each schedule records the outcome
 * of its last run, and the sender scans active schedules by next run.
 */
export class SupportReportScheduleRuns1797515000000 implements MigrationInterface {
  name = 'SupportReportScheduleRuns1797515000000';

  public async up(q: QueryRunner): Promise<void> {
    await q.query(
      `ALTER TABLE "support_report_schedules" ADD "lastRunStatus" character varying(20)`,
    );
    await q.query(`ALTER TABLE "support_report_schedules" ADD "lastError" text`);
    await q.query(`ALTER TABLE "support_report_schedules" ADD "lastRowCount" integer`);
    await q.query(`ALTER TABLE "support_report_schedules" ADD "lastDeliveredCount" integer`);
    await q.query(
      `ALTER TABLE "support_report_schedules" ADD "runCount" integer NOT NULL DEFAULT '0'`,
    );
    await q.query(
      `CREATE INDEX "IDX_support_report_schedules_due" ON "support_report_schedules" ("isActive", "nextRunAt")`,
    );
  }

  public async down(q: QueryRunner): Promise<void> {
    await q.query(`DROP INDEX "public"."IDX_support_report_schedules_due"`);
    await q.query(`ALTER TABLE "support_report_schedules" DROP COLUMN "runCount"`);
    await q.query(`ALTER TABLE "support_report_schedules" DROP COLUMN "lastDeliveredCount"`);
    await q.query(`ALTER TABLE "support_report_schedules" DROP COLUMN "lastRowCount"`);
    await q.query(`ALTER TABLE "support_report_schedules" DROP COLUMN "lastError"`);
    await q.query(`ALTER TABLE "support_report_schedules" DROP COLUMN "lastRunStatus"`);
  }
}
