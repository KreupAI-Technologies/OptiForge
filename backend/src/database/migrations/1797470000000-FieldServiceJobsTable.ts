import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Field service jobs move from JSON documents (app_documents, collection
 * after-sales.field-service-jobs) to field_service_jobs, and technicians
 * become real rows in technicians (both tables came with the Prisma
 * baseline).
 *
 * Adds the dispatch / routing / audit columns, gives the tables the defaults
 * TypeORM inserts rely on (updatedAt, the 'scheduled' status), and copies the
 * stored jobs over (statuses en_route/on_site/awaiting_parts -> dispatched /
 * in_progress; P1..P4 -> critical..low). Documents without a company stay
 * behind (companyId is required).
 *
 * The work description, costs (parts, labour, travel, other, total), parts
 * consumed, the customer sign-off and the latest submitted service report
 * (after-sales.service-reports, kept whole in jobReport) are carried over.
 * The source documents are left in app_documents as an archive: nothing reads
 * them any more, and dropping them would lose any field not mapped here.
 * (Databases that ran an earlier revision of this migration had them deleted.)
 */
const num = (e: string) => `CASE WHEN (${e}) ~ '^-?[0-9]+(\\.[0-9]+)?$' THEN (${e})::numeric END`;
const rep = (k: string) => `r.data->>'${k}'`;

export class FieldServiceJobsTable1797470000000 implements MigrationInterface {
  name = 'FieldServiceJobsTable1797470000000';

