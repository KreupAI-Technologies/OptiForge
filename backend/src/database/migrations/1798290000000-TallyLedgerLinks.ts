import { MigrationInterface, QueryRunner } from 'typeorm';

/** Which account, customer or supplier each Tally ledger became, so later files find it again. */
export class TallyLedgerLinks1798290000000 implements MigrationInterface {
  name = 'TallyLedgerLinks1798290000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`CREATE TABLE "finance_tally_ledger_links" (
      "companyId" character varying(36),
      "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
      "nameKey" character varying(255) NOT NULL,
      "tallyName" character varying(255) NOT NULL,
      "kind" character varying(20) NOT NULL,
      "targetId" character varying(36) NOT NULL,
      "openingEntered" boolean NOT NULL DEFAULT false,
      "createdAt" TIMESTAMP NOT NULL DEFAULT now(),
      "updatedAt" TIMESTAMP NOT NULL DEFAULT now(),
      CONSTRAINT "PK_finance_tally_ledger_links" PRIMARY KEY ("id"),
      CONSTRAINT "UQ_finance_tally_ledger_links_company_name" UNIQUE ("companyId", "nameKey")
    )`);
    await queryRunner.query(
      `CREATE INDEX "IDX_finance_tally_ledger_links_company" ON "finance_tally_ledger_links" ("companyId")`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE "finance_tally_ledger_links"`);
  }
}
