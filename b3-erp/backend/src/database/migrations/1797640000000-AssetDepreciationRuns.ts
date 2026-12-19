import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Depreciation runs are per financial period: one 'run' row per asset and
 * period (unique), manual corrections are 'adjustment' rows. Each row posts
 * its journal to the ledger.
 */
export class AssetDepreciationRuns1797640000000 implements MigrationInterface {
  name = 'AssetDepreciationRuns1797640000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "asset_depreciation" ADD COLUMN IF NOT EXISTS "kind" character varying(20) NOT NULL DEFAULT 'run'`,
    );
    // Earlier rows with the same asset and period (none are written by the app before this) become adjustments.
    await queryRunner.query(`
      UPDATE "asset_depreciation" d SET "kind" = 'adjustment'
      WHERE EXISTS (
        SELECT 1 FROM "asset_depreciation" o
        WHERE o."assetId" = d."assetId" AND o."periodId" = d."periodId" AND o."createdAt" < d."createdAt"
      )`);
    await queryRunner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS "UQ_asset_depreciation_asset_period_run" ON "asset_depreciation" ("assetId", "periodId") WHERE "kind" = 'run'`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX IF EXISTS "UQ_asset_depreciation_asset_period_run"`);
    await queryRunner.query(`ALTER TABLE "asset_depreciation" DROP COLUMN IF EXISTS "kind"`);
  }
}
