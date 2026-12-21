import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * CPQ numbering schemes per company: prefix, separator, year/month parts and
 * counter width for quote, proposal and contract numbers (cpq_settings).
 */
export class CpqNumberingSchemes1797441000000 implements MigrationInterface {
  name = 'CpqNumberingSchemes1797441000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "cpq_settings" ADD COLUMN IF NOT EXISTS "numberingSchemes" json`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "cpq_settings" DROP COLUMN "numberingSchemes"`);
  }
}
