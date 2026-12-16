import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Delivery notes issue goods: the warehouse the goods leave from, the Sales
 * Issue stock entry posted when the note is issued, the carrier, who issued it,
 * a dispute reason, and the order line each delivery line belongs to.
 * (Prisma model DeliveryNote / DeliveryNoteItem.)
 */
export class DeliveryNoteGoodsIssue1797436000000 implements MigrationInterface {
  name = 'DeliveryNoteGoodsIssue1797436000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "delivery_notes"
      ADD COLUMN IF NOT EXISTS "warehouseId" TEXT,
      ADD COLUMN IF NOT EXISTS "stockEntryId" TEXT,
      ADD COLUMN IF NOT EXISTS "stockEntryNumber" TEXT,
      ADD COLUMN IF NOT EXISTS "carrier" TEXT,
      ADD COLUMN IF NOT EXISTS "trackingNumber" TEXT,
      ADD COLUMN IF NOT EXISTS "issuedAt" TIMESTAMP(3),
      ADD COLUMN IF NOT EXISTS "issuedBy" TEXT,
      ADD COLUMN IF NOT EXISTS "disputeReason" TEXT`);
    await queryRunner.query(
      `ALTER TABLE "delivery_note_items" ADD COLUMN IF NOT EXISTS "orderItemId" TEXT`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "delivery_note_items" DROP COLUMN "orderItemId"`);
    await queryRunner.query(`ALTER TABLE "delivery_notes"
      DROP COLUMN "disputeReason", DROP COLUMN "issuedBy", DROP COLUMN "issuedAt",
      DROP COLUMN "trackingNumber", DROP COLUMN "carrier", DROP COLUMN "stockEntryNumber",
      DROP COLUMN "stockEntryId", DROP COLUMN "warehouseId"`);
  }
}
