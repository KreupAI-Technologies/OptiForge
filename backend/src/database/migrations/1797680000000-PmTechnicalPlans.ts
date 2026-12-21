import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Project technical design: shutter specs + confirmed drawing plan (one row
 * per project) and the accessories list. These screens kept their data in
 * browser memory before.
 */
export class PmTechnicalPlans1797680000000 implements MigrationInterface {
  name = 'PmTechnicalPlans1797680000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "pm_technical_plans" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "companyId" character varying(36) NOT NULL,
        "projectId" character varying(36) NOT NULL,
        "shutterSpecs" jsonb,
        "drawingPlan" jsonb,
        "drawingTaskId" character varying(36),
        "updatedBy" character varying(100),
        "createdAt" TIMESTAMP NOT NULL DEFAULT now(),
        "updatedAt" TIMESTAMP NOT NULL DEFAULT now(),
        CONSTRAINT "PK_pm_technical_plans" PRIMARY KEY ("id")
      )`);
    await queryRunner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS "UQ_pm_technical_plans_company_project" ON "pm_technical_plans" ("companyId", "projectId")`,
    );
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "pm_accessory_items" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "companyId" character varying(36) NOT NULL,
        "projectId" character varying(36) NOT NULL,
        "category" character varying(100) NOT NULL,
        "name" character varying(300) NOT NULL,
        "quantity" numeric(15,3) NOT NULL DEFAULT '0',
        "unit" character varying(30) NOT NULL DEFAULT 'pcs',
        "notes" text,
        "createdAt" TIMESTAMP NOT NULL DEFAULT now(),
        "updatedAt" TIMESTAMP NOT NULL DEFAULT now(),
        CONSTRAINT "PK_pm_accessory_items" PRIMARY KEY ("id")
      )`);
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_pm_accessory_items_company_project" ON "pm_accessory_items" ("companyId", "projectId")`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS "pm_accessory_items"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "pm_technical_plans"`);
  }
}
