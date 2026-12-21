import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Project settings kept 20 switches (approvals, notifications, currency,
 * retention...) that nothing read; only the project-number prefix is used.
 * Rows not keyed by a company (the old shared 'default' row) are removed.
 */
const UNUSED: Array<[string, string]> = [
  ['default_currency', "character varying NOT NULL DEFAULT 'INR'"],
  ['fiscal_year_start', "character varying NOT NULL DEFAULT '04-01'"],
  ['auto_numbering', 'boolean NOT NULL DEFAULT true'],
  ['document_retention', "character varying NOT NULL DEFAULT '7'"],
  ['project_approval_required', 'boolean NOT NULL DEFAULT true'],
  ['milestone_approval_required', 'boolean NOT NULL DEFAULT true'],
  ['document_approval_required', 'boolean NOT NULL DEFAULT true'],
  ['budget_approval_threshold', "character varying NOT NULL DEFAULT '5000000'"],
  ['change_order_approval_levels', "character varying NOT NULL DEFAULT '2'"],
  ['project_start_notification', 'boolean NOT NULL DEFAULT true'],
  ['milestone_complete_notification', 'boolean NOT NULL DEFAULT true'],
  ['budget_exceeded_notification', 'boolean NOT NULL DEFAULT true'],
  ['schedule_delay_notification', 'boolean NOT NULL DEFAULT true'],
  ['email_notifications', 'boolean NOT NULL DEFAULT true'],
  ['sms_notifications', 'boolean NOT NULL DEFAULT false'],
  ['project_manager_approval', 'boolean NOT NULL DEFAULT true'],
  ['department_head_approval', 'boolean NOT NULL DEFAULT true'],
  ['finance_approval', 'boolean NOT NULL DEFAULT true'],
  ['ceo_approval_threshold', "character varying NOT NULL DEFAULT '10000000'"],
];

export class SlimProjectSettings1798020000000 implements MigrationInterface {
  name = 'SlimProjectSettings1798020000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `DELETE FROM "pm_project_settings" WHERE "company_id" NOT IN (SELECT "id"::text FROM "core_companies")`,
    );
    for (const [column] of UNUSED) {
      await queryRunner.query(`ALTER TABLE "pm_project_settings" DROP COLUMN "${column}"`);
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    for (const [column, type] of UNUSED) {
      await queryRunner.query(`ALTER TABLE "pm_project_settings" ADD "${column}" ${type}`);
    }
  }
}
