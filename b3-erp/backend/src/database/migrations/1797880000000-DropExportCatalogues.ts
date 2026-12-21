import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Export templates and export datasets were catalogues nothing used: no
 * screen read them and no export ran from them. Company data export is
 * GET it-admin/company-export (whole company or one table as CSV).
 */
export class DropExportCatalogues1797880000000 implements MigrationInterface {
  name = 'DropExportCatalogues1797880000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS "it_export_templates"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "it_export_datasets"`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TABLE "it_export_templates" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "companyId" character varying, "name" character varying(200) NOT NULL, "description" text, "dataset" character varying(100), "format" character varying(50) NOT NULL DEFAULT 'csv', "tables" jsonb, "columns" jsonb, "filters" jsonb, "lastUsedAt" TIMESTAMP, "createdAt" TIMESTAMP NOT NULL DEFAULT now(), "updatedAt" TIMESTAMP NOT NULL DEFAULT now(), CONSTRAINT "PK_3aa8aa12a5d3f7292dcbd9f73a3" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_2ee6edfa4538a00a0b2b128c94" ON "it_export_templates" ("companyId")`,
    );
    await queryRunner.query(
      `CREATE TABLE "it_export_datasets" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "companyId" character varying, "name" character varying(200) NOT NULL, "category" character varying(100) NOT NULL DEFAULT 'General', "recordCount" integer NOT NULL DEFAULT '0', "size" character varying(50), "exportable" boolean NOT NULL DEFAULT true, "createdAt" TIMESTAMP NOT NULL DEFAULT now(), "updatedAt" TIMESTAMP NOT NULL DEFAULT now(), CONSTRAINT "PK_005a9e688918ffc4a9965792c52" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_9ee04779d7e3e36d2be60c4f88" ON "it_export_datasets" ("companyId")`,
    );
  }
}
