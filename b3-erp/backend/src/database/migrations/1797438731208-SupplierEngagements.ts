import { MigrationInterface, QueryRunner } from 'typeorm';

/** Supplier relationship engagements (QBRs, meetings, reviews, audits, ...). */
export class SupplierEngagements1797438731208 implements MigrationInterface {
  name = 'SupplierEngagements1797438731208';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`CREATE TABLE "procurement_supplier_engagements" (
      "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
      "companyId" character varying(100) NOT NULL,
      "type" character varying(20) NOT NULL,
      "supplierId" character varying(100),
      "supplierName" character varying(255),
      "subject" character varying(255) NOT NULL,
      "scheduledDate" date NOT NULL,
      "status" character varying(20) NOT NULL DEFAULT 'scheduled',
      "attendees" jsonb NOT NULL DEFAULT '[]',
      "agenda" text,
      "outcome" text,
      "score" integer,
      "actionItems" jsonb NOT NULL DEFAULT '[]',
      "cancelReason" text,
      "createdBy" character varying(255),
      "completedAt" TIMESTAMP,
      "completedBy" character varying(255),
      "createdAt" TIMESTAMP NOT NULL DEFAULT now(),
      "updatedAt" TIMESTAMP NOT NULL DEFAULT now(),
      CONSTRAINT "PK_procurement_supplier_engagements" PRIMARY KEY ("id")
    )`);
    await queryRunner.query(
      `CREATE INDEX "IDX_supplier_engagements_company_status" ON "procurement_supplier_engagements" ("companyId", "status")`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_supplier_engagements_company_supplier" ON "procurement_supplier_engagements" ("companyId", "supplierId")`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE "procurement_supplier_engagements"`);
  }
}
