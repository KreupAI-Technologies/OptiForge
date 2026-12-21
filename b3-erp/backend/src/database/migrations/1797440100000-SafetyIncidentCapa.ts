import { MigrationInterface, QueryRunner } from 'typeorm';

/** GAP-23 safety: incident investigation and corrective actions (CAPA). */
export class SafetyIncidentCapa1797440100000 implements MigrationInterface {
  name = 'SafetyIncidentCapa1797440100000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "hr_safety_incidents" ADD COLUMN IF NOT EXISTS "immediateAction" text`,
    );
    await queryRunner.query(
      `ALTER TABLE "hr_safety_incidents" ADD COLUMN IF NOT EXISTS "correctiveActions" jsonb`,
    );
    await queryRunner.query(
      `ALTER TABLE "hr_safety_incidents" ADD COLUMN IF NOT EXISTS "investigationStartedAt" TIMESTAMP`,
    );
    await queryRunner.query(
      `ALTER TABLE "hr_safety_incidents" ADD COLUMN IF NOT EXISTS "closedAt" TIMESTAMP`,
    );
    await queryRunner.query(
      `ALTER TABLE "hr_safety_incidents" ADD COLUMN IF NOT EXISTS "closedBy" character varying`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    for (const c of [
      'closedBy',
      'closedAt',
      'investigationStartedAt',
      'correctiveActions',
      'immediateAction',
    ]) {
      await queryRunner.query(`ALTER TABLE "hr_safety_incidents" DROP COLUMN IF EXISTS "${c}"`);
    }
  }
}
