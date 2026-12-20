import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * procurement_automation_settings held switches nothing read: AI confidence,
 * learning mode, anomaly detection, supplier matching, predictive ordering,
 * contract renewals and an auto-approve threshold that no PO approval used.
 * Procurement automation is the rule list and its runs.
 */
export class DropProcurementAutomationSettings1798070000000 implements MigrationInterface {
  name = 'DropProcurementAutomationSettings1798070000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS "procurement_automation_settings"`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE "procurement_automation_settings" (
        "id" uuid DEFAULT uuid_generate_v4() NOT NULL,
        "companyId" character varying(100) NOT NULL,
        "confidenceThreshold" integer DEFAULT 85 NOT NULL,
        "learningMode" character varying(20) DEFAULT 'continuous' NOT NULL,
        "anomalyDetection" boolean DEFAULT true NOT NULL,
        "autoApproveUnderThreshold" boolean DEFAULT true NOT NULL,
        "autoApproveThreshold" numeric(15,2) DEFAULT 0 NOT NULL,
        "supplierMatching" boolean DEFAULT true NOT NULL,
        "predictiveOrdering" boolean DEFAULT false NOT NULL,
        "contractRenewals" boolean DEFAULT true NOT NULL,
        "updatedBy" character varying(255),
        "createdAt" timestamp without time zone DEFAULT now() NOT NULL,
        "updatedAt" timestamp without time zone DEFAULT now() NOT NULL,
        CONSTRAINT "PK_procurement_automation_settings" PRIMARY KEY ("id"),
        CONSTRAINT "UQ_procurement_automation_settings_company" UNIQUE ("companyId")
      )`);
  }
}
