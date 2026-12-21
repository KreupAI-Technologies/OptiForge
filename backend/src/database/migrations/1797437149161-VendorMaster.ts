import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * One vendor master per company (GAP-23).
 *
 * Procurement kept its vendors in `procurement_vendors` while finance paid the
 * ones in `vendors`, so a supplier invoice raised in procurement named a vendor
 * that the payment screen could not pick, and the demo POs already pointed at
 * `vendors` ids. `vendors` becomes the only master: it gains procurement's
 * columns, every `procurement_vendors` row is merged into it and the old table
 * is dropped.
 *
 * Merge rule, per company: a procurement vendor is the same vendor as an
 * existing one with the same vendor code (case-insensitive) or, failing that,
 * the same GST number. The existing `vendors` id survives (payments and the
 * ledger carry it); documents that held the procurement id (POs, RFQs,
 * receipts, supplier invoices, contracts, evaluations, ...: every vendor/
 * supplier/party id column) are moved to it. Procurement vendors with no match
 * are copied with their own id, so nothing that references them changes.
 * Empty fields of the surviving row are filled from the procurement row.
 */
export class VendorMaster1797437149161 implements MigrationInterface {
  name = 'VendorMaster1797437149161';

  public async up(q: QueryRunner): Promise<void> {
    await q.query(`ALTER TABLE "vendors" ALTER COLUMN "companyId" TYPE character varying(100)`);
    await q.query(`ALTER TABLE "vendors" ALTER COLUMN "status" DROP DEFAULT`);
    await q.query(
      `ALTER TABLE "vendors" ALTER COLUMN "status" TYPE character varying(30) USING "status"::text`,
    );
    await q.query(`ALTER TABLE "vendors" ALTER COLUMN "status" SET DEFAULT 'Prospective'`);
    await q.query(`DROP TYPE IF EXISTS "public"."vendors_status_enum"`);
    await q.query(`ALTER TABLE "vendors"
      ADD COLUMN IF NOT EXISTS "tradeName" character varying(255),
      ADD COLUMN IF NOT EXISTS "cinNumber" character varying(40),
      ADD COLUMN IF NOT EXISTS "msmeRegistration" character varying(50),
      ADD COLUMN IF NOT EXISTS "paymentTermsDetail" jsonb,
      ADD COLUMN IF NOT EXISTS "bankDetails" jsonb,
      ADD COLUMN IF NOT EXISTS "contactPersons" jsonb,
      ADD COLUMN IF NOT EXISTS "addresses" jsonb,
      ADD COLUMN IF NOT EXISTS "rating" numeric(3,1) NOT NULL DEFAULT '0',
      ADD COLUMN IF NOT EXISTS "categories" jsonb,
      ADD COLUMN IF NOT EXISTS "specificMaterials" jsonb,
      ADD COLUMN IF NOT EXISTS "documents" jsonb,
      ADD COLUMN IF NOT EXISTS "totalPOs" integer NOT NULL DEFAULT '0',
      ADD COLUMN IF NOT EXISTS "totalSpendYTD" numeric(18,2) NOT NULL DEFAULT '0',
      ADD COLUMN IF NOT EXISTS "registeredDate" date,
      ADD COLUMN IF NOT EXISTS "lastOrderDate" date`);
    await q.query(
      `CREATE INDEX IF NOT EXISTS "IDX_vendors_company_status" ON "vendors" ("companyId", "status")`,
    );

    const [{ exists }] = await q.query(
      `SELECT to_regclass('public.procurement_vendors') IS NOT NULL AS exists`,
    );
    if (exists) {
      await this.merge(q);
      await q.query(`DROP TABLE "procurement_vendors"`);
    }
  }

