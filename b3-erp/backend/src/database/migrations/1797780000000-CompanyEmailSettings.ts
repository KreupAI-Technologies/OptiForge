import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Email settings become per company (with a sealed SMTP password) and every
 * outgoing email is logged. The old global `it.system.email` config row held
 * one SMTP password in plain text, readable by every company: it is removed.
 */
export class CompanyEmailSettings1797780000000 implements MigrationInterface {
  name = 'CompanyEmailSettings1797780000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "it_email_settings" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "companyId" character varying NOT NULL,
        "sendingEnabled" boolean NOT NULL DEFAULT true,
        "useOwnServer" boolean NOT NULL DEFAULT false,
        "host" character varying(255),
        "port" integer NOT NULL DEFAULT 587,
        "security" character varying(10) NOT NULL DEFAULT 'starttls',
        "username" character varying(255),
        "passwordSealed" text,
        "fromName" character varying(120),
        "fromEmail" character varying(255),
        "replyTo" character varying(255),
        "updatedBy" character varying,
        "createdAt" TIMESTAMP NOT NULL DEFAULT now(),
        "updatedAt" TIMESTAMP NOT NULL DEFAULT now(),
        CONSTRAINT "PK_it_email_settings" PRIMARY KEY ("id"),
        CONSTRAINT "UQ_it_email_settings_company" UNIQUE ("companyId")
      )`);
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "it_email_log" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "companyId" character varying,
        "toAddress" character varying(1000) NOT NULL,
        "subject" character varying(500) NOT NULL,
        "kind" character varying(30) NOT NULL DEFAULT 'transactional',
        "status" character varying(10) NOT NULL,
        "server" character varying(10) NOT NULL,
        "messageId" character varying(255),
        "error" text,
        "attachmentCount" integer NOT NULL DEFAULT 0,
        "createdAt" TIMESTAMP NOT NULL DEFAULT now(),
        CONSTRAINT "PK_it_email_log" PRIMARY KEY ("id")
      )`);
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_it_email_log_company_created" ON "it_email_log" ("companyId", "createdAt")`,
    );
    await queryRunner.query(`DELETE FROM "it_system_configs" WHERE "key" = 'it.system.email'`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS "it_email_log"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "it_email_settings"`);
  }
}
