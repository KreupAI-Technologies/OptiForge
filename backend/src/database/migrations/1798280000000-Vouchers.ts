import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Voucher details on journal entries and payments: the kind of voucher, whether
 * it counts in the books yet (optional, memorandum, post-dated), the cheque,
 * and the cash or bank ledger a payment went through.
 */
export class Vouchers1798280000000 implements MigrationInterface {
  name = 'Vouchers1798280000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "journal_entries"
      ADD COLUMN "voucherType" character varying(30),
      ADD COLUMN "voucherNature" character varying(20) NOT NULL DEFAULT 'Regular',
      ADD COLUMN "chequeNumber" character varying(50),
      ADD COLUMN "chequeDate" date`);
    await queryRunner.query(`ALTER TABLE "payments"
      ADD COLUMN "isPostDated" boolean NOT NULL DEFAULT false,
      ADD COLUMN "ledgerAccountId" character varying`);
    // Vouchers already posted by an invoice, a supplier bill or a payment.
    await queryRunner.query(`UPDATE "journal_entries" j
      SET "voucherType" = CASE i."invoiceType"::text
        WHEN 'Purchase Invoice' THEN 'Purchase'
        WHEN 'Credit Note' THEN 'Credit Note'
        WHEN 'Debit Note' THEN 'Debit Note'
        ELSE 'Sales' END
      FROM "invoices" i WHERE j."sourceType" = 'Invoice' AND i."id"::text = j."sourceId"`);
    await queryRunner.query(`UPDATE "journal_entries" j
      SET "voucherType" = CASE b."invoiceType"::text WHEN 'Debit Note' THEN 'Debit Note' ELSE 'Purchase' END
      FROM "purchase_invoices" b WHERE j."sourceType" = 'Purchase Invoice' AND b."id"::text = j."sourceId"`);
    await queryRunner.query(`UPDATE "journal_entries" j
      SET "voucherType" = p."paymentType"::text
      FROM "payments" p WHERE j."sourceType" = 'Payment' AND p."id"::text = j."sourceId"`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "payments" DROP COLUMN "ledgerAccountId", DROP COLUMN "isPostDated"`,
    );
    await queryRunner.query(
      `ALTER TABLE "journal_entries" DROP COLUMN "chequeDate", DROP COLUMN "chequeNumber", DROP COLUMN "voucherNature", DROP COLUMN "voucherType"`,
    );
  }
}
