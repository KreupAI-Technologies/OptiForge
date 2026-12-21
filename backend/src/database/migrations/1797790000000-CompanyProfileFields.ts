import { MigrationInterface, QueryRunner } from 'typeorm';

/** Company profile now edited on the company record itself: legal name and website. */
export class CompanyProfileFields1797790000000 implements MigrationInterface {
  name = 'CompanyProfileFields1797790000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "core_companies" ADD COLUMN IF NOT EXISTS "legalName" character varying(255)`,
    );
    await queryRunner.query(
      `ALTER TABLE "core_companies" ADD COLUMN IF NOT EXISTS "website" character varying(255)`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "core_companies" DROP COLUMN IF EXISTS "website"`);
    await queryRunner.query(`ALTER TABLE "core_companies" DROP COLUMN IF EXISTS "legalName"`);
  }
}
