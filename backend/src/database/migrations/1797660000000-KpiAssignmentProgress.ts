import { MigrationInterface, QueryRunner } from 'typeorm';

/** KPI assignments record who last measured them (actualValue/achievementPercent already exist). */
export class KpiAssignmentProgress1797660000000 implements MigrationInterface {
  name = 'KpiAssignmentProgress1797660000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "hr_kpi_assignments" ADD COLUMN IF NOT EXISTS "progressUpdatedAt" TIMESTAMP`,
    );
    await queryRunner.query(
      `ALTER TABLE "hr_kpi_assignments" ADD COLUMN IF NOT EXISTS "progressUpdatedBy" character varying`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    for (const c of ['progressUpdatedBy', 'progressUpdatedAt']) {
      await queryRunner.query(`ALTER TABLE "hr_kpi_assignments" DROP COLUMN IF EXISTS "${c}"`);
    }
  }
}
