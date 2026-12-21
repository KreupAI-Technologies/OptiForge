import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * CRM activities had two stores: the Prisma table `crm_activities` (served by
 * crm/activities) and the TypeORM table `crm_activity_records` (served by
 * crm/activity-records, used by the newer pages). `crm_activity_records` is now
 * the only one. This migration:
 *
 * - adds `contactId` and `customerId` to `crm_activity_records`, so an activity
 *   copied from `crm_activities` keeps its contact and customer links next to
 *   the record it is about (relatedType / relatedId);
 * - copies the live rows of `crm_activities` (isActive = true; soft-deleted
 *   rows are not carried over) into `crm_activity_records`.
 *
 * Mapping: the id is kept when it is a uuid, otherwise derived from it
 * (md5 → uuid, stable); relatedType / relatedId is the opportunity, else the
 * lead, else the customer, else the contact; startDate → scheduledAt,
 * completedDate → completedAt, duration → durationMinutes, assignedToName (or
 * assignedToId) → assignedTo, the contact's name → contactName, the
 * opportunity's name → relatedTo, nextSteps is appended to the description,
 * tags become the comma list the entity stores. endDate, performedBy*,
 * isVirtual, followUp* and attachments have no column and are not copied.
 *
 * Idempotent: rows already present (same id) are skipped, so running it again
 * copies nothing twice. `crm_activities` itself is left in place as a legacy
 * table (no code reads it any more); dropping it is a later, separate step.
 */
export class ConsolidateCrmActivities1797525000000 implements MigrationInterface {
  name = 'ConsolidateCrmActivities1797525000000';

  /** New id of a crm_activities row: its own id when that is a uuid. */
  private static readonly NEW_ID = `CASE WHEN a."id" ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
      THEN a."id"::uuid ELSE md5('crm_activities:' || a."id")::uuid END`;

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "crm_activity_records" ADD COLUMN IF NOT EXISTS "contactId" character varying`,
    );
    await queryRunner.query(
      `ALTER TABLE "crm_activity_records" ADD COLUMN IF NOT EXISTS "customerId" character varying`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_crm_activity_records_customer" ON "crm_activity_records" ("customerId")`,
    );

    const [{ present }] = await queryRunner.query(
      `SELECT to_regclass('public.crm_activities') IS NOT NULL AS present`,
    );
    if (!present) return;
    const contacts = (
      await queryRunner.query(`SELECT to_regclass('public.crm_contacts') IS NOT NULL AS p`)
    )[0].p;
    const opps = (
      await queryRunner.query(`SELECT to_regclass('public.crm_opportunities') IS NOT NULL AS p`)
    )[0].p;

    await queryRunner.query(`
      INSERT INTO "crm_activity_records" (
        "id", "companyId", "type", "subject", "description", "status", "priority",
        "relatedTo", "relatedType", "relatedId", "contactId", "contactName", "customerId",
        "assignedTo", "dueDate", "scheduledAt", "completedAt", "durationMinutes",
        "outcome", "location", "meetingLink", "tags", "like_count", "createdAt", "updatedAt"
      )
      SELECT
        ${ConsolidateCrmActivities1797525000000.NEW_ID},
        a."companyId",
        a."type",
        a."subject",
        CASE WHEN NULLIF(btrim(a."nextSteps"), '') IS NULL THEN a."description"
             ELSE concat_ws(E'\\n\\n', NULLIF(a."description", ''), 'Next steps: ' || a."nextSteps") END,
        a."status",
        a."priority",
        ${opps ? 'o."name"' : 'NULL'},
        CASE WHEN a."opportunityId" IS NOT NULL THEN 'opportunity'
             WHEN a."leadId" IS NOT NULL THEN 'lead'
             WHEN a."customerId" IS NOT NULL THEN 'customer'
             WHEN a."contactId" IS NOT NULL THEN 'contact' END,
        COALESCE(a."opportunityId", a."leadId", a."customerId", a."contactId"),
        a."contactId",
        ${contacts ? `NULLIF(btrim(concat_ws(' ', c."firstName", c."lastName")), '')` : 'NULL'},
        a."customerId",
        COALESCE(a."assignedToName", a."assignedToId"),
        a."dueDate",
        a."startDate",
        a."completedDate",
        a."duration",
        a."outcome",
        a."location",
        a."meetingLink",
        NULLIF(array_to_string(a."tags", ','), ''),
        0,
        a."createdAt",
        a."updatedAt"
      FROM "crm_activities" a
      ${contacts ? 'LEFT JOIN "crm_contacts" c ON c."id" = a."contactId"' : ''}
      ${opps ? 'LEFT JOIN "crm_opportunities" o ON o."id" = a."opportunityId"' : ''}
      WHERE a."isActive" = true
      ON CONFLICT ("id") DO NOTHING
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    const [{ present }] = await queryRunner.query(
      `SELECT to_regclass('public.crm_activities') IS NOT NULL AS present`,
    );
    if (present) {
      // Remove the copies; the originals are still in crm_activities.
      await queryRunner.query(`
        DELETE FROM "crm_activity_records" r
        USING "crm_activities" a
        WHERE r."id" = ${ConsolidateCrmActivities1797525000000.NEW_ID}
      `);
    }
    await queryRunner.query(`DROP INDEX IF EXISTS "IDX_crm_activity_records_customer"`);
    await queryRunner.query(
      `ALTER TABLE "crm_activity_records" DROP COLUMN IF EXISTS "customerId"`,
    );
    await queryRunner.query(`ALTER TABLE "crm_activity_records" DROP COLUMN IF EXISTS "contactId"`);
  }
}
