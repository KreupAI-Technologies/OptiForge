import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Security alert rules become built-in detectors with per-company settings;
 * signals are kept briefly for windowed counts; alerts fold repeats.
 * The old it_alert_rules rows were seeded sample text nothing evaluated.
 */
export class SecurityAlertRules1797820000000 implements MigrationInterface {
  name = 'SecurityAlertRules1797820000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DELETE FROM "it_alert_rules"`);
    await queryRunner.query(`DROP INDEX IF EXISTS "IDX_8490925cf002db7c97b3591b5b"`);
    await queryRunner.query(`
      ALTER TABLE "it_alert_rules"
        DROP COLUMN IF EXISTS "name",
        DROP COLUMN IF EXISTS "description",
        DROP COLUMN IF EXISTS "category",
        DROP COLUMN IF EXISTS "conditions",
        DROP COLUMN IF EXISTS "actions",
        DROP COLUMN IF EXISTS "notifyVia",
        DROP COLUMN IF EXISTS "recipients",
        ALTER COLUMN "companyId" SET NOT NULL,
        ALTER COLUMN "enabled" DROP NOT NULL,
        ALTER COLUMN "enabled" DROP DEFAULT,
        ALTER COLUMN "severity" TYPE character varying(20),
        ALTER COLUMN "severity" DROP NOT NULL,
        ALTER COLUMN "severity" DROP DEFAULT,
        ADD COLUMN "detector" character varying(60) NOT NULL,
        ADD COLUMN "threshold" integer,
        ADD COLUMN "windowMinutes" integer,
        ADD COLUMN "notifyAdmins" boolean,
        ADD COLUMN "notifyInApp" boolean,
        ADD COLUMN "notifyEmails" text array,
        ADD COLUMN "updatedBy" character varying`);
    await queryRunner.query(
      `CREATE UNIQUE INDEX "UQ_it_alert_rules_company_detector" ON "it_alert_rules" ("companyId", "detector")`,
    );

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "it_security_signals" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "companyId" character varying NOT NULL,
        "kind" character varying(40) NOT NULL,
        "userId" character varying,
        "ip" character varying(100),
        "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        CONSTRAINT "PK_it_security_signals" PRIMARY KEY ("id")
      )`);
    await queryRunner.query(
      `CREATE INDEX "IDX_it_security_signals_window" ON "it_security_signals" ("companyId", "kind", "createdAt")`,
    );

    await queryRunner.query(`
      ALTER TABLE "it_security_alerts"
        ADD COLUMN "subject" character varying(200),
        ADD COLUMN "occurrences" integer NOT NULL DEFAULT 1,
        ADD COLUMN "lastSeenAt" TIMESTAMP WITH TIME ZONE,
        ADD COLUMN "details" jsonb,
        ADD COLUMN "resolvedBy" character varying,
        ADD COLUMN "resolvedAt" TIMESTAMP WITH TIME ZONE`);
    await queryRunner.query(
      `CREATE INDEX "IDX_it_security_alerts_open_subject" ON "it_security_alerts" ("companyId", "type", "subject", "status")`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX IF EXISTS "IDX_it_security_alerts_open_subject"`);
    await queryRunner.query(`
      ALTER TABLE "it_security_alerts"
        DROP COLUMN "subject", DROP COLUMN "occurrences", DROP COLUMN "lastSeenAt",
        DROP COLUMN "details", DROP COLUMN "resolvedBy", DROP COLUMN "resolvedAt"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "it_security_signals"`);
    await queryRunner.query(`DROP INDEX IF EXISTS "UQ_it_alert_rules_company_detector"`);
    await queryRunner.query(`DELETE FROM "it_alert_rules"`);
    await queryRunner.query(`
      ALTER TABLE "it_alert_rules"
        DROP COLUMN "detector", DROP COLUMN "threshold", DROP COLUMN "windowMinutes",
        DROP COLUMN "notifyAdmins", DROP COLUMN "notifyInApp", DROP COLUMN "notifyEmails", DROP COLUMN "updatedBy",
        ALTER COLUMN "companyId" DROP NOT NULL,
        ALTER COLUMN "enabled" SET DEFAULT true,
        ALTER COLUMN "enabled" SET NOT NULL,
        ALTER COLUMN "severity" TYPE character varying(50),
        ALTER COLUMN "severity" SET DEFAULT 'Medium',
        ALTER COLUMN "severity" SET NOT NULL,
        ADD COLUMN "name" character varying(200) NOT NULL DEFAULT '',
        ADD COLUMN "description" text,
        ADD COLUMN "category" character varying(100) NOT NULL DEFAULT 'General',
        ADD COLUMN "conditions" text,
        ADD COLUMN "actions" text,
        ADD COLUMN "notifyVia" text,
        ADD COLUMN "recipients" text`);
    await queryRunner.query(
      `CREATE INDEX "IDX_8490925cf002db7c97b3591b5b" ON "it_alert_rules" ("companyId")`,
    );
  }
}
