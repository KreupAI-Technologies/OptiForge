import { MigrationInterface, QueryRunner } from 'typeorm';

/** The unit and conversion forms ask for more than code, name and factor; `details` keeps the rest. */
export class UomDetails1798350000000 implements MigrationInterface {
  name = 'UomDetails1798350000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "core_uoms" ADD "details" jsonb`);
    await queryRunner.query(`ALTER TABLE "core_uom_conversions" ADD "details" jsonb`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "core_uom_conversions" DROP COLUMN "details"`);
    await queryRunner.query(`ALTER TABLE "core_uoms" DROP COLUMN "details"`);
  }
}
