import { MigrationInterface, QueryRunner } from 'typeorm';

/** Company-wide auto-assignment settings for support tickets. */
export class SupportAssignmentSettings1797512000000 implements MigrationInterface {
  name = 'SupportAssignmentSettings1797512000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`CREATE TABLE IF NOT EXISTS "support_assignment_settings" (
      "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
      "companyId" character varying NOT NULL,
      "autoAssignEnabled" boolean NOT NULL DEFAULT true,
      "notifyAgentOnAssign" boolean NOT NULL DEFAULT true,
      "maxTicketsPerAgent" integer NOT NULL DEFAULT 15,
      "loadBalancingThreshold" integer NOT NULL DEFAULT 80,
      "createdAt" TIMESTAMP NOT NULL DEFAULT now(),
      "updatedAt" TIMESTAMP NOT NULL DEFAULT now(),
      CONSTRAINT "PK_support_assignment_settings" PRIMARY KEY ("id")
    )`);
    await queryRunner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS "UQ_support_assignment_settings_company" ON "support_assignment_settings" ("companyId")`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS "support_assignment_settings"`);
  }
}