  private async merge(q: QueryRunner): Promise<void> {
    const refs = await this.referenceColumns(q);
    const rows: Array<Record<string, any>> = await q.query(
      `SELECT * FROM "procurement_vendors" ORDER BY "createdAt", "id"`,
    );
    for (const p of rows) {
      const code = clean(p.vendorCode);
      const gst = clean(p.gstNumber);
      const [match] = await q.query(
        `SELECT "id" FROM "vendors"
          WHERE "id"::text = $1
             OR ("companyId" IS NOT DISTINCT FROM $2
                 AND (($3::text IS NOT NULL AND lower("vendorCode") = lower($3))
                   OR ($4::text IS NOT NULL AND upper("gstNumber") = upper($4))))
          ORDER BY ("id"::text = $1) DESC, ($3::text IS NOT NULL AND lower("vendorCode") = lower($3)) DESC
          LIMIT 1`,
        [p.id, p.companyId, code, gst],
      );
      const terms = paymentTerms(p.paymentTerms);
      const contact = first(p.contactPersons);
      const address = first(p.addresses);
      const bank = isObject(p.bankDetails) ? p.bankDetails : {};
      const json = (v: unknown) => (v === null || v === undefined ? null : JSON.stringify(v));

      if (match) {
        await q.query(
          `UPDATE "vendors" SET
             "tradeName" = COALESCE("tradeName", $2),
             "gstNumber" = COALESCE(NULLIF("gstNumber", ''), $3),
             "panNumber" = COALESCE(NULLIF("panNumber", ''), $4),
             "cinNumber" = COALESCE("cinNumber", $5),
             "msmeRegistration" = COALESCE("msmeRegistration", $6),
             "rating" = CASE WHEN "rating" = 0 THEN $7 ELSE "rating" END,
             "contactPersons" = COALESCE("contactPersons", $8::jsonb),
             "addresses" = COALESCE("addresses", $9::jsonb),
             "bankDetails" = COALESCE("bankDetails", $10::jsonb),
             "paymentTermsDetail" = COALESCE("paymentTermsDetail", $11::jsonb),
             "paymentTerms" = COALESCE(NULLIF("paymentTerms", ''), $12),
             "categories" = COALESCE("categories", $13::jsonb),
             "specificMaterials" = COALESCE("specificMaterials", $14::jsonb),
             "certifications" = COALESCE("certifications", $15::json),
             "documents" = COALESCE("documents", $16::jsonb),
             "totalPOs" = GREATEST("totalPOs", $17),
             "totalSpendYTD" = GREATEST("totalSpendYTD", $18),
             "registeredDate" = COALESCE("registeredDate", $19),
             "lastOrderDate" = GREATEST("lastOrderDate", $20),
             "notes" = COALESCE("notes", $21),
             "contactPerson" = COALESCE("contactPerson", $22),
             "email" = COALESCE("email", $23),
             "phone" = COALESCE("phone", $24)
           WHERE "id" = $1`,
          [
            match.id,
            p.tradeName,
            gst,
            clean(p.panNumber),
            p.cinNumber,
            p.msmeRegistration,
            p.rating ?? 0,
            json(p.contactPersons),
            json(p.addresses),
            json(p.bankDetails),
            json(terms.detail),
            terms.text,
            json(p.categories),
            json(p.specificMaterials),
            json(p.certifications),
            json(p.documents),
            p.totalPOs ?? 0,
            p.totalSpendYTD ?? 0,
            p.registeredDate,
            p.lastOrderDate,
            p.notes,
            str(contact.name),
            str(contact.email),
            str(contact.phone ?? contact.mobile),
          ],
        );
        if (match.id !== p.id) {
          for (const r of refs) {
            await q.query(
              `UPDATE "${r.table}" SET "${r.column}" = $1${r.uuid ? '::uuid' : ''} WHERE "${r.column}"::text = $2`,
              [match.id, p.id],
            );
          }
        }
        continue;
      }

      const status = String(p.status || 'active');
      await q.query(
        `INSERT INTO "vendors" (
           "id", "companyId", "vendorCode", "vendorName", "tradeName", "status",
           "gstNumber", "panNumber", "cinNumber", "msmeRegistration", "rating",
           "contactPersons", "addresses", "bankDetails", "paymentTermsDetail", "paymentTerms", "paymentTermsDays",
           "categories", "specificMaterials", "certifications", "documents",
           "totalPOs", "totalSpendYTD", "registeredDate", "lastOrderDate", "notes",
           "contactPerson", "email", "phone", "address", "city", "state", "country", "zipCode",
           "bankName", "bankAccountNumber", "ifscCode", "category", "isApproved", "createdAt", "updatedAt")
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12::jsonb, $13::jsonb, $14::jsonb, $15::jsonb,
           $16, $17, $18::jsonb, $19::jsonb, $20::json, $21::jsonb, $22, $23, $24, $25, $26, $27, $28, $29,
           $30, $31, $32, $33, $34, $35, $36, $37, $38, $39, $40, $41)`,
        [
          p.id,
          p.companyId,
          code ?? `VND-${String(p.id).replace(/-/g, '').slice(0, 8).toUpperCase()}`,
          p.legalName,
          p.tradeName,
          status
            .split(/[_\s]+/)
            .filter(Boolean)
            .map((w) => w[0].toUpperCase() + w.slice(1).toLowerCase())
            .join(' '),
          gst,
          clean(p.panNumber),
          p.cinNumber,
          p.msmeRegistration,
          p.rating ?? 0,
          json(p.contactPersons),
          json(p.addresses),
          json(p.bankDetails),
          json(terms.detail),
          terms.text,
          terms.days ?? 30,
          json(p.categories),
          json(p.specificMaterials),
          json(p.certifications),
          json(p.documents),
          p.totalPOs ?? 0,
          p.totalSpendYTD ?? 0,
          p.registeredDate,
          p.lastOrderDate,
          p.notes,
          str(contact.name),
          str(contact.email),
          str(contact.phone ?? contact.mobile),
          [address.addressLine1 ?? address.line1, address.addressLine2 ?? address.line2]
            .filter(Boolean)
            .join(', ') || null,
          str(address.city),
          str(address.state),
          str(address.country),
          str(address.pinCode ?? address.zipCode),
          str(bank.bankName),
          str(bank.accountNumber),
          str(bank.ifscCode),
          Array.isArray(p.categories) && p.categories.length ? str(p.categories[0]) : null,
          ['active', 'onboarded'].includes(status.toLowerCase()),
          p.createdAt,
          p.updatedAt,
        ],
      );
    }
  }

