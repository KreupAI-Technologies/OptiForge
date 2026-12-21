import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * After-sales service requests move from JSON documents (app_documents,
 * collection after-sales.service-requests) to the service_requests table,
 * with their history in service_request_history and SLA policies in
 * sla_configurations.
 *
 * Adds the workflow / SLA / escalation columns the service uses, gives the
 * Prisma-created tables the defaults TypeORM inserts rely on, and copies the
 * stored documents over (priorities p1_critical.. -> critical..; statuses
 * assigned/pending -> acknowledged/open). Documents without a company stay
 * behind (service_requests.companyId is required).
 */
export class AfterSalesServiceRequestsTable1797437400000 implements MigrationInterface {
  name = 'AfterSalesServiceRequestsTable1797437400000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "service_requests"
      ADD COLUMN IF NOT EXISTS "serviceAddress" text,
      ADD COLUMN IF NOT EXISTS "slaPolicyId" text,
      ADD COLUMN IF NOT EXISTS "responseBreached" boolean NOT NULL DEFAULT false,
      ADD COLUMN IF NOT EXISTS "assignedAt" TIMESTAMP(3),
      ADD COLUMN IF NOT EXISTS "escalatedAt" TIMESTAMP(3),
      ADD COLUMN IF NOT EXISTS "escalationReason" text,
      ADD COLUMN IF NOT EXISTS "closureNotes" text,
      ADD COLUMN IF NOT EXISTS "onHoldReason" text,
      ADD COLUMN IF NOT EXISTS "cancellationReason" text,
      ADD COLUMN IF NOT EXISTS "warrantyId" text,
      ADD COLUMN IF NOT EXISTS "contractId" text,
      ADD COLUMN IF NOT EXISTS "createdBy" text`);
    await queryRunner.query(
      `ALTER TABLE "service_requests" ALTER COLUMN "updatedAt" SET DEFAULT CURRENT_TIMESTAMP`,
    );
    await queryRunner.query(
      `ALTER TABLE "sla_configurations" ALTER COLUMN "updatedAt" SET DEFAULT CURRENT_TIMESTAMP`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_service_requests_company_status" ON "service_requests" ("companyId", "status")`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_service_requests_customer" ON "service_requests" ("customerId")`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_service_request_history_request" ON "service_request_history" ("serviceRequestId")`,
    );

    await queryRunner.query(`
      INSERT INTO "service_requests" (
        "id", "requestCode", "requestNumber", "requestDate", "requestType",
        "customerId", "customerName", "customerContact", "customerEmail", "customerPhone", "serviceAddress",
        "productName", "serialNumber", "issueDescription", "problemReported",
        "priority", "status", "source", "slaResponseDue", "slaResolutionDue", "slaBreached",
        "assignedTechnicianId", "assignedTechnician", "escalationLevel", "escalationReason",
        "rootCause", "resolution", "acknowledgedAt", "startedAt", "completedAt", "closedAt",
        "closureNotes", "cancellationReason", "isBillable", "warrantyApplicable", "contractApplicable",
        "warrantyId", "contractId", "companyId", "createdBy", "createdAt", "updatedAt"
      )
      SELECT
        uuid_generate_v4()::text,
        COALESCE(d.data->>'requestNumber', d."docId"),
        COALESCE(d.data->>'requestNumber', d."docId"),
        COALESCE((d.data->>'createdAt')::timestamp, d."createdAt"),
        COALESCE(NULLIF(d.data->>'serviceType', ''), 'repair'),
        NULLIF(d.data->>'customerId', 'unknown'),
        COALESCE(NULLIF(d.data->>'customerName', 'Unknown'), 'Unknown customer'),
        NULLIF(d.data->>'contactPerson', 'Unknown'),
        d.data->>'contactEmail',
        NULLIF(d.data->>'contactPhone', 'Unknown'),
        NULLIF(d.data->>'serviceAddress', 'Unknown'),
        d.data->>'equipmentModel',
        d.data->>'equipmentSerialNumber',
        COALESCE(NULLIF(d.data->>'description', ''), d.data->>'subject', 'Service request'),
        d.data->>'subject',
        CASE d.data->>'priority'
          WHEN 'p1_critical' THEN 'critical' WHEN 'p2_high' THEN 'high'
          WHEN 'p4_low' THEN 'low' ELSE 'medium' END,
        CASE d.data->>'status'
          WHEN 'assigned' THEN 'acknowledged' WHEN 'pending' THEN 'open'
          WHEN 'acknowledged' THEN 'acknowledged' WHEN 'in_progress' THEN 'in_progress'
          WHEN 'on_hold' THEN 'on_hold' WHEN 'resolved' THEN 'resolved'
          WHEN 'closed' THEN 'closed' WHEN 'cancelled' THEN 'cancelled' ELSE 'open' END,
        d.data->>'channel',
        (d.data->>'responseDeadline')::timestamp,
        (d.data->>'resolutionDeadline')::timestamp,
        COALESCE(d.data->>'slaStatus', '') = 'breached',
        d.data->>'assignedTo',
        d.data->>'assignedToName',
        COALESCE((d.data->>'escalationLevel')::int, 0),
        d.data->>'escalationReason',
        d.data->>'rootCause',
        d.data->>'resolution',
        (d.data->>'acknowledgedDate')::timestamp,
        (d.data->>'workStartDate')::timestamp,
        (d.data->>'resolutionDate')::timestamp,
        (d.data->>'closureDate')::timestamp,
        d.data->>'closureNotes',
        d.data->>'cancellationReason',
        COALESCE((d.data->>'billable')::boolean, false),
        COALESCE((d.data->>'underWarranty')::boolean, false),
        COALESCE((d.data->>'underContract')::boolean, false),
        d.data->>'warrantyId',
        d.data->>'contractId',
        d."companyId",
        d.data->>'createdBy',
        d."createdAt",
        d."updatedAt"
      FROM "app_documents" d
      WHERE d."collection" = 'after-sales.service-requests'
        AND d."companyId" IS NOT NULL
        AND NOT EXISTS (
          SELECT 1 FROM "service_requests" s
          WHERE s."companyId" = d."companyId"
            AND s."requestNumber" = COALESCE(d.data->>'requestNumber', d."docId")
        )`);
    await queryRunner.query(
      `DELETE FROM "app_documents" d WHERE d."collection" = 'after-sales.service-requests' AND d."companyId" IS NOT NULL`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX IF EXISTS "IDX_service_requests_customer"`);
    await queryRunner.query(`DROP INDEX IF EXISTS "IDX_service_requests_company_status"`);
    await queryRunner.query(`ALTER TABLE "service_requests"
      DROP COLUMN IF EXISTS "serviceAddress",
      DROP COLUMN IF EXISTS "slaPolicyId",
      DROP COLUMN IF EXISTS "responseBreached",
      DROP COLUMN IF EXISTS "assignedAt",
      DROP COLUMN IF EXISTS "escalatedAt",
      DROP COLUMN IF EXISTS "escalationReason",
      DROP COLUMN IF EXISTS "closureNotes",
      DROP COLUMN IF EXISTS "onHoldReason",
      DROP COLUMN IF EXISTS "cancellationReason",
      DROP COLUMN IF EXISTS "warrantyId",
      DROP COLUMN IF EXISTS "contractId",
      DROP COLUMN IF EXISTS "createdBy"`);
  }
}
