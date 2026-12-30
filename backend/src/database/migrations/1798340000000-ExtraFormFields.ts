import { MigrationInterface, QueryRunner } from 'typeorm';

/** `details` keeps the form fields that have no column of their own (see ExtraFields). */
const TABLES = [
  'cpq_contract_templates',
  'dispatch_records',
  'finance_report_templates',
  'hr_documents',
  'hr_performance_reviews',
  'hr_training_programs',
  'pm_installation_activities',
  'production_downtime_records',
  'production_quality_plans',
  'production_root_cause_analyses',
  'production_schedule_lines',
];

export class ExtraFormFields1798340000000 implements MigrationInterface {
  name = 'ExtraFormFields1798340000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    for (const table of TABLES) {
      await queryRunner.query(`ALTER TABLE "${table}" ADD "details" jsonb`);
    }
    await queryRunner.query(`ALTER TABLE "core_countries" ADD "currency" text`);
    await queryRunner.query(`ALTER TABLE "core_states" ADD "code" text`);
    await queryRunner.query(`ALTER TABLE "fin_bank_accounts" ADD "accountPurpose" text`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "fin_bank_accounts" DROP COLUMN "accountPurpose"`);
    await queryRunner.query(`ALTER TABLE "core_states" DROP COLUMN "code"`);
    await queryRunner.query(`ALTER TABLE "core_countries" DROP COLUMN "currency"`);
    for (const table of [...TABLES].reverse()) {
      await queryRunner.query(`ALTER TABLE "${table}" DROP COLUMN "details"`);
    }
  }
}
