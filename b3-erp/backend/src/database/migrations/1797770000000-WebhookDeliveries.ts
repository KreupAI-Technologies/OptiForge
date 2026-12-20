import { MigrationInterface, QueryRunner } from 'typeorm';

/** Webhook endpoints are now actually called: one row per event per endpoint. */
export class WebhookDeliveries1797770000000 implements MigrationInterface {
  name = 'WebhookDeliveries1797770000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "it_webhook_deliveries" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "companyId" character varying NOT NULL,
        "endpointId" uuid NOT NULL,
        "eventType" character varying(120) NOT NULL,
        "payload" jsonb NOT NULL,
        "status" character varying(20) NOT NULL DEFAULT 'pending',
        "attempts" integer NOT NULL DEFAULT 0,
        "nextAttemptAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        "responseStatus" integer,
        "lastError" text,
        "deliveredAt" TIMESTAMP WITH TIME ZONE,
        "createdAt" TIMESTAMP NOT NULL DEFAULT now(),
        "updatedAt" TIMESTAMP NOT NULL DEFAULT now(),
        CONSTRAINT "PK_it_webhook_deliveries" PRIMARY KEY ("id"),
        CONSTRAINT "FK_it_webhook_deliveries_endpoint" FOREIGN KEY ("endpointId")
          REFERENCES "it_webhook_endpoints"("id") ON DELETE CASCADE
      )`);
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_it_webhook_deliveries_due" ON "it_webhook_deliveries" ("status", "nextAttemptAt")`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_it_webhook_deliveries_endpoint" ON "it_webhook_deliveries" ("endpointId", "createdAt")`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS "it_webhook_deliveries"`);
  }
}
