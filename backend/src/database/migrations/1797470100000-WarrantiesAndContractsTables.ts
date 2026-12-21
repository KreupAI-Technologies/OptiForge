import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Warranties, warranty claims and service contracts move from JSON documents
 * (app_documents: after-sales.warranties, after-sales.warranty-claims,
 * after-sales.service-contracts) to warranty_registrations, warranty_claims
 * and service_contracts (Prisma-baseline tables, now TypeORM entities).
 *
 * Adds the workflow columns, the defaults TypeORM inserts rely on, drops the
 * warranty -> equipment_registry FK (no TypeORM entity; equipmentId stays an
 * optional reference) and copies the documents over, keeping their ids so
 * claims still point at their warranty. Documents without a company stay
 * behind (companyId is required).
 */
export class WarrantiesAndContractsTables1797470100000 implements MigrationInterface {
  name = 'WarrantiesAndContractsTables1797470100000';

  public async up(q: QueryRunner): Promise<void> {
    await q.query(
      `ALTER TABLE "warranty_registrations" DROP CONSTRAINT IF EXISTS "warranty_registrations_equipmentId_fkey"`,
    );
    await q.query(
      `ALTER TABLE "warranty_registrations" ADD COLUMN IF NOT EXISTS "timeline" jsonb NOT NULL DEFAULT '[]'`,
    );
    await q.query(`ALTER TABLE "warranty_claims"
      ADD COLUMN IF NOT EXISTS "serviceRequestId" text,
      ADD COLUMN IF NOT EXISTS "failureDate" TIMESTAMP(3),
      ADD COLUMN IF NOT EXISTS "coveredAmount" numeric(15,2),
      ADD COLUMN IF NOT EXISTS "approvedAmount" numeric(15,2),
      ADD COLUMN IF NOT EXISTS "timeline" jsonb NOT NULL DEFAULT '[]',
      ADD COLUMN IF NOT EXISTS "createdBy" text`);
    await q.query(`ALTER TABLE "service_contracts"
      ADD COLUMN IF NOT EXISTS "amountBilled" numeric(15,2) NOT NULL DEFAULT 0,
      ADD COLUMN IF NOT EXISTS "renewedFromId" text,
      ADD COLUMN IF NOT EXISTS "renewedToId" text,
      ADD COLUMN IF NOT EXISTS "statusReason" text,
      ADD COLUMN IF NOT EXISTS "timeline" jsonb NOT NULL DEFAULT '[]',
      ADD COLUMN IF NOT EXISTS "createdBy" text`);
    for (const t of ['warranty_registrations', 'warranty_claims', 'service_contracts']) {
      await q.query(`ALTER TABLE "${t}" ALTER COLUMN "createdAt" SET DEFAULT now()`);
      await q.query(`ALTER TABLE "${t}" ALTER COLUMN "updatedAt" SET DEFAULT now()`);
    }
    await q.query(
      `ALTER TABLE "warranty_registrations" ALTER COLUMN "registrationDate" SET DEFAULT now()`,
    );
    await q.query(`ALTER TABLE "warranty_claims" ALTER COLUMN "claimDate" SET DEFAULT now()`);
    await q.query(
      `CREATE INDEX IF NOT EXISTS "IDX_warranty_registrations_serial" ON "warranty_registrations" ("companyId", "serialNumber")`,
    );
    await q.query(
      `CREATE INDEX IF NOT EXISTS "IDX_warranty_claims_warranty" ON "warranty_claims" ("warrantyId")`,
    );
    await q.query(
      `CREATE INDEX IF NOT EXISTS "IDX_service_contracts_customer" ON "service_contracts" ("companyId", "customerId")`,
    );

    await q.query(`
      INSERT INTO "warranty_registrations" (
        "id", "warrantyCode", "warrantyNumber", "equipmentId", "serialNumber", "productName",
        "customerId", "customerName", "purchaseDate", "warrantyTypeName", "warrantyStartDate", "warrantyEndDate",
        "durationMonths", "coverageType", "exclusions", "status", "transferredFrom", "transferredTo", "transferDate",
        "isTransferred", "registeredBy", "companyId", "createdAt", "updatedAt"
      )
      SELECT d."docId",
        COALESCE(d.data->>'warrantyNumber', d."docId"), COALESCE(d.data->>'warrantyNumber', d."docId"),
        d.data->>'equipmentId',
        COALESCE(NULLIF(d.data->>'equipmentSerialNumber', ''), '-'),
        COALESCE(NULLIF(d.data->>'equipmentModel', ''), 'Product'),
        NULLIF(d.data->>'customerId', ''),
        COALESCE(NULLIF(d.data->>'customerName', ''), 'Unknown customer'),
        COALESCE((d.data->>'startDate')::timestamp, d."createdAt"),
        COALESCE(d.data->>'warrantyType', 'standard'),
        COALESCE((d.data->>'startDate')::timestamp, d."createdAt"),
        COALESCE((d.data->>'endDate')::timestamp, d."createdAt" + interval '12 months'),
        COALESCE((d.data->>'durationMonths')::int, 12),
        CASE d.data->>'coverage' WHEN 'parts_only' THEN 'parts_only' WHEN 'labor_only' THEN 'labor_only'
          WHEN 'parts_and_labor' THEN 'limited' ELSE 'comprehensive' END,
        CASE WHEN jsonb_typeof(d.data->'exclusions') = 'array'
          THEN ARRAY(SELECT jsonb_array_elements_text(d.data->'exclusions')) END,
        CASE WHEN d.data->>'status' = 'cancelled' THEN 'void' ELSE 'active' END,
        d.data->>'transferredFrom', d.data->>'transferredTo', (d.data->>'transferDate')::timestamp,
        d.data->>'transferredTo' IS NOT NULL,
        d.data->>'createdBy', d."companyId", d."createdAt", d."updatedAt"
      FROM "app_documents" d
      WHERE d."collection" = 'after-sales.warranties' AND d."companyId" IS NOT NULL
        AND NOT EXISTS (SELECT 1 FROM "warranty_registrations" w WHERE w."id" = d."docId")`);
    await q.query(`
      INSERT INTO "warranty_claims" (
        "id", "claimCode", "claimNumber", "claimDate", "warrantyId", "customerId", "customerName", "customerContact",
        "issueDescription", "defectType", "failureDate", "status", "rejectionReason", "approvedBy", "approvedAt",
        "approvalNotes", "laborCost", "partsCost", "totalClaimValue", "resolution", "createdBy", "companyId", "createdAt", "updatedAt"
      )
      SELECT d."docId",
        COALESCE(d.data->>'claimNumber', d."docId"), COALESCE(d.data->>'claimNumber', d."docId"),
        COALESCE((d.data->>'claimDate')::timestamp, d."createdAt"),
        d.data->>'warrantyId',
        NULLIF(d.data->>'customerId', ''),
        COALESCE(NULLIF(d.data->>'customerName', ''), 'Unknown customer'),
        d.data->>'contactPerson',
        COALESCE(NULLIF(d.data->>'faultDescription', ''), d.data->>'claimReason', 'Claim'),
        d.data->>'faultCategory',
        (d.data->>'faultDate')::timestamp,
        CASE d.data->>'status' WHEN 'under_review' THEN 'under_review' WHEN 'approved' THEN 'approved'
          WHEN 'in_progress' THEN 'approved' WHEN 'rejected' THEN 'rejected'
          WHEN 'completed' THEN 'closed' WHEN 'closed' THEN 'closed' ELSE 'submitted' END,
        d.data->>'rejectionReason', d.data->>'approvedBy', (d.data->>'approvalDate')::timestamp, d.data->>'approvalNotes',
        (d.data->>'laborCost')::numeric, (d.data->>'partsCost')::numeric, (d.data->>'totalCost')::numeric,
        d.data->>'resolutionNotes', d.data->>'createdBy', d."companyId", d."createdAt", d."updatedAt"
      FROM "app_documents" d
      WHERE d."collection" = 'after-sales.warranty-claims' AND d."companyId" IS NOT NULL
        AND EXISTS (SELECT 1 FROM "warranty_registrations" w WHERE w."id" = d.data->>'warrantyId')
        AND NOT EXISTS (SELECT 1 FROM "warranty_claims" c WHERE c."id" = d."docId")`);
    await q.query(`
      INSERT INTO "service_contracts" (
        "id", "contractCode", "contractNumber", "contractType", "customerId", "customerName", "customerContact",
        "customerEmail", "customerPhone", "startDate", "endDate", "durationMonths", "coverageType",
        "responseTimeHours", "resolutionTimeHours", "contractValue", "totalAmount", "paymentTerms", "billingFrequency",
        "amountPaid", "balanceDue", "termsAndConditions", "inclusions", "exclusions", "status", "approvedBy", "approvedAt",
        "autoRenewal", "statusReason", "remarks", "createdBy", "companyId", "createdAt", "updatedAt"
      )
      SELECT d."docId",
        COALESCE(d.data->>'contractNumber', d."docId"), COALESCE(d.data->>'contractNumber', d."docId"),
        COALESCE(NULLIF(d.data->>'contractType', ''), 'amc'),
        NULLIF(d.data->>'customerId', ''),
        COALESCE(NULLIF(d.data->>'customerName', ''), 'Unknown customer'),
        d.data->>'customerContactPerson', d.data->>'customerEmail', d.data->>'customerPhone',
        COALESCE((d.data->>'startDate')::timestamp, d."createdAt"),
        COALESCE((d.data->>'endDate')::timestamp, d."createdAt" + interval '12 months'),
        COALESCE((d.data->>'duration')::int, 12),
        CASE WHEN COALESCE((d.data->>'partsIncluded')::boolean, false) AND COALESCE((d.data->>'laborIncluded')::boolean, false)
          THEN 'comprehensive' WHEN COALESCE((d.data->>'partsIncluded')::boolean, false) THEN 'parts_only' ELSE 'labor_only' END,
        (d.data->>'responseTimeSLA')::int, (d.data->>'resolutionTimeSLA')::int,
        COALESCE((d.data->>'contractValue')::numeric, 0), COALESCE((d.data->>'contractValue')::numeric, 0),
        d.data->>'paymentTerms', d.data->>'billingFrequency',
        (d.data->>'totalPaid')::numeric, (d.data->>'outstandingAmount')::numeric,
        d.data->>'termsAndConditions',
        CASE WHEN jsonb_typeof(d.data->'inclusions') = 'array' THEN ARRAY(SELECT jsonb_array_elements_text(d.data->'inclusions')) END,
        CASE WHEN jsonb_typeof(d.data->'exclusions') = 'array' THEN ARRAY(SELECT jsonb_array_elements_text(d.data->'exclusions')) END,
        CASE d.data->>'status' WHEN 'active' THEN 'active' WHEN 'expired' THEN 'active' WHEN 'renewed' THEN 'renewed'
          WHEN 'terminated' THEN 'terminated' WHEN 'suspended' THEN 'suspended' ELSE 'draft' END,
        d.data->>'approvedBy', (d.data->>'approvedAt')::timestamp,
        COALESCE((d.data->>'autoRenewal')::boolean, false),
        d.data->>'terminationReason', d.data->>'notes', d.data->>'createdBy', d."companyId", d."createdAt", d."updatedAt"
      FROM "app_documents" d
      WHERE d."collection" = 'after-sales.service-contracts' AND d."companyId" IS NOT NULL
        AND NOT EXISTS (SELECT 1 FROM "service_contracts" c WHERE c."id" = d."docId")`);
    await q.query(
      `DELETE FROM "app_documents" WHERE "collection" IN ('after-sales.warranties', 'after-sales.warranty-claims', 'after-sales.service-contracts') AND "companyId" IS NOT NULL`,
    );
  }

