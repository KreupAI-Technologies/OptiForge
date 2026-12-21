import { MigrationInterface, QueryRunner } from 'typeorm';

/** Per-company procurement automation configuration (one row per company). */
export class ProcurementAutomationSettings1797437787524 implements MigrationInterface {
  name = 'ProcurementAutomationSettings1797437787524';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`CREATE TABLE IF NOT EXISTS "procurement_automation_settings" (
      "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
      "companyId" character varying(100) NOT NULL,
      "confidenceThreshold" integer NOT NULL DEFAULT 85,
      "learningMode" character varying(20) NOT NULL DEFAULT 'continuous',
      "anomalyDetection" boolean NOT NULL DEFAULT true,
      "autoApproveUnderThreshold" boolean NOT NULL DEFAULT true,
      "autoApproveThreshold" numeric(15,2) NOT NULL DEFAULT 0,
      "supplierMatching" boolean NOT NULL DEFAULT true,
      "predictiveOrdering" boolean NOT NULL DEFAULT false,
      "contractRenewals" boolean NOT NULL DEFAULT true,
      "updatedBy" character varying(255),
      "createdAt" TIMESTAMP NOT NULL DEFAULT now(),
      "updatedAt" TIMESTAMP NOT NULL DEFAULT now(),
      CONSTRAINT "PK_procurement_automation_settings" PRIMARY KEY ("id"),
      CONSTRAINT "UQ_procurement_automation_settings_company" UNIQUE ("companyId")
    )`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS "procurement_automation_settings"`);
  }
}
