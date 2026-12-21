import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * GAP-23 finance:
 * - one bank-account table: the accounts module's `accounts_bank_accounts`
 *   and its `bank_transactions` are folded into finance `bank_accounts` and
 *   `bank_statements` (same ids), then dropped;
 * - reconciliation matches are grouped (one statement line to several ledger
 *   lines, or the reverse);
 * - credit-limit change requests, approved by someone other than the requester.
 */
export class FinanceBankingAndCredit1797451000000 implements MigrationInterface {
  name = 'FinanceBankingAndCredit1797451000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "reconciliation_matches" ADD COLUMN IF NOT EXISTS "matchGroup" uuid`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_0837e2b25c65cf3ff0fe356e50" ON "reconciliation_matches" ("matchGroup")`,
    );

    await queryRunner.query(`CREATE TABLE IF NOT EXISTS "finance_credit_limit_requests" (
      "companyId" character varying(36),
      "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
      "requestNumber" character varying(50) NOT NULL,
      "creditLimitId" uuid NOT NULL,
      "customerId" character varying(100),
      "customerName" character varying(255) NOT NULL,
      "currentLimit" numeric(15,2) NOT NULL,
      "requestedLimit" numeric(15,2) NOT NULL,
      "justification" text NOT NULL,
      "urgency" character varying(20) NOT NULL DEFAULT 'normal',
      "status" character varying(20) NOT NULL DEFAULT 'Pending',
      "requestedBy" character varying(100),
      "decidedBy" character varying(100),
      "decidedAt" TIMESTAMP,
      "approvedLimit" numeric(15,2),
      "effectiveDate" date,
      "decisionNotes" text,
      "createdAt" TIMESTAMP NOT NULL DEFAULT now(),
      "updatedAt" TIMESTAMP NOT NULL DEFAULT now(),
      CONSTRAINT "UQ_finance_credit_limit_requests_company_number" UNIQUE ("companyId", "requestNumber"),
      CONSTRAINT "PK_92339c63f80ae6f3800099f56b0" PRIMARY KEY ("id"))`);
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_1fb2dc9768233cf95da23b2d3c" ON "finance_credit_limit_requests" ("companyId")`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_7c7edf6ae87531ecfe6d92e817" ON "finance_credit_limit_requests" ("creditLimitId")`,
    );

    if (await queryRunner.hasTable('accounts_bank_accounts')) {
      await queryRunner.query(`INSERT INTO "bank_accounts"
        ("id", "companyId", "accountCode", "accountName", "bankName", "branchName", "accountNumber",
         "ifscCode", "swiftCode", "accountType", "currency", "status", "openingBalance", "currentBalance",
         "balanceAsOfDate", "isDefault", "createdBy", "createdAt", "updatedAt")
        SELECT a."id", a."companyId", 'BANK-' || upper(left(a."id"::text, 8)), a."accountName", a."bankName",
          a."branch", a."accountNumber", a."ifscCode", a."swiftCode",
          (CASE a."accountType"::text WHEN 'savings' THEN 'Savings' WHEN 'fixed-deposit' THEN 'Fixed Deposit'
            WHEN 'credit-card' THEN 'Cash Credit' ELSE 'Current' END)::"bank_accounts_accounttype_enum",
          left(a."currency", 3),
          (CASE a."status"::text WHEN 'inactive' THEN 'Inactive' WHEN 'closed' THEN 'Closed' ELSE 'Active' END)::"bank_accounts_status_enum",
          a."openingBalance", a."currentBalance", a."openingDate", false, a."createdBy", a."createdAt", a."updatedAt"
        FROM "accounts_bank_accounts" a
        WHERE NOT EXISTS (SELECT 1 FROM "bank_accounts" b WHERE b."id" = a."id")`);
    }
    if (await queryRunner.hasTable('bank_transactions')) {
      await queryRunner.query(`INSERT INTO "bank_statements"
        ("id", "companyId", "bankAccountId", "transactionDate", "valueDate", "description", "referenceNumber",
         "debitAmount", "creditAmount", "balance", "status", "isMatched", "createdAt", "updatedAt")
        SELECT t."id", t."companyId", t."bankAccountId"::text, t."transactionDate", t."transactionDate", t."description",
          t."referenceNumber", t."debit", t."credit", t."balance",
          (CASE WHEN t."reconciled" THEN 'Matched' ELSE 'Unmatched' END)::"bank_statements_status_enum",
          t."reconciled", t."createdAt", t."createdAt"
        FROM "bank_transactions" t
        WHERE NOT EXISTS (SELECT 1 FROM "bank_statements" s WHERE s."id" = t."id")`);
      await queryRunner.query(`DROP TABLE "bank_transactions"`);
    }
    await queryRunner.query(`DROP TABLE IF EXISTS "accounts_bank_accounts"`);
    await queryRunner.query(
      `DROP TYPE IF EXISTS "public"."accounts_bank_accounts_accounttype_enum"`,
    );
    await queryRunner.query(`DROP TYPE IF EXISTS "public"."accounts_bank_accounts_status_enum"`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    // The accounts-module tables come back empty: their rows stay in bank_accounts / bank_statements.
    await queryRunner.query(
      `CREATE TYPE "public"."accounts_bank_accounts_accounttype_enum" AS ENUM('savings', 'current', 'fixed-deposit', 'credit-card')`,
    );
    await queryRunner.query(
      `CREATE TYPE "public"."accounts_bank_accounts_status_enum" AS ENUM('active', 'inactive', 'closed')`,
    );
    await queryRunner.query(
      `CREATE TABLE "accounts_bank_accounts" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "accountNumber" character varying NOT NULL, "accountName" character varying NOT NULL, "bankName" character varying NOT NULL, "branch" character varying NOT NULL, "ifscCode" character varying, "swiftCode" character varying, "currency" character varying NOT NULL DEFAULT 'USD', "currentBalance" numeric(15,2) NOT NULL DEFAULT '0', "openingBalance" numeric(15,2) NOT NULL DEFAULT '0', "openingDate" date NOT NULL, "accountType" "public"."accounts_bank_accounts_accounttype_enum" NOT NULL DEFAULT 'current', "status" "public"."accounts_bank_accounts_status_enum" NOT NULL DEFAULT 'active', "companyId" character varying, "createdAt" TIMESTAMP NOT NULL DEFAULT now(), "updatedAt" TIMESTAMP NOT NULL DEFAULT now(), "createdBy" character varying, CONSTRAINT "PK_175232557457d77c96f6009cc71" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE TABLE "bank_transactions" ("companyId" character varying(36), "id" uuid NOT NULL DEFAULT uuid_generate_v4(), "bankAccountId" uuid NOT NULL, "transactionDate" date NOT NULL, "description" character varying NOT NULL, "referenceNumber" character varying, "debit" numeric(15,2) NOT NULL DEFAULT '0', "credit" numeric(15,2) NOT NULL DEFAULT '0', "balance" numeric(15,2) NOT NULL, "reconciled" boolean NOT NULL DEFAULT false, "reconciledDate" date, "reconciledBy" character varying, "statementLineId" character varying, "journalEntryId" uuid, "createdAt" TIMESTAMP NOT NULL DEFAULT now(), CONSTRAINT "PK_123cc87304eefb2c497b4acdd10" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_5a03ef08f2473413f95b301575" ON "bank_transactions" ("companyId")`,
    );
    await queryRunner.query(
      `ALTER TABLE "bank_transactions" ADD CONSTRAINT "FK_f7d7bcc72513c16a8b903d6638b" FOREIGN KEY ("bankAccountId") REFERENCES "accounts_bank_accounts"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`,
    );
    await queryRunner.query(`DROP TABLE "finance_credit_limit_requests"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_0837e2b25c65cf3ff0fe356e50"`);
    await queryRunner.query(`ALTER TABLE "reconciliation_matches" DROP COLUMN "matchGroup"`);
  }
}
