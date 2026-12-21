import { MigrationInterface, QueryRunner } from 'typeorm';

/** An NCR names the quality inspection it was raised for; one NCR per inspection. */
export class NcrInspectionLink1797760000000 implements MigrationInterface {
  name = 'NcrInspectionLink1797760000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "ncrs" ADD COLUMN IF NOT EXISTS "inspectionId" character varying(36)`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS "UQ_ncrs_company_inspection" ON "ncrs" ("companyId", "inspectionId") WHERE "inspectionId" IS NOT NULL`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX IF EXISTS "UQ_ncrs_company_inspection"`);
    await queryRunner.query(`ALTER TABLE "ncrs" DROP COLUMN IF EXISTS "inspectionId"`);
  }
}
