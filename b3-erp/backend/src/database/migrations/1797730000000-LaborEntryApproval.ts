import { MigrationInterface, QueryRunner } from 'typeorm';

/** Project labour entries get an approval state and who raised / decided them. */
export class LaborEntryApproval1797730000000 implements MigrationInterface {
  name = 'LaborEntryApproval1797730000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "pm_labor_entries" ADD COLUMN IF NOT EXISTS "status" varchar NOT NULL DEFAULT 'pending'`,
    );
    await queryRunner.query(
      `ALTER TABLE "pm_labor_entries" ADD COLUMN IF NOT EXISTS "created_by" varchar`,
    );
    await queryRunner.query(
      `ALTER TABLE "pm_labor_entries" ADD COLUMN IF NOT EXISTS "approved_by" varchar`,
    );
    await queryRunner.query(
      `ALTER TABLE "pm_labor_entries" ADD COLUMN IF NOT EXISTS "approved_at" TIMESTAMP`,
    );
    await queryRunner.query(
      `ALTER TABLE "pm_labor_entries" ADD COLUMN IF NOT EXISTS "rejected_by" varchar`,
    );
    await queryRunner.query(
      `ALTER TABLE "pm_labor_entries" ADD COLUMN IF NOT EXISTS "rejected_at" TIMESTAMP`,
    );
    await queryRunner.query(
      `ALTER TABLE "pm_labor_entries" ADD COLUMN IF NOT EXISTS "decision_notes" text`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    for (const col of [
      'decision_notes',
      'rejected_at',
      'rejected_by',
      'approved_at',
      'approved_by',
      'created_by',
      'status',
    ]) {
      await queryRunner.query(`ALTER TABLE "pm_labor_entries" DROP COLUMN IF EXISTS "${col}"`);
    }
  }
}
