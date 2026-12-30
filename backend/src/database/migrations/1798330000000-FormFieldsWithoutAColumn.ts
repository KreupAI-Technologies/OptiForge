import { MigrationInterface, QueryRunner } from 'typeorm';

/** Fields that edit and create screens ask for and that had nowhere to be stored. */
export class FormFieldsWithoutAColumn1798330000000 implements MigrationInterface {
  name = 'FormFieldsWithoutAColumn1798330000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "pm_commissioning_activities"
        ADD "project_code" varchar,
        ADD "site_location" varchar,
        ADD "equipment_count" integer,
        ADD "commissioned_equipment" integer,
        ADD "resolved_issues" integer,
        ADD "document_status" varchar,
        ADD "handover_date" varchar
    `);
    await queryRunner.query(`ALTER TABLE "production_floor_activities" ADD "details" jsonb`);
    await queryRunner.query(`ALTER TABLE "estimation_equipment_rates" ADD "details" jsonb`);
    await queryRunner.query(`ALTER TABLE "estimation_subcontractor_rates" ADD "details" jsonb`);

    // Material rates are kept in the company's own units of measure.
    await queryRunner.query(`
      ALTER TABLE "estimation_resource_rates"
        ALTER COLUMN "unit" DROP DEFAULT,
        ALTER COLUMN "unit" TYPE varchar(50) USING "unit"::text,
        ALTER COLUMN "unit" SET DEFAULT 'Each'
    `);
    await queryRunner.query(`DROP TYPE "estimation_resource_rates_unit_enum"`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TYPE "estimation_resource_rates_unit_enum" AS ENUM (
        'Each', 'Piece', 'Kilogram', 'Ton', 'Meter', 'Square Meter', 'Cubic Meter',
        'Hour', 'Day', 'Week', 'Month', 'Lump Sum', 'Liter', 'Gallon'
      )
    `);
    await queryRunner.query(`
      ALTER TABLE "estimation_resource_rates"
        ALTER COLUMN "unit" DROP DEFAULT,
        ALTER COLUMN "unit" TYPE "estimation_resource_rates_unit_enum" USING (
          CASE WHEN "unit" = ANY (enum_range(NULL::"estimation_resource_rates_unit_enum")::text[])
            THEN "unit" ELSE 'Each' END
        )::"estimation_resource_rates_unit_enum",
        ALTER COLUMN "unit" SET DEFAULT 'Each'
    `);
    await queryRunner.query(`ALTER TABLE "estimation_subcontractor_rates" DROP COLUMN "details"`);
    await queryRunner.query(`ALTER TABLE "estimation_equipment_rates" DROP COLUMN "details"`);
    await queryRunner.query(`ALTER TABLE "production_floor_activities" DROP COLUMN "details"`);
    await queryRunner.query(`
      ALTER TABLE "pm_commissioning_activities"
        DROP COLUMN "handover_date",
        DROP COLUMN "document_status",
        DROP COLUMN "resolved_issues",
        DROP COLUMN "commissioned_equipment",
        DROP COLUMN "equipment_count",
        DROP COLUMN "site_location",
        DROP COLUMN "project_code"
    `);
  }
}
