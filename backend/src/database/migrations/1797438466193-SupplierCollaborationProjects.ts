import { MigrationInterface, QueryRunner } from 'typeorm';

/** Joint projects run with suppliers (Supplier Collaboration page). */
export class SupplierCollaborationProjects1797438466193 implements MigrationInterface {
  name = 'SupplierCollaborationProjects1797438466193';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`CREATE TABLE "procurement_supplier_collab_projects" (
      "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
      "companyId" character varying(100) NOT NULL,
      "projectNumber" character varying(50) NOT NULL,
      "title" character varying(255) NOT NULL,
      "supplierId" character varying(100) NOT NULL,
      "supplierName" character varying(255),
      "description" text,
      "status" character varying(20) NOT NULL DEFAULT 'planning',
      "priority" character varying(10) NOT NULL DEFAULT 'medium',
      "startDate" date,
      "endDate" date,
      "progress" integer NOT NULL DEFAULT 0,
      "targetSavings" numeric(15,2) NOT NULL DEFAULT 0,
      "realisedSavings" numeric(15,2),
      "team" jsonb NOT NULL DEFAULT '[]',
      "history" jsonb NOT NULL DEFAULT '[]',
      "createdBy" character varying(255),
      "completedAt" TIMESTAMP,
      "createdAt" TIMESTAMP NOT NULL DEFAULT now(),
      "updatedAt" TIMESTAMP NOT NULL DEFAULT now(),
      CONSTRAINT "PK_procurement_supplier_collab_projects" PRIMARY KEY ("id")
    )`);
    await queryRunner.query(
      `CREATE INDEX "IDX_supplier_collab_projects_company_status" ON "procurement_supplier_collab_projects" ("companyId", "status")`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "IDX_supplier_collab_projects_company_number" ON "procurement_supplier_collab_projects" ("companyId", "projectNumber")`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE "procurement_supplier_collab_projects"`);
  }
}
