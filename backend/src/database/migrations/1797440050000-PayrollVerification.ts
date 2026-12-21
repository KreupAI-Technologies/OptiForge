import { MigrationInterface, QueryRunner } from 'typeorm';

/** GAP-23 payroll: who verified a run and when (Processed -> Verified step). */
export class PayrollVerification1797440050000 implements MigrationInterface {
  name = 'PayrollVerification1797440050000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "hr_payrolls" ADD COLUMN IF NOT EXISTS "verifiedBy" character varying`,
    );
    await queryRunner.query(
      `ALTER TABLE "hr_payrolls" ADD COLUMN IF NOT EXISTS "verifiedAt" TIMESTAMP`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "hr_payrolls" DROP COLUMN IF EXISTS "verifiedAt"`);
    await queryRunner.query(`ALTER TABLE "hr_payrolls" DROP COLUMN IF EXISTS "verifiedBy"`);
  }
}
