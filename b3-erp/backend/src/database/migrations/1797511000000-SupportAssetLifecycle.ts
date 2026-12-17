import { MigrationInterface, QueryRunner } from 'typeorm';

/** Support assets: maintenance jobs and movements of hardware assets. */
export class SupportAssetLifecycle1797511000000 implements MigrationInterface {
  name = 'SupportAssetLifecycle1797511000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`CREATE TABLE IF NOT EXISTS "support_hw_maintenance_jobs" (
      "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
      "companyId" character varying NOT NULL,
      "maintenanceNumber" character varying NOT NULL,
      "assetId" uuid NOT NULL,
      "assetTag" character varying,
      "assetName" character varying,
      "assetCategory" character varying,
      "maintenanceType" character varying NOT NULL DEFAULT 'Preventive',
      "priority" character varying NOT NULL DEFAULT 'Medium',
      "status" character varying NOT NULL DEFAULT 'Scheduled',
      "frequency" character varying NOT NULL DEFAULT 'One-time',
      "dueDate" date NOT NULL,
      "description" text,
      "estimatedDuration" character varying,
      "estimatedCost" numeric(12,2) NOT NULL DEFAULT '0',
      "actualCost" numeric(12,2),
      "technician" character varying,
      "team" character varying,
      "contactEmail" character varying,
      "notes" text,
      "assetPreviousStatus" character varying,
      "startedAt" TIMESTAMP,
      "completedAt" TIMESTAMP,
      "downtimeMinutes" integer,
      "createdAt" TIMESTAMP NOT NULL DEFAULT now(),
      "updatedAt" TIMESTAMP NOT NULL DEFAULT now(),
      CONSTRAINT "PK_support_hw_maintenance_jobs" PRIMARY KEY ("id")
    )`);
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_support_hw_maintenance_jobs_company_asset" ON "support_hw_maintenance_jobs" ("companyId", "assetId")`,
    );
    await queryRunner.query(`CREATE TABLE IF NOT EXISTS "support_hw_movements" (
      "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
      "companyId" character varying NOT NULL,
      "movementNumber" character varying NOT NULL,
      "assetId" uuid NOT NULL,
      "assetTag" character varying,
      "assetName" character varying,
      "movementType" character varying NOT NULL DEFAULT 'Transfer',
      "status" character varying NOT NULL DEFAULT 'Pending',
      "fromPlace" jsonb,
      "toPlace" jsonb,
      "requestedBy" character varying,
      "requestedByDepartment" character varying,
      "scheduledDate" date,
      "notes" text,
      "startedAt" TIMESTAMP,
      "completedAt" TIMESTAMP,
      "cancelledAt" TIMESTAMP,
      "cancelReason" text,
      "createdAt" TIMESTAMP NOT NULL DEFAULT now(),
      "updatedAt" TIMESTAMP NOT NULL DEFAULT now(),
      CONSTRAINT "PK_support_hw_movements" PRIMARY KEY ("id")
    )`);
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_support_hw_movements_company_asset" ON "support_hw_movements" ("companyId", "assetId")`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS "support_hw_movements"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "support_hw_maintenance_jobs"`);
  }
}
