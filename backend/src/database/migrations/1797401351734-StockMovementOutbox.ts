import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * GAP-14 part 3: stock_movement_outbox, where procurement queues the stock a
 * goods receipt brings in, in the receipt's own transaction; the inventory
 * module posts it as a stock entry (transactional outbox).
 */
export class StockMovementOutbox1797401351734 implements MigrationInterface {
  name = 'StockMovementOutbox1797401351734';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TABLE IF NOT EXISTS "stock_movement_outbox" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "companyId" character varying(36), "sourceType" character varying(50) NOT NULL, "sourceId" character varying(36) NOT NULL, "reference" character varying(100) NOT NULL, "document" jsonb NOT NULL, "status" character varying(20) NOT NULL DEFAULT 'PENDING', "attempts" integer NOT NULL DEFAULT '0', "lastError" text, "nextAttemptAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "stockEntryId" character varying(36), "postedAt" TIMESTAMP WITH TIME ZONE, "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "UQ_stock_movement_outbox_source" UNIQUE ("sourceType", "sourceId"), CONSTRAINT "PK_b3584498932344c7ed040be4e59" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_stock_movement_outbox_company" ON "stock_movement_outbox" ("companyId") `,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_stock_movement_outbox_due" ON "stock_movement_outbox" ("status", "nextAttemptAt") `,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS "stock_movement_outbox"`);
  }
}
