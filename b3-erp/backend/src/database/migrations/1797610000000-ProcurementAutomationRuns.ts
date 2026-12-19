import { MigrationInterface, QueryRunner } from 'typeorm';

/** Run history of procurement automation rules (the logs screen showed sample rows). */
export class ProcurementAutomationRuns1797610000000 implements MigrationInterface {
  name = 'ProcurementAutomationRuns1797610000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "procurement_automation_runs" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "companyId" character varying(100) NOT NULL,
        "ruleId" uuid NOT NULL,
        "mode" character varying(20) NOT NULL DEFAULT 'schedule',
        "outcome" character varying(20) NOT NULL,
        "summary" text,
        "error" text,
        "notified" integer NOT NULL DEFAULT 0,
        "startedAt" TIMESTAMP NOT NULL,
        "durationMs" integer NOT NULL DEFAULT 0,
        "createdAt" TIMESTAMP NOT NULL DEFAULT now(),
        CONSTRAINT "PK_procurement_automation_runs" PRIMARY KEY ("id")
      )`);
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_procurement_automation_runs_rule" ON "procurement_automation_runs" ("companyId", "ruleId", "startedAt")`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS "procurement_automation_runs"`);
  }
}
