import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Schema that reached main through prisma/manual SQL after the baseline was
 * cut (it_users.companyId from GAP-01, app_documents and their counters from
 * GAP-06), so a database built only from migrations was missing it.
 * Written with IF NOT EXISTS so databases that already ran the manual SQL
 * (Neon demo) take it without error.
 */
export class CatchUpTenancyAndDocuments1797356900000 implements MigrationInterface {
  name = 'CatchUpTenancyAndDocuments1797356900000';

  public async up(q: QueryRunner): Promise<void> {
    await q.query(`ALTER TABLE "it_users" ADD COLUMN IF NOT EXISTS "companyId" character varying`);
    await q.query(`DROP INDEX IF EXISTS "idx_it_users_companyId"`);
    await q.query(
      `CREATE INDEX IF NOT EXISTS "IDX_759c93dfe00670c7807a901bb1" ON "it_users" ("companyId")`,
    );
    await q.query(
      `CREATE TABLE IF NOT EXISTS "app_documents" ("pk" uuid NOT NULL DEFAULT uuid_generate_v4(), "collection" character varying(100) NOT NULL, "docId" character varying(100) NOT NULL, "companyId" character varying, "data" jsonb NOT NULL, "version" integer NOT NULL DEFAULT '1', "createdAt" TIMESTAMP NOT NULL DEFAULT now(), "updatedAt" TIMESTAMP NOT NULL DEFAULT now(), CONSTRAINT "PK_02fd10f66c3041bf2f0fbc2d9c5" PRIMARY KEY ("pk"))`,
    );
    await q.query(
      `CREATE INDEX IF NOT EXISTS "IDX_app_documents_companyId" ON "app_documents" ("companyId")`,
    );
    await q.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS "UQ_app_documents_collection_doc" ON "app_documents" ("collection", "docId")`,
    );
    await q.query(
      `CREATE TABLE IF NOT EXISTS "app_document_counters" ("name" character varying(100) NOT NULL, "value" bigint NOT NULL DEFAULT '0', CONSTRAINT "PK_27cc8fcf309fe00fe7d8e89093b" PRIMARY KEY ("name"))`,
    );
  }

  public async down(q: QueryRunner): Promise<void> {
    await q.query(`DROP TABLE IF EXISTS "app_document_counters"`);
    await q.query(`DROP TABLE IF EXISTS "app_documents"`);
    await q.query(`DROP INDEX IF EXISTS "IDX_759c93dfe00670c7807a901bb1"`);
    await q.query(`ALTER TABLE "it_users" DROP COLUMN IF EXISTS "companyId"`);
  }
}
