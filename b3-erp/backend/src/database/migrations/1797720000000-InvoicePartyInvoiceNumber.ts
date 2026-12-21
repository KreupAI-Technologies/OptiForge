import { MigrationInterface, QueryRunner } from 'typeorm';

/** The supplier's own bill number on purchase invoices, so one bill is booked once. */
export class InvoicePartyInvoiceNumber1797720000000 implements MigrationInterface {
  name = 'InvoicePartyInvoiceNumber1797720000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "invoices" ADD COLUMN IF NOT EXISTS "partyInvoiceNumber" varchar(100)`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "invoices" DROP COLUMN IF EXISTS "partyInvoiceNumber"`);
  }
}
