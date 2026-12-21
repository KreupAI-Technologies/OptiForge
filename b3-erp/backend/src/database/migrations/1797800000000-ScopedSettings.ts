import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Settings pages saved company and personal settings into it_system_configs,
 * one row shared by every company and user. They now live per company/user in
 * it_scoped_settings. Company-level values already saved are copied to every
 * company (so a single-company deployment keeps them); personal preferences
 * can't be attributed and start empty. The shared rows go back to defaults,
 * which also removes an SSO client secret any company admin could read.
 */
const COMPANY_KEYS = [
  'it.branding',
  'it.session.settings',
  'it.sso.config',
  'it.backup.settings',
  'company.logo',
];

export class ScopedSettings1797800000000 implements MigrationInterface {
  name = 'ScopedSettings1797800000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "it_scoped_settings" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "companyId" character varying NOT NULL,
        "userId" character varying(64) NOT NULL DEFAULT '',
        "key" character varying(100) NOT NULL,
        "value" jsonb,
        "updatedBy" character varying,
        "updatedAt" TIMESTAMP NOT NULL DEFAULT now(),
        CONSTRAINT "PK_it_scoped_settings" PRIMARY KEY ("id"),
        CONSTRAINT "UQ_it_scoped_settings_scope_key" UNIQUE ("companyId", "userId", "key")
      )`);
    const keys = COMPANY_KEYS.map((k) => `'${k}'`).join(', ');
    // Copy saved company-level values (JSON or plain text) to every company.
    await queryRunner.query(`
      INSERT INTO "it_scoped_settings" ("companyId", "userId", "key", "value", "updatedBy")
      SELECT c."id"::text, '', s."key",
             CASE WHEN s."value" ~ '^\\s*[\\[{"]' THEN s."value"::jsonb ELSE to_jsonb(s."value") END,
             'migration'
        FROM "it_system_configs" s CROSS JOIN "core_companies" c
       WHERE s."key" IN (${keys})
         AND COALESCE(s."value", '') NOT IN ('', '{}', '[]')
         AND COALESCE(s."key", '') <> 'it.sso.config'
      ON CONFLICT DO NOTHING`);
    await queryRunner.query(`
      UPDATE "it_system_configs" SET "value" = COALESCE("defaultValue", '{}')
       WHERE "key" IN (${keys}) OR "key" LIKE 'preferences.%'`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS "it_scoped_settings"`);
  }
}
