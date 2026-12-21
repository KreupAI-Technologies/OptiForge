import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Projects field work: discrepancy headline and reporter, the drawing
 * quantity recorded on each BOQ line at the BOQ-vs-drawing check, and the
 * planned time and client contact of a site visit.
 */
export class ProjectFieldChecks1797590000000 implements MigrationInterface {
  name = 'ProjectFieldChecks1797590000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "discrepancy_logs" ADD COLUMN IF NOT EXISTS "title" character varying(200)`,
    );
    await queryRunner.query(
      `ALTER TABLE "discrepancy_logs" ADD COLUMN IF NOT EXISTS "reportedBy" character varying`,
    );
    await queryRunner.query(
      `ALTER TABLE "boq_items" ADD COLUMN IF NOT EXISTS "drawingQty" numeric(12,2)`,
    );
    await queryRunner.query(
      `ALTER TABLE "boq_items" ADD COLUMN IF NOT EXISTS "drawingCheckNotes" text`,
    );
    await queryRunner.query(
      `ALTER TABLE "boq_items" ADD COLUMN IF NOT EXISTS "drawingCheckedAt" TIMESTAMP`,
    );
    await queryRunner.query(
      `ALTER TABLE "boq_items" ADD COLUMN IF NOT EXISTS "drawingCheckedBy" character varying`,
    );
    await queryRunner.query(
      `ALTER TABLE "pm_site_surveys" ADD COLUMN IF NOT EXISTS "visit_time" character varying`,
    );
    await queryRunner.query(
      `ALTER TABLE "pm_site_surveys" ADD COLUMN IF NOT EXISTS "contact_name" character varying`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "pm_site_surveys" DROP COLUMN IF EXISTS "contact_name"`);
    await queryRunner.query(`ALTER TABLE "pm_site_surveys" DROP COLUMN IF EXISTS "visit_time"`);
    await queryRunner.query(`ALTER TABLE "boq_items" DROP COLUMN IF EXISTS "drawingCheckedBy"`);
    await queryRunner.query(`ALTER TABLE "boq_items" DROP COLUMN IF EXISTS "drawingCheckedAt"`);
    await queryRunner.query(`ALTER TABLE "boq_items" DROP COLUMN IF EXISTS "drawingCheckNotes"`);
    await queryRunner.query(`ALTER TABLE "boq_items" DROP COLUMN IF EXISTS "drawingQty"`);
    await queryRunner.query(`ALTER TABLE "discrepancy_logs" DROP COLUMN IF EXISTS "reportedBy"`);
    await queryRunner.query(`ALTER TABLE "discrepancy_logs" DROP COLUMN IF EXISTS "title"`);
  }
}