  /** Columns elsewhere that can hold a vendor id. Vendor ids are uuids, so a
   * match on one of these is never another kind of record. */
  private async referenceColumns(
    q: QueryRunner,
  ): Promise<Array<{ table: string; column: string; uuid: boolean }>> {
    const cols: Array<{ table_name: string; column_name: string; data_type: string }> =
      await q.query(
        `SELECT c.table_name, c.column_name, c.data_type
         FROM information_schema.columns c
         JOIN information_schema.tables t ON t.table_schema = c.table_schema AND t.table_name = c.table_name
        WHERE c.table_schema = 'public' AND t.table_type = 'BASE TABLE'
          AND c.table_name NOT IN ('vendors', 'procurement_vendors')
          AND c.data_type IN ('uuid', 'character varying', 'text')
          AND (lower(c.column_name) LIKE '%vendorid' OR lower(c.column_name) LIKE '%vendor_id'
               OR lower(c.column_name) LIKE '%supplierid' OR lower(c.column_name) LIKE '%supplier_id'
               OR lower(c.column_name) IN ('partyid', 'party_id'))
        ORDER BY 1, 2`,
      );
    return cols.map((c) => ({
      table: c.table_name,
      column: c.column_name,
      uuid: c.data_type === 'uuid',
    }));
  }

