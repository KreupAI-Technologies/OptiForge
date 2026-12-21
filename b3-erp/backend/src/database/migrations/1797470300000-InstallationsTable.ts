import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Installations move from JSON documents (app_documents, collection
 * after-sales.installations) to the installations table (Prisma baseline).
 *
 * Adds the survey / crew / progress / audit columns, the defaults TypeORM
 * inserts rely on, and copies stored jobs over: survey and readiness states
 * become pending (scheduled when a date was set), testing becomes
 * in_progress, on_hold stays scheduled. Documents without a company stay
 * behind (companyId is required). Execution times come from the keys the old
 * service wrote (actualStartDate / actualCompletionDate), falling back to
 * actualStartTime / actualEndTime. The source documents are left in
 * app_documents as an archive. (Databases that ran an earlier revision of
 * this migration lost those times and the documents.)
 */
export class InstallationsTable1797470300000 implements MigrationInterface {
  name = 'InstallationsTable1797470300000';

  public async up(q: QueryRunner): Promise<void> {
    await q.query(`ALTER TABLE "installations"
      ADD COLUMN IF NOT EXISTS "siteSurvey" jsonb,
      ADD COLUMN IF NOT EXISTS "leadTechnicianId" text,
      ADD COLUMN IF NOT EXISTS "rescheduleCount" integer NOT NULL DEFAULT 0,
      ADD COLUMN IF NOT EXISTS "stepsDone" jsonb NOT NULL DEFAULT '[]',
      ADD COLUMN IF NOT EXISTS "customerRating" integer,
      ADD COLUMN IF NOT EXISTS "cancellationReason" text,
      ADD COLUMN IF NOT EXISTS "timeline" jsonb NOT NULL DEFAULT '[]',
      ADD COLUMN IF NOT EXISTS "createdBy" text`);
    await q.query(`ALTER TABLE "installations" ALTER COLUMN "createdAt" SET DEFAULT now()`);
    await q.query(`ALTER TABLE "installations" ALTER COLUMN "updatedAt" SET DEFAULT now()`);
    await q.query(
      `CREATE INDEX IF NOT EXISTS "IDX_installations_company_date" ON "installations" ("companyId", "scheduledDate")`,
    );

    await q.query(`
      INSERT INTO "installations" (
        "id", "installationCode", "installationNumber", "salesOrderId", "salesOrderNumber",
        "customerId", "customerName", "customerContact", "customerEmail", "customerPhone",
        "installationAddress", "siteContactPerson", "siteContactPhone", "siteReadinessNotes",
        "equipmentItems", "totalItems", "scheduledDate", "scheduledTimeSlot", "estimatedDuration",
        "leadTechnician", "actualStartDate", "actualEndDate", "installationNotes",
        "testingDone", "trainingProvided", "status", "completionPercentage",
        "createdBy", "companyId", "createdAt", "updatedAt"
      )
      SELECT
        uuid_generate_v4()::text,
        COALESCE(d.data->>'installationNumber', d."docId"),
        COALESCE(d.data->>'installationNumber', d."docId"),
        NULLIF(d.data->>'salesOrderId', ''),
        NULLIF(d.data->>'salesOrderNumber', ''),
        NULLIF(d.data->>'customerId', ''),
        COALESCE(NULLIF(d.data->>'customerName', ''), 'Unknown customer'),
        d.data->>'contactPerson',
        d.data->>'contactEmail',
        d.data->>'contactPhone',
        COALESCE(NULLIF(d.data->>'installationAddress', ''), '-'),
        d.data->>'siteContactPerson',
        d.data->>'siteContactPhone',
        d.data->>'siteInstructions',
        jsonb_build_array(jsonb_build_object(
          'productName', COALESCE(NULLIF(d.data->>'equipmentModel', ''), 'Equipment'),
          'productCode', NULL,
          'quantity', CASE WHEN d.data->>'equipmentQuantity' ~ '^[0-9]+$'
            THEN GREATEST((d.data->>'equipmentQuantity')::int, 1) ELSE 1 END,
          'serialNumber', NULLIF(d.data->>'equipmentSerialNumber', ''),
          'warrantyMonths', NULL,
          'warrantyId', NULL)),
        CASE WHEN d.data->>'equipmentQuantity' ~ '^[0-9]+$'
          THEN GREATEST((d.data->>'equipmentQuantity')::int, 1) ELSE 1 END,
        (d.data->>'scheduledDate')::timestamp,
        d.data->>'scheduledTimeSlot',
        CASE WHEN d.data->>'estimatedDuration' ~ '^[0-9.]+$'
          THEN round((d.data->>'estimatedDuration')::numeric * 60)::int END,
        NULLIF(d.data->>'teamLeaderName', ''),
        COALESCE(d.data->>'actualStartDate', d.data->>'actualStartTime')::timestamp,
        COALESCE(d.data->>'actualCompletionDate', d.data->>'actualEndDate', d.data->>'actualEndTime')::timestamp,
        d.data->>'notes',
        COALESCE((d.data->>'functionalTestCompleted')::boolean, false),
        COALESCE((d.data->>'trainingProvided')::boolean, false),
        CASE d.data->>'status'
          WHEN 'in_progress' THEN 'in_progress' WHEN 'testing' THEN 'in_progress'
          WHEN 'completed' THEN 'completed' WHEN 'handed_over' THEN 'handed_over'
          WHEN 'cancelled' THEN 'cancelled'
          ELSE CASE WHEN d.data->>'scheduledDate' IS NOT NULL THEN 'scheduled' ELSE 'pending' END
        END,
        CASE WHEN d.data->>'installationProgress' ~ '^[0-9.]+$'
          THEN LEAST(round((d.data->>'installationProgress')::numeric)::int, 100) ELSE 0 END,
        d.data->>'createdBy',
        d."companyId",
        d."createdAt",
        d."updatedAt"
      FROM "app_documents" d
      WHERE d."collection" = 'after-sales.installations'
        AND d."companyId" IS NOT NULL
        AND NOT EXISTS (
          SELECT 1 FROM "installations" i
          WHERE i."companyId" = d."companyId" AND i."installationNumber" = COALESCE(d.data->>'installationNumber', d."docId")
        )`);
  }

  public async down(q: QueryRunner): Promise<void> {
    await q.query(`DROP INDEX IF EXISTS "IDX_installations_company_date"`);
    await q.query(`ALTER TABLE "installations" ALTER COLUMN "updatedAt" DROP DEFAULT`);
    await q.query(
      `ALTER TABLE "installations" ALTER COLUMN "createdAt" SET DEFAULT CURRENT_TIMESTAMP`,
    );
    await q.query(`ALTER TABLE "installations"
      DROP COLUMN IF EXISTS "siteSurvey",
      DROP COLUMN IF EXISTS "leadTechnicianId",
      DROP COLUMN IF EXISTS "rescheduleCount",
      DROP COLUMN IF EXISTS "stepsDone",
      DROP COLUMN IF EXISTS "customerRating",
      DROP COLUMN IF EXISTS "cancellationReason",
      DROP COLUMN IF EXISTS "timeline",
      DROP COLUMN IF EXISTS "createdBy"`);
  }
}
