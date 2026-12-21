import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * GAP-14: per-company posting accounts, and journal entries that remember the
 * document they were posted from (one posting per document).
 */
export class LedgerPosting1797398985642 implements MigrationInterface {
  name = 'LedgerPosting1797398985642';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TABLE IF NOT EXISTS "finance_posting_accounts" ("companyId" character varying(36), "id" uuid NOT NULL DEFAULT uuid_generate_v4(), "postingKey" character varying(50) NOT NULL, "accountId" uuid NOT NULL, "createdAt" TIMESTAMP NOT NULL DEFAULT now(), "updatedAt" TIMESTAMP NOT NULL DEFAULT now(), CONSTRAINT "UQ_finance_posting_accounts_company_key" UNIQUE ("companyId", "postingKey"), CONSTRAINT "PK_ed55a88816605184aad37b6d641" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_1b401761e093d99cccb94648ad" ON "finance_posting_accounts" ("companyId") `,
    );
    await queryRunner.query(
      `ALTER TABLE "journal_entries" ADD COLUMN IF NOT EXISTS "sourceType" character varying(50)`,
    );
    await queryRunner.query(
      `ALTER TABLE "journal_entries" ADD COLUMN IF NOT EXISTS "sourceId" character varying(36)`,
    );
    await queryRunner.query(
      `ALTER TABLE "journal_entries" ADD CONSTRAINT "UQ_journal_entries_company_source" UNIQUE ("companyId", "sourceType", "sourceId")`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "journal_entries" DROP CONSTRAINT IF EXISTS "UQ_journal_entries_company_source"`,
    );
    await queryRunner.query(`ALTER TABLE "journal_entries" DROP COLUMN IF EXISTS "sourceId"`);
    await queryRunner.query(`ALTER TABLE "journal_entries" DROP COLUMN IF EXISTS "sourceType"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "finance_posting_accounts"`);
  }
}
