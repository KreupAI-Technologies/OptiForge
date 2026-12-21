import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * A kit makes one output item (the assembled kit). Completing an assembly
 * order issues the components and receives this item; a disassembly does the
 * reverse. Kitting orders remember the stock entry that moved their stock,
 * so a retried completion moves it once.
 */
export class KitOutputItem1797540000000 implements MigrationInterface {
  name = 'KitOutputItem1797540000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "inv_kits" ADD COLUMN IF NOT EXISTS "outputItemId" TEXT`);
    await queryRunner.query(
      `ALTER TABLE "inv_kits" ADD COLUMN IF NOT EXISTS "outputItemCode" TEXT`,
    );
    await queryRunner.query(
      `ALTER TABLE "inv_kits" ADD COLUMN IF NOT EXISTS "outputItemName" TEXT`,
    );
    await queryRunner.query(
      `ALTER TABLE "inv_kitting_orders" ADD COLUMN IF NOT EXISTS "stockEntryId" TEXT`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "inv_kitting_orders" DROP COLUMN IF EXISTS "stockEntryId"`,
    );
    await queryRunner.query(`ALTER TABLE "inv_kits" DROP COLUMN IF EXISTS "outputItemName"`);
    await queryRunner.query(`ALTER TABLE "inv_kits" DROP COLUMN IF EXISTS "outputItemCode"`);
    await queryRunner.query(`ALTER TABLE "inv_kits" DROP COLUMN IF EXISTS "outputItemId"`);
  }
}
