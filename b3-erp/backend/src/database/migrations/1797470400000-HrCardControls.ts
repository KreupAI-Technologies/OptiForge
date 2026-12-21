import { MigrationInterface, QueryRunner } from 'typeorm';

/** HR corporate cards: block / unblock, receipts on transactions and monthly statement reconciliation. */
export class HrCardControls1797470400000 implements MigrationInterface {
  name = 'HrCardControls1797470400000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "hr_corporate_cards" ADD COLUMN IF NOT EXISTS "blockedReason" text`,
    );
    await queryRunner.query(
      `ALTER TABLE "hr_corporate_cards" ADD COLUMN IF NOT EXISTS "blockedAt" TIMESTAMP`,
    );
    await queryRunner.query(
      `ALTER TABLE "hr_corporate_cards" ADD COLUMN IF NOT EXISTS "blockedBy" character varying`,
    );
    await queryRunner.query(
      `ALTER TABLE "hr_corporate_card_transactions" ADD COLUMN IF NOT EXISTS "receiptUrl" character varying`,
    );
    await queryRunner.query(
      `ALTER TABLE "hr_corporate_card_transactions" ADD COLUMN IF NOT EXISTS "decidedBy" character varying`,
    );
    await queryRunner.query(
      `ALTER TABLE "hr_corporate_card_transactions" ADD COLUMN IF NOT EXISTS "decidedAt" TIMESTAMP`,
    );
    await queryRunner.query(`CREATE TABLE IF NOT EXISTS "hr_card_reconciliations" (
      "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
      "companyId" character varying NOT NULL,
      "reconciliationNumber" character varying NOT NULL,
      "cardNumber" character varying NOT NULL,
      "cardholderName" character varying,
      "employeeCode" character varying,
      "department" character varying,
      "period" character varying(7) NOT NULL,
      "statementAmount" numeric(14,2) NOT NULL DEFAULT 0,
      "recordedAmount" numeric(14,2) NOT NULL DEFAULT 0,
      "difference" numeric(14,2) NOT NULL DEFAULT 0,
      "transactions" integer NOT NULL DEFAULT 0,
      "reconciled" integer NOT NULL DEFAULT 0,
      "pending" integer NOT NULL DEFAULT 0,
      "discrepancies" integer NOT NULL DEFAULT 0,
      "recoverableAmount" numeric(14,2) NOT NULL DEFAULT 0,
      "status" character varying NOT NULL DEFAULT 'in_progress',
      "notes" text,
      "reconciledBy" character varying,
      "reconciledAt" TIMESTAMP,
      "createdAt" TIMESTAMP NOT NULL DEFAULT now(),
      "updatedAt" TIMESTAMP NOT NULL DEFAULT now(),
      CONSTRAINT "PK_hr_card_reconciliations" PRIMARY KEY ("id")
    )`);
    await queryRunner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS "UQ_hr_card_reconciliations_card_period" ON "hr_card_reconciliations" ("companyId", "cardNumber", "period")`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS "hr_card_reconciliations"`);
    await queryRunner.query(
      `ALTER TABLE "hr_corporate_card_transactions" DROP COLUMN IF EXISTS "decidedAt"`,
    );
    await queryRunner.query(
      `ALTER TABLE "hr_corporate_card_transactions" DROP COLUMN IF EXISTS "decidedBy"`,
    );
    await queryRunner.query(
      `ALTER TABLE "hr_corporate_card_transactions" DROP COLUMN IF EXISTS "receiptUrl"`,
    );
    await queryRunner.query(`ALTER TABLE "hr_corporate_cards" DROP COLUMN IF EXISTS "blockedBy"`);
    await queryRunner.query(`ALTER TABLE "hr_corporate_cards" DROP COLUMN IF EXISTS "blockedAt"`);
    await queryRunner.query(
      `ALTER TABLE "hr_corporate_cards" DROP COLUMN IF EXISTS "blockedReason"`,
    );
  }
}
