import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * GAP-23 CRM activities: link an activity record to the record it is about
 * (lead / opportunity / customer id), so a lead's timeline can list the calls,
 * emails, meetings and notes logged against it.
 */
export class CrmActivityRelatedId1797520000000 implements MigrationInterface {
  name = 'CrmActivityRelatedId1797520000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "crm_activity_records" ADD COLUMN IF NOT EXISTS "relatedId" character varying`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_crm_activity_records_related" ON "crm_activity_records" ("relatedType", "relatedId")`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX IF EXISTS "IDX_crm_activity_records_related"`);
    await queryRunner.query(`ALTER TABLE "crm_activity_records" DROP COLUMN IF EXISTS "relatedId"`);
  }
}
