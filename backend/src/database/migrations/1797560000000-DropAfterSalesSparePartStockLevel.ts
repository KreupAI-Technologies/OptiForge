import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Drops after_sales_spare_parts.stockLevel. Since 1797535000000 a spare part's
 * stock is the inventory on-hand quantity of its linked item (itemId); the old
 * counter was neither moved nor shown, so keeping it only invited stale reads.
 */
export class DropAfterSalesSparePartStockLevel1797560000000 implements MigrationInterface {
  name = 'DropAfterSalesSparePartStockLevel1797560000000';

  public async up(q: QueryRunner): Promise<void> {
    await q.query(`ALTER TABLE "after_sales_spare_parts" DROP COLUMN IF EXISTS "stockLevel"`);
  }

  public async down(q: QueryRunner): Promise<void> {
    await q.query(
      `ALTER TABLE "after_sales_spare_parts" ADD "stockLevel" integer NOT NULL DEFAULT '0'`,
    );
  }
}
