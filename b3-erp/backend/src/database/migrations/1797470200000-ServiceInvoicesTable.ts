import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Service invoices move from JSON documents (app_documents,
 * after-sales.service-invoices) to service_invoices (Prisma-baseline table,
 * now a TypeORM entity), with the link to the draft sales invoice raised in
 * Finance. Copies the stored invoices over, keeping their ids; their stored
 * payments (after-sales.service-payments) are summed into amountPaid.
 *
 * Their stored lineItems become items (itemType amc_fee/installation_fee ->
 * contract/other). The source documents are left in app_documents as an
 * archive. (Databases that ran an earlier revision of this migration got
 * empty items and had the documents deleted; 1797484000000 makes the unpaid
 * pre-Finance invoices postable again.)
 */
export class ServiceInvoicesTable1797470200000 implements MigrationInterface {
  name = 'ServiceInvoicesTable1797470200000';

  public async up(q: QueryRunner): Promise<void> {
    await q.query(`ALTER TABLE "service_invoices"
      ADD COLUMN IF NOT EXISTS "taxRate" numeric(5,2) NOT NULL DEFAULT 18,
      ADD COLUMN IF NOT EXISTS "financeInvoiceId" text,
      ADD COLUMN IF NOT EXISTS "financeInvoiceNumber" text,
      ADD COLUMN IF NOT EXISTS "financeStatus" text,
      ADD COLUMN IF NOT EXISTS "cancellationReason" text,
      ADD COLUMN IF NOT EXISTS "timeline" jsonb NOT NULL DEFAULT '[]',
      ADD COLUMN IF NOT EXISTS "createdBy" text`);
    await q.query(`ALTER TABLE "service_invoices" ALTER COLUMN "createdAt" SET DEFAULT now()`);
    await q.query(`ALTER TABLE "service_invoices" ALTER COLUMN "updatedAt" SET DEFAULT now()`);
    await q.query(
      `CREATE INDEX IF NOT EXISTS "IDX_service_invoices_company_status" ON "service_invoices" ("companyId", "status")`,
    );
    await q.query(`
      INSERT INTO "service_invoices" (
        "id", "invoiceCode", "invoiceNumber", "invoiceDate", "dueDate", "invoiceType", "customerId", "customerName",
        "customerGst", "billingAddress", "fieldJobId", "contractId", "items", "laborCharges", "partsCharges",
        "travelCharges", "otherCharges", "subtotal", "taxableAmount", "totalTax", "totalAmount", "grandTotal",
        "amountPaid", "balanceDue", "paymentStatus", "paymentTerms", "status", "sentAt", "remarks", "createdBy",
        "companyId", "createdAt", "updatedAt"
      )
      SELECT d."docId",
        COALESCE(d.data->>'invoiceNumber', d."docId"), COALESCE(d.data->>'invoiceNumber', d."docId"),
        COALESCE((d.data->>'invoiceDate')::timestamp, d."createdAt"),
        (d.data->>'dueDate')::timestamp,
        CASE WHEN d.data->>'invoiceType' IN ('amc', 'contract') THEN 'contract'
          WHEN d.data->>'invoiceType' = 'installation' THEN 'installation' ELSE 'service' END,
        NULLIF(d.data->>'customerId', ''),
        COALESCE(NULLIF(d.data->>'customerName', ''), 'Unknown customer'),
        d.data->>'gstNumber', d.data->>'billingAddress',
        d.data->>'fieldServiceJobId',
        (SELECT c."id" FROM "service_contracts" c WHERE c."id" = d.data->>'contractId'),
        COALESCE((
          SELECT jsonb_agg(jsonb_build_object(
            'kind', CASE li->>'itemType' WHEN 'labor' THEN 'labor' WHEN 'parts' THEN 'parts' WHEN 'travel' THEN 'travel'
              WHEN 'amc_fee' THEN 'contract' ELSE 'other' END,
            'description', COALESCE(NULLIF(li->>'description', ''), li->>'itemType', 'Item'),
            'quantity', COALESCE((li->>'quantity')::numeric, 1),
            'unitPrice', COALESCE((li->>'unitPrice')::numeric, 0),
            'amount', COALESCE((li->>'amount')::numeric,
              round(COALESCE((li->>'quantity')::numeric, 1) * COALESCE((li->>'unitPrice')::numeric, 0), 2))
          ) ORDER BY o)
          FROM jsonb_array_elements(CASE WHEN jsonb_typeof(d.data->'lineItems') = 'array' THEN d.data->'lineItems' ELSE '[]'::jsonb END)
            WITH ORDINALITY AS e(li, o)
        ), '[]'::jsonb),
        (d.data->>'laborCharges')::numeric, (d.data->>'partsCharges')::numeric,
        (d.data->>'travelCharges')::numeric, (d.data->>'otherCharges')::numeric,
        COALESCE((d.data->>'subtotal')::numeric, (d.data->>'totalAmount')::numeric, 0),
        COALESCE((d.data->>'taxableAmount')::numeric, (d.data->>'subtotal')::numeric, (d.data->>'totalAmount')::numeric, 0),
        (d.data->>'totalTaxAmount')::numeric,
        COALESCE((d.data->>'totalAmount')::numeric, 0),
        COALESCE((d.data->>'grandTotal')::numeric, (d.data->>'totalAmount')::numeric, 0),
        COALESCE((SELECT sum((p.data->>'amount')::numeric) FROM "app_documents" p
                  WHERE p."collection" = 'after-sales.service-payments' AND p."companyId" = d."companyId"
                    AND p.data->>'invoiceId' = d."docId"), (d.data->>'amountPaid')::numeric, 0),
        NULL, 'pending', d.data->>'paymentTerms',
        CASE d.data->>'status' WHEN 'paid' THEN 'paid' WHEN 'partially_paid' THEN 'partially_paid'
          WHEN 'sent' THEN 'posted' WHEN 'overdue' THEN 'posted'
          WHEN 'void' THEN 'cancelled' WHEN 'cancelled' THEN 'cancelled' WHEN 'written_off' THEN 'cancelled'
          ELSE 'draft' END,
        (d.data->>'sentDate')::timestamp, d.data->>'notes', d.data->>'createdBy',
        d."companyId", d."createdAt", d."updatedAt"
      FROM "app_documents" d
      WHERE d."collection" = 'after-sales.service-invoices' AND d."companyId" IS NOT NULL
        AND NOT EXISTS (SELECT 1 FROM "service_invoices" s WHERE s."id" = d."docId")`);
    await q.query(`UPDATE "service_invoices" SET "balanceDue" = "grandTotal" - COALESCE("amountPaid", 0),
      "paymentStatus" = CASE WHEN COALESCE("amountPaid", 0) >= "grandTotal" AND "grandTotal" > 0 THEN 'paid'
        WHEN COALESCE("amountPaid", 0) > 0 THEN 'partial' ELSE 'pending' END
      WHERE "balanceDue" IS NULL`);
  }

  public async down(q: QueryRunner): Promise<void> {
    await q.query(`DROP INDEX IF EXISTS "IDX_service_invoices_company_status"`);
    await q.query(`ALTER TABLE "service_invoices" ALTER COLUMN "updatedAt" DROP DEFAULT`);
    await q.query(
      `ALTER TABLE "service_invoices" ALTER COLUMN "createdAt" SET DEFAULT CURRENT_TIMESTAMP`,
    );
    await q.query(`ALTER TABLE "service_invoices"
      DROP COLUMN IF EXISTS "taxRate", DROP COLUMN IF EXISTS "financeInvoiceId", DROP COLUMN IF EXISTS "financeInvoiceNumber",
      DROP COLUMN IF EXISTS "financeStatus", DROP COLUMN IF EXISTS "cancellationReason", DROP COLUMN IF EXISTS "timeline",
      DROP COLUMN IF EXISTS "createdBy"`);
  }
}