  public async down(q: QueryRunner): Promise<void> {
    await q.query(`DROP INDEX IF EXISTS "IDX_service_contracts_customer"`);
    await q.query(`DROP INDEX IF EXISTS "IDX_warranty_claims_warranty"`);
    await q.query(`DROP INDEX IF EXISTS "IDX_warranty_registrations_serial"`);
    await q.query(
      `ALTER TABLE "warranty_claims" ALTER COLUMN "claimDate" SET DEFAULT CURRENT_TIMESTAMP`,
    );
    await q.query(
      `ALTER TABLE "warranty_registrations" ALTER COLUMN "registrationDate" SET DEFAULT CURRENT_TIMESTAMP`,
    );
    for (const t of ['warranty_registrations', 'warranty_claims', 'service_contracts']) {
      await q.query(`ALTER TABLE "${t}" ALTER COLUMN "updatedAt" DROP DEFAULT`);
      await q.query(`ALTER TABLE "${t}" ALTER COLUMN "createdAt" SET DEFAULT CURRENT_TIMESTAMP`);
    }
    await q.query(`ALTER TABLE "service_contracts"
      DROP COLUMN IF EXISTS "amountBilled", DROP COLUMN IF EXISTS "renewedFromId", DROP COLUMN IF EXISTS "renewedToId",
      DROP COLUMN IF EXISTS "statusReason", DROP COLUMN IF EXISTS "timeline", DROP COLUMN IF EXISTS "createdBy"`);
    await q.query(`ALTER TABLE "warranty_claims"
      DROP COLUMN IF EXISTS "serviceRequestId", DROP COLUMN IF EXISTS "failureDate", DROP COLUMN IF EXISTS "coveredAmount",
      DROP COLUMN IF EXISTS "approvedAmount", DROP COLUMN IF EXISTS "timeline", DROP COLUMN IF EXISTS "createdBy"`);
    await q.query(`ALTER TABLE "warranty_registrations" DROP COLUMN IF EXISTS "timeline"`);
    await q.query(
      `ALTER TABLE "warranty_registrations" ADD CONSTRAINT "warranty_registrations_equipmentId_fkey" FOREIGN KEY ("equipmentId") REFERENCES "equipment_registry"("id") ON DELETE SET NULL ON UPDATE CASCADE`,
    );
  }
}
