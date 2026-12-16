import { MigrationInterface, QueryRunner } from 'typeorm';

/** Which payment terms are the company's default for new quotations and orders. */
export class SalesPaymentTermsDefault1797460100000 implements MigrationInterface {
  name = 'SalesPaymentTermsDefault1797460100000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "sales_payment_terms" ADD COLUMN IF NOT EXISTS "isDefault" boolean NOT NULL DEFAULT false`,
    );
    // Net 30 was the default the order screens assumed.
    await queryRunner.query(
      `UPDATE "sales_payment_terms" t SET "isDefault" = true WHERE t."code" = 'NET30'
         AND NOT EXISTS (SELECT 1 FROM "sales_payment_terms" d WHERE d."isDefault" AND d."companyId" IS NOT DISTINCT FROM t."companyId")`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS "UQ_sales_payment_terms_default" ON "sales_payment_terms" ("companyId") WHERE "isDefault"`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX IF EXISTS "UQ_sales_payment_terms_default"`);
    await queryRunner.query(`ALTER TABLE "sales_payment_terms" DROP COLUMN "isDefault"`);
  }
}
