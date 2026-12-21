import { MigrationInterface, QueryRunner } from 'typeorm';

/** One row per scheduled-job firing, so each firing runs on one replica only. */
export class ScheduledJobRuns1797700000000 implements MigrationInterface {
  name = 'ScheduledJobRuns1797700000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "scheduled_job_runs" (
        "jobName" varchar(100) NOT NULL,
        "slot" TIMESTAMP WITH TIME ZONE NOT NULL,
        "startedAt" TIMESTAMP WITH TIME ZONE NOT NULL,
        "finishedAt" TIMESTAMP WITH TIME ZONE,
        "status" varchar(20) NOT NULL,
        "error" text,
        "host" varchar(255),
        CONSTRAINT "PK_scheduled_job_runs" PRIMARY KEY ("jobName", "slot")
      )`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS "scheduled_job_runs"`);
  }
}
