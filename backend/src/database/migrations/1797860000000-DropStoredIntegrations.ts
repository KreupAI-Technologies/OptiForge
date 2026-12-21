import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Three "integration" catalogues stored names, statuses and credentials that
 * no code ever read or ran (it_integration_configs, finance_integrations,
 * admin_integrations). The integrations page now reports the real
 * connectors (email, SSO, webhooks, MES, storage, SMS, push) live.
 */
export class DropStoredIntegrations1797860000000 implements MigrationInterface {
  name = 'DropStoredIntegrations1797860000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS "it_integration_configs"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "finance_integrations"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "admin_integrations"`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TABLE "it_integration_configs" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "companyId" character varying, "name" character varying(200) NOT NULL, "category" character varying(50) NOT NULL DEFAULT 'erp', "description" text, "status" character varying(50) NOT NULL DEFAULT 'inactive', "icon" character varying(100), "config" jsonb, "lastSync" character varying(50), "syncFrequency" character varying(50), "features" text, "createdAt" TIMESTAMP NOT NULL DEFAULT now(), "updatedAt" TIMESTAMP NOT NULL DEFAULT now(), CONSTRAINT "PK_dc780e671dca7271ead26038c8c" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_a8849f40b904f73fab7367a197" ON "it_integration_configs" ("companyId")`,
    );
    await queryRunner.query(
      `CREATE TABLE "finance_integrations" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "company_id" character varying(100) NOT NULL DEFAULT 'default-company-id', "name" character varying(255) NOT NULL, "type" character varying(50) NOT NULL DEFAULT 'custom', "provider" character varying(255), "status" character varying(50) NOT NULL DEFAULT 'inactive', "connection_type" character varying(50) NOT NULL DEFAULT 'api', "frequency" character varying(50) NOT NULL DEFAULT 'manual', "last_sync" TIMESTAMP, "next_sync" TIMESTAMP, "data_flow" character varying(20) NOT NULL DEFAULT 'inbound', "version" character varying(50), "endpoint" character varying(500), "created_at" TIMESTAMP NOT NULL DEFAULT now(), "updated_at" TIMESTAMP NOT NULL DEFAULT now(), CONSTRAINT "PK_3fd76477eb283ac3f38ed62f581" PRIMARY KEY ("id"))`,
    );
    // admin_integrations was a Prisma-only table; it is not recreated.
  }
}
