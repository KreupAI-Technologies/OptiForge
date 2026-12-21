import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Saved and scheduled after-sales reports (as_report_schedules). Replaces the
 * hard-coded list the reports centre used to show.
 */
export class AfterSalesReportSchedules1797530100000 implements MigrationInterface {
  name = 'AfterSalesReportSchedules1797530100000';

  public async up(q: QueryRunner): Promise<void> {
    await q.query(`CREATE TABLE "as_report_schedules" (
      "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
      "companyId" character varying(36),
      "name" character varying(200) NOT NULL,
      "template" character varying(40) NOT NULL,
      "description" text,
      "frequency" character varying(20) NOT NULL DEFAULT 'on_demand',
      "format" character varying(10) NOT NULL DEFAULT 'pdf',
      "periodDays" integer NOT NULL DEFAULT '30',
      "recipients" jsonb NOT NULL DEFAULT '[]',
      "isActive" boolean NOT NULL DEFAULT true,
      "lastGeneratedAt" TIMESTAMP,
      "lastRowCount" integer,
      "lastError" text,
      "nextRunAt" TIMESTAMP,
      "createdBy" character varying(150),
      "createdAt" TIMESTAMP NOT NULL DEFAULT now(),
      "updatedAt" TIMESTAMP NOT NULL DEFAULT now(),
      CONSTRAINT "PK_1fc9dffd5adc2bff1ffed9f71d0" PRIMARY KEY ("id"))`);
    await q.query(
      `CREATE INDEX "IDX_as_report_schedules_company" ON "as_report_schedules" ("companyId")`,
    );
    await q.query(
      `CREATE INDEX "IDX_as_report_schedules_next_run" ON "as_report_schedules" ("nextRunAt")`,
    );
  }

  public async down(q: QueryRunner): Promise<void> {
    await q.query(`DROP TABLE "as_report_schedules"`);
  }
}
