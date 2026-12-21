import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * MRP material requirements are kept per item and supply type, so each row
 * records how it is replenished (purchase, production, transfer or
 * customer_provided). Rows written before this are NULL.
 */
export class MaterialRequirementSupplyType1797480500000 implements MigrationInterface {
  name = 'MaterialRequirementSupplyType1797480500000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "production_material_requirements" ADD COLUMN IF NOT EXISTS "supply_type" character varying(20)`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "production_material_requirements" DROP COLUMN IF EXISTS "supply_type"`,
    );
  }
}
