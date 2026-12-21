import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Leave encashment as a real workflow: requests carry their leave type,
 * balance year, approval progress and who raised them; approval rules per
 * amount band replace the screen's built-in sample workflows.
 */
export class LeaveEncashmentWorkflow1797630000000 implements MigrationInterface {
  name = 'LeaveEncashmentWorkflow1797630000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "hr_leave_encashment_rules" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "companyId" character varying(36) NOT NULL,
        "name" character varying(160) NOT NULL,
        "description" text,
        "minAmount" numeric(14,2) NOT NULL DEFAULT 0,
        "maxAmount" numeric(14,2),
        "levels" jsonb NOT NULL DEFAULT '[]',
        "isActive" boolean NOT NULL DEFAULT true,
        "createdAt" TIMESTAMP NOT NULL DEFAULT now(),
        "updatedAt" TIMESTAMP NOT NULL DEFAULT now(),
        CONSTRAINT "PK_hr_leave_encashment_rules" PRIMARY KEY ("id")
      )`);
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_hr_leave_encashment_rules_companyId" ON "hr_leave_encashment_rules" ("companyId")`,
    );
    const t = '"hr_leave_encashments"';
    await queryRunner.query(
      `ALTER TABLE ${t} ADD COLUMN IF NOT EXISTS "leaveTypeId" character varying(36)`,
    );
    await queryRunner.query(`ALTER TABLE ${t} ADD COLUMN IF NOT EXISTS "balanceYear" integer`);
    await queryRunner.query(`ALTER TABLE ${t} ADD COLUMN IF NOT EXISTS "rejectionReason" text`);
    await queryRunner.query(
      `ALTER TABLE ${t} ADD COLUMN IF NOT EXISTS "createdBy" character varying`,
    );
    await queryRunner.query(
      `ALTER TABLE ${t} ADD COLUMN IF NOT EXISTS "approvalLevel" integer NOT NULL DEFAULT 0`,
    );
    await queryRunner.query(`ALTER TABLE ${t} ADD COLUMN IF NOT EXISTS "approvalTrail" jsonb`);
    // The old screens wrote 'submitted' for requests awaiting approval.
    await queryRunner.query(
      `UPDATE ${t} SET "status" = 'pending' WHERE "status" IN ('submitted', 'pending_approval')`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    const t = '"hr_leave_encashments"';
    for (const c of [
      'approvalTrail',
      'approvalLevel',
      'createdBy',
      'rejectionReason',
      'balanceYear',
      'leaveTypeId',
    ]) {
      await queryRunner.query(`ALTER TABLE ${t} DROP COLUMN IF EXISTS "${c}"`);
    }
    await queryRunner.query(`DROP TABLE IF EXISTS "hr_leave_encashment_rules"`);
  }
}
