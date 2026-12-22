import { MigrationInterface, QueryRunner } from 'typeorm';

/** The TDS section form asks for a section and a threshold; tax_masters had nowhere to keep them. */
export class TaxMasterWithholding1798190000000 implements MigrationInterface {
  name = 'TaxMasterWithholding1798190000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "tax_masters" ADD COLUMN IF NOT EXISTS "sectionCode" character varying(20), ADD COLUMN IF NOT EXISTS "thresholdAmount" numeric(15,2)`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "tax_masters" DROP COLUMN IF EXISTS "thresholdAmount", DROP COLUMN IF EXISTS "sectionCode"`,
    );
  }
}
