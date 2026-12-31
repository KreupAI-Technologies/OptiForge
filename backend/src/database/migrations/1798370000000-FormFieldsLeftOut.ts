import { MigrationInterface, QueryRunner } from 'typeorm';

/** Fields the screens ask for that the save used to leave out. */
export class FormFieldsLeftOut1798370000000 implements MigrationInterface {
  name = 'FormFieldsLeftOut1798370000000';

  private readonly columns: [table: string, column: string, type: string][] = [
    ['mfg_machines', 'details', 'jsonb'],
    ['mfg_quality_parameters', 'details', 'jsonb'],
    ['mfg_batches', 'details', 'jsonb'],
    ['mfg_skills', 'details', 'jsonb'],
    ['mfg_routings', 'details', 'jsonb'],
    ['itil_incidents', 'affectedUsers', 'integer'],
    ['itil_incidents', 'downtimeMinutes', 'integer'],
    ['itil_incidents', 'details', 'jsonb'],
    ['itil_problems', 'details', 'jsonb'],
    ['payments', 'details', 'jsonb'],
    ['estimation_cost_estimates', 'details', 'jsonb'],
    ['hr_asset_requests', 'requiredBy', 'date'],
    ['production_aggregate_plans', 'rates', 'jsonb'],
    ['estimation_boqs', 'revisionNumber', 'integer NOT NULL DEFAULT 1'],
  ];

  public async up(queryRunner: QueryRunner): Promise<void> {
    for (const [table, column, type] of this.columns) {
      await queryRunner.query(`ALTER TABLE "${table}" ADD "${column}" ${type}`);
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    for (const [table, column] of [...this.columns].reverse()) {
      await queryRunner.query(`ALTER TABLE "${table}" DROP COLUMN "${column}"`);
    }
  }
}
