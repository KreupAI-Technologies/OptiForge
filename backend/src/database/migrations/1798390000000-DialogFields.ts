import { MigrationInterface, QueryRunner } from 'typeorm';

const TABLES = [
  'pm_material_consumption',
  'pm_commissioning_activities',
  'pm_quality_inspections',
  'pm_site_issues',
  'pm_schedule_tasks',
  'pm_mrp_materials',
  'procurement_budgets',
  'core_brands',
  'core_item_categories',
  'core_warehouses',
  'hr_employee_movements',
  'hr_teams',
];

/** The project, budget, HR and master dialogs ask for more than these tables had columns for; `details` keeps the rest (see ExtraFields). */
export class DialogFields1798390000000 implements MigrationInterface {
  name = 'DialogFields1798390000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    for (const table of TABLES) {
      await queryRunner.query(`ALTER TABLE "${table}" ADD "details" jsonb`);
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    for (const table of TABLES) {
      await queryRunner.query(`ALTER TABLE "${table}" DROP COLUMN "details"`);
    }
  }
}
