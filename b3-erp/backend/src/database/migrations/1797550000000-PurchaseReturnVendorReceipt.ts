import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * A dispatched purchase return can be marked "Received by Vendor": record the
 * vendor's reference for the receipt and who recorded it, and when.
 */
export class PurchaseReturnVendorReceipt1797550000000 implements MigrationInterface {
  name = 'PurchaseReturnVendorReceipt1797550000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "purchase_returns" ADD COLUMN IF NOT EXISTS "vendorAcknowledgmentReference" character varying(100)`,
    );
    await queryRunner.query(
      `ALTER TABLE "purchase_returns" ADD COLUMN IF NOT EXISTS "vendorAcknowledgedBy" character varying(100)`,
    );
    await queryRunner.query(
      `ALTER TABLE "purchase_returns" ADD COLUMN IF NOT EXISTS "vendorAcknowledgedAt" TIMESTAMP`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "purchase_returns" DROP COLUMN IF EXISTS "vendorAcknowledgedAt"`,
    );
    await queryRunner.query(
      `ALTER TABLE "purchase_returns" DROP COLUMN IF EXISTS "vendorAcknowledgedBy"`,
    );
    await queryRunner.query(
      `ALTER TABLE "purchase_returns" DROP COLUMN IF EXISTS "vendorAcknowledgmentReference"`,
    );
  }
}
