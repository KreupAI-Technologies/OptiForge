import { MigrationInterface, QueryRunner } from 'typeorm';

const TABLES = ['core_plants', 'core_branches', 'core_cost_centers', 'mfg_work_centers'];

/**
 * The plant, branch, cost centre and work centre forms have far more fields
 * (address, capacity, budget, compliance...) than their tables had columns,
 * and dropped the rest on save. Nothing computes with them, so they are kept
 * together as the form's own structure.
 */
export class MasterFormDetails1798220000000 implements MigrationInterface {
  name = 'MasterFormDetails1798220000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    for (const table of TABLES) {
      await queryRunner.query(`ALTER TABLE "${table}" ADD COLUMN IF NOT EXISTS "details" jsonb`);
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    for (const table of TABLES) {
      await queryRunner.query(`ALTER TABLE "${table}" DROP COLUMN IF EXISTS "details"`);
    }
  }
}
