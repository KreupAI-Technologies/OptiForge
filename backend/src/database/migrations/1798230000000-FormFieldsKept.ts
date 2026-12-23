import { MigrationInterface, QueryRunner } from 'typeorm';

/** [table, column, type]: fields people filled in on a form and the save dropped. */
const COLUMNS = [
  ['hr_corporate_cards', 'cardLevel', 'character varying'],
  ['hr_corporate_cards', 'purpose', 'character varying'],
  ['hr_corporate_cards', 'justification', 'text'],
  ['hr_corporate_cards', 'managerName', 'character varying'],
  ['hr_certificate_requests', 'copies', 'integer'],
  ['hr_overtime_requests', 'decisionNote', 'text'],
  ['pm_deliverables', 'qualityChecks', 'jsonb'],
  ['pm_customer_acceptances', 'details', 'jsonb'],
  ['grns', 'received_date', 'date'],
  ['grns', 'lines', 'jsonb'],
];

export class FormFieldsKept1798230000000 implements MigrationInterface {
  name = 'FormFieldsKept1798230000000';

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
