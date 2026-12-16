import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Supplier onboarding applications: submitted -> screening -> documentation ->
 * verification -> approval -> approved (vendor created through the vendor
 * service, linked by vendorId) or rejected.
 */
export class SupplierOnboardingApplications1797437986205 implements MigrationInterface {
  name = 'SupplierOnboardingApplications1797437986205';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`CREATE TABLE "procurement_supplier_onboarding" (
      "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
      "companyId" character varying(100) NOT NULL,
      "applicationNumber" character varying(50) NOT NULL,
      "companyName" character varying(255) NOT NULL,
      "contactName" character varying(255),
      "email" character varying(255),
      "phone" character varying(50),
      "category" character varying(100),
      "gstNumber" character varying(30),
      "panNumber" character varying(30),
      "address" text,
      "priority" character varying(10) NOT NULL DEFAULT 'medium',
      "assignedTo" character varying(255),
      "riskScore" integer,
      "status" character varying(20) NOT NULL DEFAULT 'submitted',
      "documents" jsonb NOT NULL DEFAULT '[]',
      "history" jsonb NOT NULL DEFAULT '[]',
      "notes" text,
      "rejectionReason" text,
      "vendorId" character varying(100),
      "createdBy" character varying(255),
      "decidedAt" TIMESTAMP,
      "decidedBy" character varying(255),
      "createdAt" TIMESTAMP NOT NULL DEFAULT now(),
      "updatedAt" TIMESTAMP NOT NULL DEFAULT now(),
      CONSTRAINT "PK_procurement_supplier_onboarding" PRIMARY KEY ("id")
    )`);
    await queryRunner.query(
      `CREATE INDEX "IDX_supplier_onboarding_company_status" ON "procurement_supplier_onboarding" ("companyId", "status")`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "IDX_supplier_onboarding_company_number" ON "procurement_supplier_onboarding" ("companyId", "applicationNumber")`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE "procurement_supplier_onboarding"`);
  }
}
