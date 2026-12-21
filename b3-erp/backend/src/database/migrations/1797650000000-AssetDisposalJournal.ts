import { MigrationInterface, QueryRunner } from 'typeorm';

/** A completed asset disposal posts a journal; the disposal keeps its id. */
export class AssetDisposalJournal1797650000000 implements MigrationInterface {
  name = 'AssetDisposalJournal1797650000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "fixed_asset_disposals" ADD COLUMN IF NOT EXISTS "journalEntryId" character varying(36)`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "fixed_asset_disposals" DROP COLUMN IF EXISTS "journalEntryId"`,
    );
  }
}
