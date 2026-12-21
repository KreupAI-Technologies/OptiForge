import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * crm_customer_segments.criteria was a TypeORM simple-array (comma-joined
 * text), which cannot hold rule objects. Existing entries become a JSON array
 * of their strings.
 */
export class CustomerSegmentCriteriaJson1797670000000 implements MigrationInterface {
  name = 'CustomerSegmentCriteriaJson1797670000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "crm_customer_segments"
      ALTER COLUMN "criteria" TYPE jsonb
      USING CASE
        WHEN "criteria" IS NULL OR "criteria" = '' THEN '[]'::jsonb
        ELSE to_jsonb(string_to_array("criteria", ','))
      END`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "crm_customer_segments"
      ALTER COLUMN "criteria" TYPE text
      USING CASE
        WHEN "criteria" IS NULL THEN NULL
        ELSE (SELECT string_agg(CASE WHEN jsonb_typeof(e) = 'string' THEN e #>> '{}' ELSE e::text END, ',') FROM jsonb_array_elements("criteria") e)
      END`);
  }
}
