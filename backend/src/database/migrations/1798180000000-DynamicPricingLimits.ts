import { MigrationInterface, QueryRunner } from 'typeorm';

/** Price floor and ceiling were numeric(5,2), so any price of 1,000 or more was refused. */
export class DynamicPricingLimits1798180000000 implements MigrationInterface {
  name = 'DynamicPricingLimits1798180000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "cpq_dynamic_pricing" ALTER COLUMN "minPriceFloor" TYPE numeric(15,2), ALTER COLUMN "maxPriceCeiling" TYPE numeric(15,2)`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "cpq_dynamic_pricing" ALTER COLUMN "minPriceFloor" TYPE numeric(5,2), ALTER COLUMN "maxPriceCeiling" TYPE numeric(5,2)`,
    );
  }
}