  public async up(q: QueryRunner): Promise<void> {
    await q.query(`ALTER TABLE "field_service_jobs"
      ADD COLUMN IF NOT EXISTS "assignedAt" TIMESTAMP(3),
      ADD COLUMN IF NOT EXISTS "dispatchedAt" TIMESTAMP(3),
      ADD COLUMN IF NOT EXISTS "travelDistance" numeric(8,2),
      ADD COLUMN IF NOT EXISTS "routeSequence" integer,
      ADD COLUMN IF NOT EXISTS "firstTimeFix" boolean,
      ADD COLUMN IF NOT EXISTS "followUpRequired" boolean NOT NULL DEFAULT false,
      ADD COLUMN IF NOT EXISTS "cancellationReason" text,
      ADD COLUMN IF NOT EXISTS "timeline" jsonb NOT NULL DEFAULT '[]',
      ADD COLUMN IF NOT EXISTS "createdBy" text`);
    await q.query(`ALTER TABLE "field_service_jobs" ALTER COLUMN "status" SET DEFAULT 'scheduled'`);
    await q.query(
      `ALTER TABLE "technicians" ADD COLUMN IF NOT EXISTS "maxJobsPerDay" integer NOT NULL DEFAULT 4`,
    );
    for (const t of ['field_service_jobs', 'technicians']) {
      await q.query(`ALTER TABLE "${t}" ALTER COLUMN "createdAt" SET DEFAULT now()`);
      await q.query(`ALTER TABLE "${t}" ALTER COLUMN "updatedAt" SET DEFAULT now()`);
    }
    await q.query(
      `CREATE INDEX IF NOT EXISTS "IDX_field_service_jobs_company_date" ON "field_service_jobs" ("companyId", "scheduledDate")`,
    );
    await q.query(
      `CREATE INDEX IF NOT EXISTS "IDX_field_service_jobs_technician" ON "field_service_jobs" ("technicianId")`,
    );

    // Engineers named on stored jobs become technicians of their company.
    await q.query(`
      INSERT INTO "technicians" ("id", "technicianCode", "technicianName", "phone", "companyId", "createdAt", "updatedAt")
      SELECT uuid_generate_v4()::text, 'TECH-M' || row_number() OVER (PARTITION BY x."companyId" ORDER BY x.name),
             x.name, '-', x."companyId", now(), now()
      FROM (
        SELECT DISTINCT d."companyId", d.data->>'assignedEngineerName' AS name
        FROM "app_documents" d
        WHERE d."collection" = 'after-sales.field-service-jobs' AND d."companyId" IS NOT NULL
          AND COALESCE(d.data->>'assignedEngineerName', '') <> ''
      ) x
      WHERE NOT EXISTS (
        SELECT 1 FROM "technicians" t WHERE t."companyId" = x."companyId" AND t."technicianName" = x.name
      )`);

    await q.query(`
      INSERT INTO "field_service_jobs" (
        "id", "jobCode", "jobNumber", "jobType", "customerId", "customerName", "customerContact", "customerPhone",
        "serviceAddress", "siteContactPerson", "siteContactPhone", "serialNumber", "productName",
        "technicianId", "technicianName", "scheduledDate", "scheduledTimeSlot", "estimatedDuration", "priority",
        "dispatchedAt", "actualStartTime", "actualEndTime", "workDescription", "workPerformed",
        "partsUsed", "partsCost", "laborHours", "laborCost", "travelDistance", "otherCharges", "totalCost",
        "customerSignature", "signoffDate", "jobReport", "firstTimeFix", "followUpRequired",
        "status", "completionNotes", "cancellationReason", "isBillable", "customerRating", "customerFeedback",
        "createdBy", "companyId", "createdAt", "updatedAt"
      )
      SELECT
        uuid_generate_v4()::text,
        COALESCE(d.data->>'jobNumber', d."docId"),
        COALESCE(d.data->>'jobNumber', d."docId"),
        COALESCE(NULLIF(d.data->>'jobType', ''), 'repair'),
        NULLIF(d.data->>'customerId', ''),
        COALESCE(NULLIF(d.data->>'customerName', ''), 'Unknown customer'),
        d.data->>'contactPerson',
        d.data->>'contactPhone',
        COALESCE(NULLIF(d.data->>'serviceAddress', ''), '-'),
        d.data->>'siteContactPerson',
        d.data->>'siteContactPhone',
        d.data->>'equipmentSerialNumber',
        d.data->>'equipmentModel',
        (SELECT t."id" FROM "technicians" t
          WHERE t."companyId" = d."companyId" AND t."technicianName" = d.data->>'assignedEngineerName' LIMIT 1),
        NULLIF(d.data->>'assignedEngineerName', ''),
        COALESCE((d.data->>'scheduledDate')::timestamp, d."createdAt"),
        d.data->>'scheduledTimeSlot',
        CASE WHEN d.data->>'estimatedDuration' ~ '^[0-9.]+$'
          THEN round((d.data->>'estimatedDuration')::numeric * 60)::int END,
        CASE upper(left(COALESCE(d.data->>'priority', ''), 2))
          WHEN 'P1' THEN 'critical' WHEN 'P2' THEN 'high' WHEN 'P4' THEN 'low' ELSE 'medium' END,
        (d.data->>'dispatchedAt')::timestamp,
        (d.data->>'actualStartTime')::timestamp,
        (d.data->>'actualEndTime')::timestamp,
        d.data->>'problemDescription',
        COALESCE(NULLIF(d.data->>'workPerformed', ''), NULLIF(d.data#>>'{serviceReport,workPerformed}', ''),
          NULLIF(${rep('workDescription')}, ''), NULLIF(d.data->>'workSummary', '')),
        CASE WHEN jsonb_typeof(d.data->'partsUsed') = 'array' THEN (
          SELECT jsonb_agg(jsonb_build_object(
            'partNumber', p->>'partId',
            'description', COALESCE(p->>'partName', p->>'partId', 'Part'),
            'quantity', COALESCE(${num("p->>'quantity'")}, 1),
            'unitPrice', COALESCE(${num("p->>'cost'")}, 0)))
          FROM jsonb_array_elements(d.data->'partsUsed') p) END,
        COALESCE(${num("d.data->>'partsCost'")}, ${num(rep('partsCost'))}),
        COALESCE(${num("d.data->>'laborHours'")}, ${num(rep('laborHours'))}),
        COALESCE(${num("d.data->>'laborCost'")}, ${num(rep('laborCost'))}),
        ${num("d.data->>'travelDistance'")},
        COALESCE(${num("d.data->>'otherCosts'")}, ${num(rep('otherCosts'))}),
        COALESCE(${num("d.data->>'totalCost'")}, ${num(rep('totalCost'))}),
        NULLIF(${rep('customerSignature')}, ''),
        CASE WHEN NULLIF(${rep('customerSignature')}, '') IS NOT NULL THEN (${rep('signedDate')})::timestamp END,
        r.data::text,
        (d.data->>'firstTimeFix')::boolean,
        COALESCE((d.data->>'followUpRequired')::boolean, false),
        CASE d.data->>'status'
          WHEN 'dispatched' THEN 'dispatched' WHEN 'en_route' THEN 'dispatched'
          WHEN 'on_site' THEN 'in_progress' WHEN 'in_progress' THEN 'in_progress'
          WHEN 'awaiting_parts' THEN 'in_progress' WHEN 'completed' THEN 'completed'
          WHEN 'cancelled' THEN 'cancelled'
          ELSE CASE WHEN COALESCE(d.data->>'assignedEngineerName', '') <> '' THEN 'assigned' ELSE 'scheduled' END
        END,
        d.data->>'completionNotes',
        d.data->>'cancellationReason',
        COALESCE((d.data->>'billable')::boolean, true),
        (d.data->>'customerRating')::int,
        d.data->>'customerComments',
        d.data->>'createdBy',
        d."companyId",
        d."createdAt",
        d."updatedAt"
      FROM "app_documents" d
      LEFT JOIN LATERAL (
        SELECT sr.data FROM "app_documents" sr
        WHERE sr."collection" = 'after-sales.service-reports' AND sr."companyId" = d."companyId"
          AND sr.data->>'fieldServiceJobId' IN (d."docId", d.data->>'id')
        ORDER BY sr."createdAt" DESC LIMIT 1
      ) r ON true
      WHERE d."collection" = 'after-sales.field-service-jobs'
        AND d."companyId" IS NOT NULL
        AND NOT EXISTS (
          SELECT 1 FROM "field_service_jobs" j
          WHERE j."companyId" = d."companyId" AND j."jobNumber" = COALESCE(d.data->>'jobNumber', d."docId")
        )`);
  }

