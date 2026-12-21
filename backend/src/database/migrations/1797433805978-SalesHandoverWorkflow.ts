import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Sales-to-project handover workflow: a handover is raised for a sales order,
 * carries its document package (linked by handoverId), is submitted by sales and
 * accepted (creating the project) or rejected by the project team.
 *
 * Older rows: statuses map In Progress -> Pending and Completed -> Accepted;
 * documents link to their handover through the shared project number, and
 * Available / Pending Review documents count as Uploaded.
 */
export class SalesHandoverWorkflow1797433805978 implements MigrationInterface {
  name = 'SalesHandoverWorkflow1797433805978';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "sales_handovers"
      ADD "orderId" character varying,
      ADD "orderNumber" character varying,
      ADD "projectId" character varying,
      ADD "contractValue" numeric(15,2),
      ADD "notes" text,
      ADD "createdBy" character varying,
      ADD "submittedAt" TIMESTAMP,
      ADD "submittedBy" character varying,
      ADD "approvedAt" TIMESTAMP,
      ADD "approvedBy" character varying,
      ADD "rejectedAt" TIMESTAMP,
      ADD "rejectedBy" character varying,
      ADD "rejectionReason" text`);
    await queryRunner.query(`ALTER TABLE "sales_handover_package_documents"
      ADD "handoverId" character varying,
      ADD "required" boolean NOT NULL DEFAULT true,
      ADD "attachmentId" character varying,
      ADD "fileName" character varying`);

    await queryRunner.query(
      `UPDATE "sales_handovers" SET "status" = 'Pending' WHERE "status" = 'In Progress'`,
    );
    await queryRunner.query(
      `UPDATE "sales_handovers" SET "status" = 'Accepted', "approvedAt" = COALESCE("handoverDate"::timestamp, "updatedAt") WHERE "status" = 'Completed'`,
    );
    await queryRunner.query(
      `UPDATE "sales_handover_package_documents" SET "status" = 'Uploaded' WHERE "status" IN ('Available', 'Pending Review')`,
    );
    await queryRunner.query(`UPDATE "sales_handover_package_documents" d
      SET "handoverId" = h."id"::text
      FROM "sales_handovers" h
      WHERE d."handoverId" IS NULL
        AND d."projectId" IS NOT NULL
        AND d."projectId" = h."projectNumber"
        AND d."companyId" IS NOT DISTINCT FROM h."companyId"`);

    await queryRunner.query(
      `CREATE INDEX "IDX_sales_handover_docs_handoverId" ON "sales_handover_package_documents" ("handoverId")`,
    );
    // One live handover per sales order (a rejected one is reworked and resubmitted, not replaced).
    await queryRunner.query(
      `CREATE UNIQUE INDEX "UQ_sales_handovers_company_order" ON "sales_handovers" ("companyId", "orderId") WHERE "orderId" IS NOT NULL`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX "UQ_sales_handovers_company_order"`);
    await queryRunner.query(`DROP INDEX "IDX_sales_handover_docs_handoverId"`);
    await queryRunner.query(
      `UPDATE "sales_handovers" SET "status" = 'Completed' WHERE "status" = 'Accepted'`,
    );
    await queryRunner.query(
      `UPDATE "sales_handovers" SET "status" = 'In Progress' WHERE "status" = 'Submitted'`,
    );
    await queryRunner.query(
      `UPDATE "sales_handover_package_documents" SET "status" = 'Available' WHERE "status" = 'Uploaded'`,
    );
    await queryRunner.query(`ALTER TABLE "sales_handover_package_documents"
      DROP COLUMN "fileName", DROP COLUMN "attachmentId", DROP COLUMN "required", DROP COLUMN "handoverId"`);
    await queryRunner.query(`ALTER TABLE "sales_handovers"
      DROP COLUMN "rejectionReason", DROP COLUMN "rejectedBy", DROP COLUMN "rejectedAt",
      DROP COLUMN "approvedBy", DROP COLUMN "approvedAt", DROP COLUMN "submittedBy",
      DROP COLUMN "submittedAt", DROP COLUMN "createdBy", DROP COLUMN "notes",
      DROP COLUMN "contractValue", DROP COLUMN "projectId", DROP COLUMN "orderNumber", DROP COLUMN "orderId"`);
  }
}
