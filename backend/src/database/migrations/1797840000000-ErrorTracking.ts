import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Server errors are captured and grouped (it_error_groups / occurrences);
 * the hand-filled it_system_monitor table nothing wrote is dropped.
 */
export class ErrorTracking1797840000000 implements MigrationInterface {
  name = 'ErrorTracking1797840000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS "it_system_monitor"`);
    await queryRunner.query(`
      CREATE TABLE "it_error_groups" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "fingerprint" character varying(64) NOT NULL,
        "source" character varying(10) NOT NULL,
        "errorName" character varying(200) NOT NULL,
        "message" text NOT NULL,
        "route" character varying(300),
        "topFrame" character varying(300),
        "sampleStack" text,
        "occurrences" integer NOT NULL DEFAULT 0,
        "firstSeenAt" TIMESTAMP WITH TIME ZONE NOT NULL,
        "lastSeenAt" TIMESTAMP WITH TIME ZONE NOT NULL,
        "lastCorrelationId" character varying(100),
        "status" character varying(20) NOT NULL DEFAULT 'open',
        "resolvedAt" TIMESTAMP WITH TIME ZONE,
        "resolvedBy" character varying,
        "regressedAt" TIMESTAMP WITH TIME ZONE,
        "note" text,
        CONSTRAINT "PK_it_error_groups" PRIMARY KEY ("id")
      )`);
    await queryRunner.query(
      `CREATE UNIQUE INDEX "UQ_it_error_groups_fingerprint" ON "it_error_groups" ("fingerprint")`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_it_error_groups_last_seen" ON "it_error_groups" ("lastSeenAt")`,
    );
    await queryRunner.query(`
      CREATE TABLE "it_error_occurrences" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "groupId" uuid NOT NULL,
        "at" TIMESTAMP WITH TIME ZONE NOT NULL,
        "method" character varying(10),
        "path" character varying(500),
        "status" integer,
        "correlationId" character varying(100),
        "companyId" character varying,
        "userId" character varying,
        "instanceId" character varying(200),
        CONSTRAINT "PK_it_error_occurrences" PRIMARY KEY ("id")
      )`);
    await queryRunner.query(
      `CREATE INDEX "IDX_it_error_occurrences_group_at" ON "it_error_occurrences" ("groupId", "at")`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS "it_error_occurrences"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "it_error_groups"`);
    await queryRunner.query(`
      CREATE TABLE "it_system_monitor" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(), "companyId" character varying,
        "kind" character varying(30) NOT NULL DEFAULT 'health', "name" character varying(200) NOT NULL,
        "category" character varying(100), "status" character varying(30) NOT NULL DEFAULT 'healthy',
        "severity" character varying(30), "message" text, "source" character varying(200),
        "value" double precision, "unit" character varying(30), "threshold" double precision,
        "occurrences" integer NOT NULL DEFAULT 1, "lastOccurred" character varying(50), "metadata" jsonb,
        "createdAt" TIMESTAMP NOT NULL DEFAULT now(), "updatedAt" TIMESTAMP NOT NULL DEFAULT now(),
        CONSTRAINT "PK_it_system_monitor" PRIMARY KEY ("id"))`);
  }
}
