import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * The site-location screen collects city, state, PIN, an alternate phone and
 * delivery instructions; they had nowhere to be stored.
 */
export class DeliveryCoordinationSiteFields1797690000000 implements MigrationInterface {
  name = 'DeliveryCoordinationSiteFields1797690000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "logistics_delivery_coordinations"
        ADD COLUMN IF NOT EXISTS "siteCity" varchar(100),
        ADD COLUMN IF NOT EXISTS "siteState" varchar(100),
        ADD COLUMN IF NOT EXISTS "sitePostalCode" varchar(20),
        ADD COLUMN IF NOT EXISTS "specialInstructions" text,
        ADD COLUMN IF NOT EXISTS "alternatePhone" varchar(50)`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "logistics_delivery_coordinations"
        DROP COLUMN IF EXISTS "alternatePhone",
        DROP COLUMN IF EXISTS "specialInstructions",
        DROP COLUMN IF EXISTS "sitePostalCode",
        DROP COLUMN IF EXISTS "siteState",
        DROP COLUMN IF EXISTS "siteCity"`);
  }
}
