import { MigrationInterface, QueryRunner } from 'typeorm';

/** Sales reports keep the table they were generated with, and the dates they cover. */
export class SalesReportData1797460200000 implements MigrationInterface {
  name = 'SalesReportData1797460200000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "sales_reports"
      ADD COLUMN IF NOT EXISTS "fromDate" date,
      ADD COLUMN IF NOT EXISTS "toDate" date,
      ADD COLUMN IF NOT EXISTS "data" jsonb`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "sales_reports" DROP COLUMN "data", DROP COLUMN "toDate", DROP COLUMN "fromDate"`,
    );
  }
}
