import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Rules that wait for time to pass: when a rule was switched on (it leaves
 * tickets alone that were already past its time) and which tickets it has
 * handled (once per ticket and clock).
 */
export class SupportRuleClock1798360000000 implements MigrationInterface {
  name = 'SupportRuleClock1798360000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "support_automation_rules" ADD "activeSince" TIMESTAMP DEFAULT now()`,
    );
    await queryRunner.query(`CREATE TABLE "support_automation_runs" (
      "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
      "companyId" character varying NOT NULL,
      "ruleId" uuid NOT NULL,
      "ticketId" character varying NOT NULL,
      "clock" character varying(120) NOT NULL,
      "ok" boolean,
      "createdAt" TIMESTAMP NOT NULL DEFAULT now(),
      CONSTRAINT "PK_support_automation_runs" PRIMARY KEY ("id"),
      CONSTRAINT "FK_support_automation_runs_rule" FOREIGN KEY ("ruleId")
        REFERENCES "support_automation_rules" ("id") ON DELETE CASCADE
    )`);
    await queryRunner.query(
      `CREATE UNIQUE INDEX "UQ_support_automation_runs" ON "support_automation_runs" ("companyId", "ruleId", "ticketId", "clock")`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE "support_automation_runs"`);
    await queryRunner.query(`ALTER TABLE "support_automation_rules" DROP COLUMN "activeSince"`);
  }
}
