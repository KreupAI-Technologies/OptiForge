import { MigrationInterface, QueryRunner } from 'typeorm';

/** GAP-23: fixed-asset disposals (request, approval by another user, completion). */
export class FixedAssetDisposals1797452000000 implements MigrationInterface {
  name = 'FixedAssetDisposals1797452000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`CREATE TABLE IF NOT EXISTS "fixed_asset_disposals" (
      "companyId" character varying(36),
      "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
      "disposalNumber" character varying(50) NOT NULL,
      "assetId" uuid NOT NULL,
      "assetCode" character varying(50) NOT NULL,
      "assetName" character varying(255) NOT NULL,
      "disposalMethod" character varying(20) NOT NULL,
      "disposalDate" date NOT NULL,
      "saleProceeds" numeric(15,2) NOT NULL DEFAULT '0',
      "disposalCost" numeric(15,2) NOT NULL DEFAULT '0',
      "buyer" character varying(255),
      "reason" text NOT NULL,
      "originalCost" numeric(15,2),
      "accumulatedDepreciation" numeric(15,2),
      "bookValue" numeric(15,2),
      "gainLoss" numeric(15,2),
      "status" character varying(20) NOT NULL DEFAULT 'pending',
      "requestedBy" character varying(100),
      "approvedBy" character varying(100),
      "approvedAt" TIMESTAMP,
      "completedBy" character varying(100),
      "completedAt" TIMESTAMP,
      "notes" text,
      "createdAt" TIMESTAMP NOT NULL DEFAULT now(),
      "updatedAt" TIMESTAMP NOT NULL DEFAULT now(),
      CONSTRAINT "UQ_fixed_asset_disposals_company_number" UNIQUE ("companyId", "disposalNumber"),
      CONSTRAINT "PK_4901bb4f5cc525fe37c0a1d8a3f" PRIMARY KEY ("id"))`);
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_c4234cb480f979814107c3ca92" ON "fixed_asset_disposals" ("companyId")`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_26f6afaf9bd0f2a289fa79e958" ON "fixed_asset_disposals" ("assetId")`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE "fixed_asset_disposals"`);
  }
}
