import { MigrationInterface, QueryRunner } from 'typeorm';

/** Single sign-on through each company's OpenID Connect provider. */
export class SsoConnections1797810000000 implements MigrationInterface {
  name = 'SsoConnections1797810000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "auth_sso_connections" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "companyId" character varying NOT NULL,
        "enabled" boolean NOT NULL DEFAULT false,
        "provider" character varying(20) NOT NULL DEFAULT 'oidc',
        "issuer" character varying(500),
        "clientId" character varying(255),
        "clientSecretSealed" text,
        "allowedDomains" text array NOT NULL DEFAULT '{}',
        "requireSso" boolean NOT NULL DEFAULT false,
        "lastLoginAt" TIMESTAMP WITH TIME ZONE,
        "updatedBy" character varying,
        "createdAt" TIMESTAMP NOT NULL DEFAULT now(),
        "updatedAt" TIMESTAMP NOT NULL DEFAULT now(),
        CONSTRAINT "PK_auth_sso_connections" PRIMARY KEY ("id"),
        CONSTRAINT "UQ_auth_sso_connections_company" UNIQUE ("companyId")
      )`);
    // The settings page used to keep a (never used) SSO config with its client
    // secret in plain text: drop it, the new connection starts empty.
    await queryRunner.query(`DELETE FROM "it_scoped_settings" WHERE "key" = 'it.sso.config'`);
    await queryRunner.query(
      `UPDATE "it_system_configs" SET "value" = '{}' WHERE "key" = 'it.sso.config'`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS "auth_sso_connections"`);
  }
}
