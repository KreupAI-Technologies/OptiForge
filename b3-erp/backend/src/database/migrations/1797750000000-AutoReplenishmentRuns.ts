import { MigrationInterface, QueryRunner } from 'typeorm';

/** Run history of auto-replenishment configurations (the configs never ran before). */
export class AutoReplenishmentRuns1797750000000 implements MigrationInterface {
  name = 'AutoReplenishmentRuns1797750000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "auto_replenishment_runs" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "companyId" character varying(36) NOT NULL,
        "configId" uuid NOT NULL,
        "configName" character varying(255) NOT NULL,
        "trigger" character varying(20) NOT NULL,
        "ranAt" TIMESTAMP NOT NULL,
        "raised" integer NOT NULL DEFAULT 0,
        "submitted" integer NOT NULL DEFAULT 0,
        "skipped" integer NOT NULL DEFAULT 0,
        "failed" integer NOT NULL DEFAULT 0,
        "lines" jsonb NOT NULL DEFAULT '[]',
        "createdAt" TIMESTAMP NOT NULL DEFAULT now(),
        CONSTRAINT "PK_auto_replenishment_runs" PRIMARY KEY ("id")
      )`);
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_auto_replenishment_runs_config" ON "auto_replenishment_runs" ("companyId", "configId", "ranAt")`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS "auto_replenishment_runs"`);
  }
}
