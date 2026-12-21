import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * GAP-23 Projects engineering: BOQs are submitted and approved by someone other
 * than their creator; a project's BOM lines can be verified and locked; site
 * surveys can be saved as drafts before they are submitted (existing surveys
 * count as submitted).
 */
export class PmEngineeringApprovals1797438757617 implements MigrationInterface {
  name = 'PmEngineeringApprovals1797438757617';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "boqs"
      ADD COLUMN IF NOT EXISTS "approvedBy" character varying,
      ADD COLUMN IF NOT EXISTS "approvedAt" TIMESTAMP,
      ADD COLUMN IF NOT EXISTS "rejectionReason" text`);
    await queryRunner.query(`ALTER TABLE "pm_bom_items"
      ADD COLUMN IF NOT EXISTS "locked" boolean NOT NULL DEFAULT false,
      ADD COLUMN IF NOT EXISTS "locked_by" character varying`);
    await queryRunner.query(`ALTER TABLE "site_surveys"
      ADD COLUMN IF NOT EXISTS "status" character varying NOT NULL DEFAULT 'submitted'`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "site_surveys" DROP COLUMN IF EXISTS "status"`);
    await queryRunner.query(
      `ALTER TABLE "pm_bom_items" DROP COLUMN IF EXISTS "locked_by", DROP COLUMN IF EXISTS "locked"`,
    );
    await queryRunner.query(`ALTER TABLE "boqs"
      DROP COLUMN IF EXISTS "rejectionReason", DROP COLUMN IF EXISTS "approvedAt", DROP COLUMN IF EXISTS "approvedBy"`);
  }
}
