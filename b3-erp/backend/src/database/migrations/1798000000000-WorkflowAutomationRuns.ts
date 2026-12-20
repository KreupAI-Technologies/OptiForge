import { MigrationInterface, QueryRunner } from 'typeorm';

/** Runs of Workflow > Automation rules (event matches and manual runs). */
export class WorkflowAutomationRuns1798000000000 implements MigrationInterface {
  name = 'WorkflowAutomationRuns1798000000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TABLE "workflow_automation_runs" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "companyId" character varying NOT NULL, "ruleId" uuid NOT NULL, "trigger" character varying(20) NOT NULL, "eventType" character varying(100), "status" character varying(20) NOT NULL, "delivered" integer NOT NULL DEFAULT '0', "detail" text, "durationMs" integer NOT NULL DEFAULT '0', "createdAt" TIMESTAMP NOT NULL DEFAULT now(), CONSTRAINT "PK_7d215012fe29489e1daa8a310a8" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_d5a9f2099fe95f58b30ae9e4df" ON "workflow_automation_runs" ("companyId", "ruleId", "createdAt") `,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX "IDX_d5a9f2099fe95f58b30ae9e4df"`);
    await queryRunner.query(`DROP TABLE "workflow_automation_runs"`);
  }
}
