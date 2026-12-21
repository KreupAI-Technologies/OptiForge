import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Company subscriptions (seats, modules, period) replace the free-standing
 * licence feature and licence user lists, which nothing enforced.
 */
export class CompanySubscriptions1797850000000 implements MigrationInterface {
  name = 'CompanySubscriptions1797850000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS "it_license_features"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "it_license_users"`);
    await queryRunner.query(`
      CREATE TABLE "it_company_subscriptions" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "companyId" character varying NOT NULL,
        "plan" character varying(100),
        "seatLimit" integer,
        "modules" text array,
        "validUntil" date,
        "graceDays" integer NOT NULL DEFAULT 14,
        "notes" text,
        "updatedBy" character varying,
        "createdAt" TIMESTAMP NOT NULL DEFAULT now(),
        "updatedAt" TIMESTAMP NOT NULL DEFAULT now(),
        CONSTRAINT "PK_it_company_subscriptions" PRIMARY KEY ("id")
      )`);
    await queryRunner.query(
      `CREATE UNIQUE INDEX "UQ_it_company_subscriptions_company" ON "it_company_subscriptions" ("companyId")`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS "it_company_subscriptions"`);
    await queryRunner.query(`
      CREATE TABLE "it_license_features" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(), "companyId" character varying,
        "name" character varying(200) NOT NULL, "description" text,
        "category" character varying(100) NOT NULL DEFAULT 'Core Features',
        "isPremium" boolean NOT NULL DEFAULT false, "enabled" boolean NOT NULL DEFAULT true,
        "tier" character varying(50), "usageLimit" integer, "currentUsage" integer NOT NULL DEFAULT 0,
        "createdAt" TIMESTAMP NOT NULL DEFAULT now(), "updatedAt" TIMESTAMP NOT NULL DEFAULT now(),
        CONSTRAINT "PK_it_license_features" PRIMARY KEY ("id"))`);
    await queryRunner.query(`
      CREATE TABLE "it_license_users" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(), "companyId" character varying,
        "name" character varying(200) NOT NULL, "email" character varying(200), "role" character varying(100),
        "department" character varying(100), "licenseType" character varying(50) NOT NULL DEFAULT 'Named',
        "status" character varying(50) NOT NULL DEFAULT 'active', "assignedDate" character varying(50),
        "lastActive" character varying(50), "validUntil" character varying(50),
        "createdAt" TIMESTAMP NOT NULL DEFAULT now(), "updatedAt" TIMESTAMP NOT NULL DEFAULT now(),
        CONSTRAINT "PK_it_license_users" PRIMARY KEY ("id"))`);
  }
}