  public async down(q: QueryRunner): Promise<void> {
    await q.query(
      `CREATE TABLE IF NOT EXISTS "procurement_vendors" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "companyId" character varying(100) NOT NULL, "vendorCode" character varying(50), "legalName" character varying(255) NOT NULL, "tradeName" character varying(255), "gstNumber" character varying(30), "panNumber" character varying(30), "cinNumber" character varying(40), "msmeRegistration" character varying(50), "rating" numeric(3,1) NOT NULL DEFAULT '0', "status" character varying(30) NOT NULL DEFAULT 'active', "contactPersons" jsonb, "addresses" jsonb, "bankDetails" jsonb, "paymentTerms" jsonb, "categories" jsonb, "specificMaterials" jsonb, "certifications" jsonb, "documents" jsonb, "totalPOs" integer NOT NULL DEFAULT '0', "totalSpendYTD" numeric(18,2) NOT NULL DEFAULT '0', "registeredDate" date, "lastOrderDate" date, "notes" text, "createdAt" TIMESTAMP NOT NULL DEFAULT now(), "updatedAt" TIMESTAMP NOT NULL DEFAULT now(), CONSTRAINT "PK_4ac2d1b5082e8c278eb366b481c" PRIMARY KEY ("id"))`,
    );
    await q.query(
      `CREATE INDEX IF NOT EXISTS "IDX_b4fb2d65cbf295541e39a7694c" ON "procurement_vendors" ("companyId", "status")`,
    );
    // (status is 30 wide, not the original 20: documentation_pending is 21.)
    // Every vendor goes back to both tables with the same id, so documents on
    // either side keep resolving.
    await q.query(`INSERT INTO "procurement_vendors" (
        "id", "companyId", "vendorCode", "legalName", "tradeName", "gstNumber", "panNumber", "cinNumber",
        "msmeRegistration", "rating", "status", "contactPersons", "addresses", "bankDetails", "paymentTerms",
        "categories", "specificMaterials", "certifications", "documents", "totalPOs", "totalSpendYTD",
        "registeredDate", "lastOrderDate", "notes", "createdAt", "updatedAt")
      SELECT "id", COALESCE("companyId", 'default'), "vendorCode", "vendorName", "tradeName", left("gstNumber", 30),
        left("panNumber", 30), "cinNumber", "msmeRegistration", "rating",
        lower(replace("status", ' ', '_')), "contactPersons", "addresses", "bankDetails",
        COALESCE("paymentTermsDetail", jsonb_build_object('terms', "paymentTerms", 'days', "paymentTermsDays")),
        "categories", "specificMaterials", "certifications"::jsonb, "documents", "totalPOs", "totalSpendYTD",
        "registeredDate", "lastOrderDate", "notes", "createdAt", "updatedAt"
      FROM "vendors"
      ON CONFLICT ("id") DO NOTHING`);

    await q.query(`DROP INDEX IF EXISTS "IDX_vendors_company_status"`);
    await q.query(`ALTER TABLE "vendors"
      DROP COLUMN "tradeName", DROP COLUMN "cinNumber", DROP COLUMN "msmeRegistration",
      DROP COLUMN "paymentTermsDetail", DROP COLUMN "bankDetails", DROP COLUMN "contactPersons",
      DROP COLUMN "addresses", DROP COLUMN "rating", DROP COLUMN "categories", DROP COLUMN "specificMaterials",
      DROP COLUMN "documents", DROP COLUMN "totalPOs", DROP COLUMN "totalSpendYTD",
      DROP COLUMN "registeredDate", DROP COLUMN "lastOrderDate"`);
    await q.query(
      `CREATE TYPE "public"."vendors_status_enum" AS ENUM('Active', 'Inactive', 'Suspended', 'Blacklisted', 'Prospective')`,
    );
    await q.query(`ALTER TABLE "vendors" ALTER COLUMN "status" DROP DEFAULT`);
    await q.query(`ALTER TABLE "vendors" ALTER COLUMN "status" TYPE "public"."vendors_status_enum" USING (
        CASE "status"
          WHEN 'Onboarded' THEN 'Active'
          WHEN 'On Hold' THEN 'Suspended'
          WHEN 'Documentation Pending' THEN 'Prospective'
          ELSE "status"
        END)::"public"."vendors_status_enum"`);
    await q.query(`ALTER TABLE "vendors" ALTER COLUMN "status" SET DEFAULT 'Prospective'`);
  }
}

function clean(v: unknown): string | null {
  const s = typeof v === 'string' ? v.trim() : '';
  return s ? s : null;
}

function str(v: unknown): string | null {
  return v === null || v === undefined || v === '' ? null : String(v);
}

function isObject(v: unknown): v is Record<string, any> {
  return !!v && typeof v === 'object' && !Array.isArray(v);
}

function first(v: unknown): Record<string, any> {
  return Array.isArray(v) && isObject(v[0]) ? v[0] : {};
}

/** Procurement kept payment terms as `"Net 30"` or `{ terms, days }` / `{ netDays, ... }`. */
function paymentTerms(v: unknown): {
  text: string | null;
  days: number | null;
  detail: Record<string, any> | null;
} {
  if (typeof v === 'string') {
    const days = /(\d+)/.exec(v);
    return { text: v.slice(0, 100) || null, days: days ? Number(days[1]) : null, detail: null };
  }
  if (!isObject(v)) return { text: null, days: null, detail: null };
  const n = Number(v.days ?? v.netDays);
  const days = Number.isFinite(n) && n > 0 ? Math.round(n) : null;
  const text = typeof v.terms === 'string' && v.terms ? v.terms : days ? `Net ${days}` : null;
  return { text: text ? text.slice(0, 100) : null, days, detail: v };
}
