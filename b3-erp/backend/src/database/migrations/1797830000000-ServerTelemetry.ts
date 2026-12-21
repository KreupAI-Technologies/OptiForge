import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Backend instances report real telemetry; the seeded sample servers
 * (WEB-01, DB-MASTER...) that nothing measured are gone.
 */
export class ServerTelemetry1797830000000 implements MigrationInterface {
  name = 'ServerTelemetry1797830000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS "it_monitored_servers"`);
    await queryRunner.query(`
      CREATE TABLE "it_server_instances" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "instanceId" character varying(200) NOT NULL,
        "hostname" character varying(200) NOT NULL,
        "pid" integer NOT NULL,
        "appVersion" character varying(50),
        "nodeVersion" character varying(30) NOT NULL,
        "cpuCount" integer NOT NULL,
        "startedAt" TIMESTAMP WITH TIME ZONE NOT NULL,
        "lastSeenAt" TIMESTAMP WITH TIME ZONE NOT NULL,
        "latest" jsonb,
        CONSTRAINT "PK_it_server_instances" PRIMARY KEY ("id")
      )`);
    await queryRunner.query(
      `CREATE UNIQUE INDEX "UQ_it_server_instances_instance" ON "it_server_instances" ("instanceId")`,
    );
    await queryRunner.query(`
      CREATE TABLE "it_server_samples" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "instanceId" character varying(200) NOT NULL,
        "at" TIMESTAMP WITH TIME ZONE NOT NULL,
        "intervalSeconds" integer NOT NULL,
        "cpuPct" double precision,
        "memPct" double precision,
        "diskPct" double precision,
        "load1" double precision,
        "rssMb" double precision,
        "heapUsedMb" double precision,
        "eventLoopLagMs" double precision,
        "dbLatencyMs" double precision,
        "requests" integer NOT NULL DEFAULT 0,
        "errors5xx" integer NOT NULL DEFAULT 0,
        "avgMs" double precision,
        "p95Ms" double precision,
        CONSTRAINT "PK_it_server_samples" PRIMARY KEY ("id")
      )`);
    await queryRunner.query(
      `CREATE INDEX "IDX_it_server_samples_at" ON "it_server_samples" ("at")`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS "it_server_samples"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "it_server_instances"`);
    await queryRunner.query(`
      CREATE TABLE "it_monitored_servers" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(), "companyId" character varying,
        "name" character varying(200) NOT NULL, "host" character varying(200),
        "role" character varying(100) NOT NULL DEFAULT 'Application Server',
        "status" character varying(50) NOT NULL DEFAULT 'Healthy',
        "cpuPct" double precision NOT NULL DEFAULT 0, "memPct" double precision NOT NULL DEFAULT 0,
        "diskPct" double precision NOT NULL DEFAULT 0, "networkPct" double precision NOT NULL DEFAULT 0,
        "uptime" character varying(100), "location" character varying(100),
        "lastRestartAt" TIMESTAMP, "lastCheckAt" TIMESTAMP,
        "createdAt" TIMESTAMP NOT NULL DEFAULT now(), "updatedAt" TIMESTAMP NOT NULL DEFAULT now(),
        CONSTRAINT "PK_it_monitored_servers" PRIMARY KEY ("id"))`);
  }
}
