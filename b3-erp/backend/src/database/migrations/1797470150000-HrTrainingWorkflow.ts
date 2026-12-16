import { MigrationInterface, QueryRunner } from 'typeorm';

/** GAP-23: training enrolments hold a seat on a program/batch and carry the outcome. */
export class HrTrainingWorkflow1797470150000 implements MigrationInterface {
  name = 'HrTrainingWorkflow1797470150000';

  public async up(q: QueryRunner): Promise<void> {
    await q.query(`ALTER TABLE "hr_training_enrollments"
      ADD COLUMN IF NOT EXISTS "programId" text,
      ADD COLUMN IF NOT EXISTS "scheduleId" text,
      ADD COLUMN IF NOT EXISTS "employeeCode" text,
      ADD COLUMN IF NOT EXISTS "department" text,
      ADD COLUMN IF NOT EXISTS "justification" text,
      ADD COLUMN IF NOT EXISTS "score" numeric(5,2),
      ADD COLUMN IF NOT EXISTS "passed" boolean,
      ADD COLUMN IF NOT EXISTS "certificateId" character varying,
      ADD COLUMN IF NOT EXISTS "decidedBy" character varying,
      ADD COLUMN IF NOT EXISTS "decidedAt" TIMESTAMP,
      ADD COLUMN IF NOT EXISTS "decisionNote" text,
      ADD COLUMN IF NOT EXISTS "completedAt" TIMESTAMP`);
    await q.query(
      `CREATE INDEX IF NOT EXISTS "IDX_hr_training_enrollments_program" ON "hr_training_enrollments" ("companyId", "programId")`,
    );
  }

  public async down(q: QueryRunner): Promise<void> {
    await q.query(`DROP INDEX IF EXISTS "IDX_hr_training_enrollments_program"`);
    await q.query(`ALTER TABLE "hr_training_enrollments"
      DROP COLUMN IF EXISTS "programId", DROP COLUMN IF EXISTS "scheduleId", DROP COLUMN IF EXISTS "employeeCode",
      DROP COLUMN IF EXISTS "department", DROP COLUMN IF EXISTS "justification", DROP COLUMN IF EXISTS "score",
      DROP COLUMN IF EXISTS "passed", DROP COLUMN IF EXISTS "certificateId", DROP COLUMN IF EXISTS "decidedBy",
      DROP COLUMN IF EXISTS "decidedAt", DROP COLUMN IF EXISTS "decisionNote", DROP COLUMN IF EXISTS "completedAt"`);
  }
}
