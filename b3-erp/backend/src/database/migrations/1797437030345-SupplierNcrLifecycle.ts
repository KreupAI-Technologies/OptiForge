import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Supplier NCRs get a real lifecycle (open -> investigating -> capa ->
 * verification -> closed, or cancelled) with containment, disposition and a
 * status history. Older rows keep their status; a closed one gets closedAt
 * from its last update.
 */
export class SupplierNcrLifecycle1797437030345 implements MigrationInterface {
  name = 'SupplierNcrLifecycle1797437030345';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "procurement_ncrs"
      ADD "containmentAction" text,
      ADD "disposition" character varying(30),
      ADD "quantityAffected" integer,
      ADD "assignedTo" character varying(255),
      ADD "dueDate" date,
      ADD "verificationNotes" text,
      ADD "raisedBy" character varying(255),
      ADD "closedAt" TIMESTAMP,
      ADD "closedBy" character varying(255),
      ADD "history" jsonb NOT NULL DEFAULT '[]'`);
    await queryRunner.query(
      `UPDATE "procurement_ncrs" SET "closedAt" = "updatedAt" WHERE "status" = 'closed'`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "procurement_ncrs"
      DROP COLUMN "history",
      DROP COLUMN "closedBy",
      DROP COLUMN "closedAt",
      DROP COLUMN "raisedBy",
      DROP COLUMN "verificationNotes",
      DROP COLUMN "dueDate",
      DROP COLUMN "assignedTo",
      DROP COLUMN "quantityAffected",
      DROP COLUMN "disposition",
      DROP COLUMN "containmentAction"`);
  }
}