  public async down(q: QueryRunner): Promise<void> {
    await q.query(`DROP INDEX IF EXISTS "IDX_field_service_jobs_technician"`);
    await q.query(`DROP INDEX IF EXISTS "IDX_field_service_jobs_company_date"`);
    await q.query(`ALTER TABLE "technicians" DROP COLUMN IF EXISTS "maxJobsPerDay"`);
    for (const t of ['field_service_jobs', 'technicians']) {
      await q.query(`ALTER TABLE "${t}" ALTER COLUMN "updatedAt" DROP DEFAULT`);
      await q.query(`ALTER TABLE "${t}" ALTER COLUMN "createdAt" SET DEFAULT CURRENT_TIMESTAMP`);
    }
    await q.query(`ALTER TABLE "field_service_jobs" ALTER COLUMN "status" SET DEFAULT 'created'`);
    await q.query(`ALTER TABLE "field_service_jobs"
      DROP COLUMN IF EXISTS "assignedAt",
      DROP COLUMN IF EXISTS "dispatchedAt",
      DROP COLUMN IF EXISTS "travelDistance",
      DROP COLUMN IF EXISTS "routeSequence",
      DROP COLUMN IF EXISTS "firstTimeFix",
      DROP COLUMN IF EXISTS "followUpRequired",
      DROP COLUMN IF EXISTS "cancellationReason",
      DROP COLUMN IF EXISTS "timeline",
      DROP COLUMN IF EXISTS "createdBy"`);
  }
}
