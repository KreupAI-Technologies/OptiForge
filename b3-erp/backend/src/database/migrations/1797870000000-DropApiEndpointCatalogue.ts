import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * it_api_endpoints was a hand-kept list of API routes with "enabled" and
 * "rate limit" flags that nothing enforced. The API catalogue is now read
 * from the server's own controllers (GET it-admin/api-catalogue).
 */
export class DropApiEndpointCatalogue1797870000000 implements MigrationInterface {
  name = 'DropApiEndpointCatalogue1797870000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS "it_api_endpoints"`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TABLE "it_api_endpoints" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "companyId" character varying, "name" character varying(200) NOT NULL, "method" character varying(20) NOT NULL DEFAULT 'GET', "path" text, "description" text, "category" character varying(100) NOT NULL DEFAULT 'General', "enabled" boolean NOT NULL DEFAULT true, "authRequired" boolean NOT NULL DEFAULT true, "parameters" jsonb, "rateLimit" integer, "createdAt" TIMESTAMP NOT NULL DEFAULT now(), "updatedAt" TIMESTAMP NOT NULL DEFAULT now(), CONSTRAINT "PK_02e18eb8137e9f69bb750855232" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_65e02a253f05d3ffa62ebb582e" ON "it_api_endpoints" ("companyId")`,
    );
  }
}
