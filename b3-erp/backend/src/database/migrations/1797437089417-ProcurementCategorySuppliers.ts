import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Category management: the suppliers assigned to a procurement category, with
 * their role (primary / secondary / backup) and planned allocation %.
 */
export class ProcurementCategorySuppliers1797437089417 implements MigrationInterface {
  name = 'ProcurementCategorySuppliers1797437089417';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "procurement_categories" ADD COLUMN IF NOT EXISTS "supplierAssignments" jsonb NOT NULL DEFAULT '[]'`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "procurement_categories" DROP COLUMN IF EXISTS "supplierAssignments"`,
    );
  }
}
