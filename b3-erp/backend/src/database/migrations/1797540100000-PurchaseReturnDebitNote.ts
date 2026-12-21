import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Dispatching a purchase return raises a supplier debit note (a
 * purchase_invoices row of type Debit Note, one per return) that reduces the
 * invoice it is against once posted.
 */
export class PurchaseReturnDebitNote1797540100000 implements MigrationInterface {
  name = 'PurchaseReturnDebitNote1797540100000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "purchase_invoices" ADD COLUMN IF NOT EXISTS "debitNoteAmount" numeric(15,2) NOT NULL DEFAULT 0`,
    );
    await queryRunner.query(
      `ALTER TABLE "purchase_invoices" ADD COLUMN IF NOT EXISTS "purchaseReturnId" character varying(36)`,
    );
    await queryRunner.query(
      `ALTER TABLE "purchase_invoices" ADD COLUMN IF NOT EXISTS "againstInvoiceId" character varying(36)`,
    );
    await queryRunner.query(
      `ALTER TABLE "purchase_invoices" ADD CONSTRAINT "UQ_purchase_invoices_company_purchaseReturnId" UNIQUE ("companyId", "purchaseReturnId")`,
    );
    await queryRunner.query(
      `ALTER TABLE "purchase_returns" ADD COLUMN IF NOT EXISTS "debitNoteId" character varying(36)`,
    );
    await queryRunner.query(
      `ALTER TABLE "purchase_returns" ADD COLUMN IF NOT EXISTS "debitNoteNumber" character varying(50)`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "purchase_returns" DROP COLUMN IF EXISTS "debitNoteNumber"`,
    );
    await queryRunner.query(`ALTER TABLE "purchase_returns" DROP COLUMN IF EXISTS "debitNoteId"`);
    await queryRunner.query(
      `ALTER TABLE "purchase_invoices" DROP CONSTRAINT IF EXISTS "UQ_purchase_invoices_company_purchaseReturnId"`,
    );
    await queryRunner.query(
      `ALTER TABLE "purchase_invoices" DROP COLUMN IF EXISTS "againstInvoiceId"`,
    );
    await queryRunner.query(
      `ALTER TABLE "purchase_invoices" DROP COLUMN IF EXISTS "purchaseReturnId"`,
    );
    await queryRunner.query(
      `ALTER TABLE "purchase_invoices" DROP COLUMN IF EXISTS "debitNoteAmount"`,
    );
  }
}
