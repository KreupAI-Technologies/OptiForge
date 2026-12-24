import { MigrationInterface, QueryRunner } from 'typeorm';

/** The choices of the dropdowns, per company; filled by OptionListSeederService. */
export class OptionLists1798260000000 implements MigrationInterface {
  name = 'OptionLists1798260000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`CREATE TABLE "option_lists" (
      "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
      "companyId" character varying(36),
      "key" character varying(100) NOT NULL,
      "name" character varying(150) NOT NULL,
      "module" character varying(50) NOT NULL,
      "locked" boolean NOT NULL DEFAULT false,
      "source" character varying(30),
      "defaultValue" character varying(255),
      "values" jsonb NOT NULL DEFAULT '[]',
      "createdAt" TIMESTAMP NOT NULL DEFAULT now(),
      "updatedAt" TIMESTAMP NOT NULL DEFAULT now(),
      CONSTRAINT "UQ_option_lists_company_key" UNIQUE ("companyId", "key"),
      CONSTRAINT "PK_option_lists" PRIMARY KEY ("id")
    )`);
    await queryRunner.query(
      `CREATE INDEX "IDX_66d7350931cf7e157c03d4d8a0" ON "option_lists" ("companyId")`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE "option_lists"`);
  }
}
