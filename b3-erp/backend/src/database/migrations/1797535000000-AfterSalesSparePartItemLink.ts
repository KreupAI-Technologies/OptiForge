import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * After-sales spare parts point at the inventory item they are stocked as
 * (itemId / itemCode / itemName). Issuing a parts requisition posts a
 * Material Issue stock entry for those items, and the catalog shows the
 * inventory on-hand quantity instead of after_sales_spare_parts.stockLevel.
 */
export class AfterSalesSparePartItemLink1797535000000 implements MigrationInterface {
  name = 'AfterSalesSparePartItemLink1797535000000';

  public async up(q: QueryRunner): Promise<void> {
    await q.query(`ALTER TABLE "after_sales_spare_parts"
      ADD "itemId" character varying(36),
      ADD "itemCode" character varying(100),
      ADD "itemName" character varying(255)`);
  }

  public async down(q: QueryRunner): Promise<void> {
    await q.query(`ALTER TABLE "after_sales_spare_parts"
      DROP COLUMN "itemName",
      DROP COLUMN "itemCode",
      DROP COLUMN "itemId"`);
  }
}
