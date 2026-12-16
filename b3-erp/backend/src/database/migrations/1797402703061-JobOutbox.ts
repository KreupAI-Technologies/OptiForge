import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * GAP-13: job_outbox, where background jobs wait while Redis is down or not
 * configured; JobsService hands them to Bull once Redis answers.
 */
export class JobOutbox1797402703061 implements MigrationInterface {
  name = 'JobOutbox1797402703061';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TABLE IF NOT EXISTS "job_outbox" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "companyId" character varying(36), "queueName" character varying(100) NOT NULL, "jobName" character varying(100) NOT NULL, "data" jsonb NOT NULL, "options" jsonb, "attempts" integer NOT NULL DEFAULT '0', "lastError" text, "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_c3ba45dab51e3016acef18d0433" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_job_outbox_company" ON "job_outbox" ("companyId") `,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_job_outbox_created" ON "job_outbox" ("createdAt") `,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS "job_outbox"`);
  }
}
