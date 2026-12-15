import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * core_companies.baseCurrencyId points at core_currencies.id, which Prisma
 * fills with a UUID (36 characters); varchar(10) could not hold one.
 */
export class WidenCompanyBaseCurrencyId1797367582051 implements MigrationInterface {
  name = 'WidenCompanyBaseCurrencyId1797367582051';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "core_companies" ALTER COLUMN "baseCurrencyId" TYPE character varying(36)`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "core_companies" ALTER COLUMN "baseCurrencyId" TYPE character varying(10)`,
    );
  }
}
