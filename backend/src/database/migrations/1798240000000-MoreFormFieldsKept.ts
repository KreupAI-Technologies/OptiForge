import { MigrationInterface, QueryRunner } from 'typeorm';

/** [table, column, type]: more fields people filled in on a form and the save dropped. */
const COLUMNS = [
  ['crm_contacts', 'roles', 'jsonb'],
  ['crm_contacts', 'details', 'jsonb'],
  ['crm_contracts', 'details', 'jsonb'],
  ['crm_support_tickets', 'relatedContract', 'text'],
  ['crm_pipeline_stages', 'rottenDays', 'integer'],
  ['crm_lead_sources', 'category', 'text'],
  ['crm_lead_sources', 'color', 'text'],
  ['crm_lead_sources', 'parentId', 'text'],
  ['crm_quotes', 'probability', 'integer'],
  ['crm_slas', 'priority', 'text'],
  ['core_cities', 'pincode', 'text'],
  ['fin_price_lists', 'priceListType', 'text'],
  ['hr_holidays', 'description', 'text'],
  ['hr_designations', 'department', 'character varying(100)'],
  ['hr_designations', 'grade', 'character varying(20)'],
  ['hr_designations', 'labourCategory', 'character varying(50)'],
  ['hr_designations', 'labourGrade', 'character varying(20)'],
  ['hr_teams', 'budgetAllocation', 'numeric(15,2)'],
  ['anticipated_payments', 'contactPerson', 'character varying(255)'],
  ['anticipated_receipts', 'contactPerson', 'character varying(255)'],
  ['anticipated_receipts', 'contactEmail', 'character varying(255)'],
  ['cost_centers', 'type', 'character varying(50)'],
  ['cost_centers', 'budgetAllocated', 'numeric(15,2)'],
  ['cost_centers', 'actualCost', 'numeric(15,2)'],
  ['cost_centers', 'employeeCount', 'integer'],
  ['cost_centers', 'openingDate', 'date'],
  ['pm_site_surveys', 'remarks', 'text'],
  ['estimation_boq_templates', 'templateCode', 'character varying(50)'],
  ['estimation_resource_rates', 'leadTime', 'integer'],
  ['estimation_resource_rates', 'minimumOrderQty', 'numeric(15,4)'],
];

export class MoreFormFieldsKept1798240000000 implements MigrationInterface {
  name = 'MoreFormFieldsKept1798240000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    for (const [table, column, type] of COLUMNS) {
      await queryRunner.query(
        `ALTER TABLE "${table}" ADD COLUMN IF NOT EXISTS "${column}" ${type}`,
      );
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    for (const [table, column] of COLUMNS) {
      await queryRunner.query(`ALTER TABLE "${table}" DROP COLUMN IF EXISTS "${column}"`);
    }
  }
}
