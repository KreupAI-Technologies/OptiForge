import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * GAP-14 part 2: ledger_posting_outbox, where the Prisma inventory module
 * queues the journal for each stock movement in the movement's own
 * transaction; the finance module posts it (transactional outbox).
 */
export class LedgerOutbox1797400544673 implements MigrationInterface {
  name = 'LedgerOutbox1797400544673';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TABLE IF NOT EXISTS "ledger_posting_outbox" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "companyId" character varying(36), "sourceType" character varying(50) NOT NULL, "sourceId" character varying(36) NOT NULL, "reference" character varying(100) NOT NULL, "document" jsonb NOT NULL, "status" character varying(20) NOT NULL DEFAULT 'PENDING', "attempts" integer NOT NULL DEFAULT '0', "lastError" text, "nextAttemptAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "journalEntryId" character varying(36), "postedAt" TIMESTAMP WITH TIME ZONE, "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "UQ_ledger_posting_outbox_source" UNIQUE ("sourceType", "sourceId"), CONSTRAINT "PK_e8ca218a8de1f8a751c6f36c532" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_ledger_posting_outbox_company" ON "ledger_posting_outbox" ("companyId") `,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_ledger_posting_outbox_due" ON "ledger_posting_outbox" ("status", "nextAttemptAt") `,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS "ledger_posting_outbox"`);
  }
}
