import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Brings records written by the old safety pages into the workflow states the
 * safety services and boards now use:
 * - inspections / findings saved as 'Scheduled', 'In Progress', 'Completed'...
 * - PPE handed out as recordType 'assignment' (tracking page) or 'issuance'
 *   (issuance page) instead of 'issue'
 * - wellness checkups / ergonomics / programmes saved with capitalised states
 * The original values are kept in meta (legacyStatus / legacyRecordType).
 * Data-only: down() leaves the normalised values in place.
 */
export class SafetyLegacyStatuses1797483100000 implements MigrationInterface {
  name = 'SafetyLegacyStatuses1797483100000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // Inspections: anything not yet done can still be completed or cancelled.
    await queryRunner.query(`
      UPDATE "hr_safety_inspections"
         SET "meta" = COALESCE("meta", '{}'::jsonb) || jsonb_build_object('legacyStatus', "status"),
             "status" = CASE
               WHEN LOWER("status") IN ('completed', 'done') THEN 'completed'
               WHEN LOWER("status") IN ('cancelled', 'canceled') THEN 'cancelled'
               ELSE 'scheduled' END
       WHERE "recordType" IN ('inspection', 'schedule')
         AND "status" NOT IN ('scheduled', 'completed', 'cancelled')`);
    await queryRunner.query(`
      UPDATE "hr_safety_inspections"
         SET "meta" = COALESCE("meta", '{}'::jsonb) || jsonb_build_object('legacyStatus', "status"),
             "status" = CASE
               WHEN LOWER("status") = 'resolved' THEN 'resolved'
               WHEN LOWER("status") IN ('closed', 'verified') THEN 'closed'
               ELSE 'open' END
       WHERE "recordType" = 'finding'
         AND "status" NOT IN ('open', 'resolved', 'closed')`);

    // PPE handed to employees by the old pages becomes an 'issue' still with the employee
    // unless it was recorded as returned / lost / replaced.
    await queryRunner.query(`
      UPDATE "hr_safety_ppe"
         SET "meta" = COALESCE("meta", '{}'::jsonb)
                      || jsonb_build_object('legacyRecordType', "recordType", 'legacyStatus', "status"),
             "recordType" = 'issue',
             "status" = CASE
               WHEN LOWER("status") = 'returned' THEN 'returned'
               WHEN LOWER("status") = 'lost' THEN 'lost'
               WHEN LOWER("status") = 'replaced' THEN 'replaced'
               ELSE 'issued' END
       WHERE "recordType" IN ('assignment', 'issuance')`);

    // Wellness: checkups and ergonomic assessments, then programmes.
    await queryRunner.query(`
      UPDATE "hr_safety_wellness"
         SET "meta" = COALESCE("meta", '{}'::jsonb) || jsonb_build_object('legacyStatus', "status"),
             "status" = CASE
               WHEN LOWER("status") IN ('completed', 'done') THEN 'completed'
               WHEN LOWER("status") IN ('cancelled', 'canceled') THEN 'cancelled'
               WHEN LOWER("status") IN ('action required', 'action-required') THEN 'action-required'
               ELSE 'scheduled' END
       WHERE "recordType" IN ('checkup', 'ergonomics')
         AND "status" NOT IN ('scheduled', 'completed', 'cancelled', 'action-required')`);
    await queryRunner.query(`
      UPDATE "hr_safety_wellness"
         SET "meta" = COALESCE("meta", '{}'::jsonb) || jsonb_build_object('legacyStatus', "status"),
             "status" = CASE WHEN LOWER("status") IN ('active', 'ongoing', 'open', 'upcoming') THEN 'active' ELSE 'closed' END
       WHERE "recordType" = 'program'
         AND "status" NOT IN ('active', 'closed')`);
  }

  public async down(): Promise<void> {
    // Data normalisation only; the original values remain in meta.
  }
}
