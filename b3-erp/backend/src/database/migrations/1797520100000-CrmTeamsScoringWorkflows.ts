import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * GAP-23 CRM settings: sales team members, lead scoring rules and lead
 * automation (workflow) rules, all per company.
 */
export class CrmTeamsScoringWorkflows1797520100000 implements MigrationInterface {
  name = 'CrmTeamsScoringWorkflows1797520100000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`CREATE TABLE IF NOT EXISTS "crm_sales_team_members" (
      "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
      "companyId" character varying(36),
      "teamId" uuid,
      "name" character varying(200) NOT NULL,
      "email" character varying(200),
      "phone" character varying(50),
      "role" character varying(40) NOT NULL DEFAULT 'sales_rep',
      "status" character varying(20) NOT NULL DEFAULT 'active',
      "location" character varying(200),
      "timezone" character varying(60),
      "hireDate" date,
      "quota" numeric(15,2) NOT NULL DEFAULT '0',
      "manager" character varying(200),
      "specializations" jsonb NOT NULL DEFAULT '[]',
      "certifications" jsonb NOT NULL DEFAULT '[]',
      "createdAt" TIMESTAMP NOT NULL DEFAULT now(),
      "updatedAt" TIMESTAMP NOT NULL DEFAULT now(),
      CONSTRAINT "PK_crm_sales_team_members" PRIMARY KEY ("id"))`);
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_crm_sales_team_members_companyId" ON "crm_sales_team_members" ("companyId")`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_crm_sales_team_members_teamId" ON "crm_sales_team_members" ("teamId")`,
    );

    await queryRunner.query(`CREATE TABLE IF NOT EXISTS "crm_lead_scoring_rules" (
      "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
      "companyId" character varying(36),
      "name" character varying(200) NOT NULL,
      "category" character varying(40) NOT NULL DEFAULT 'demographic',
      "field" character varying(100) NOT NULL,
      "operator" character varying(30) NOT NULL,
      "value" character varying(500),
      "points" integer NOT NULL,
      "isActive" boolean NOT NULL DEFAULT true,
      "createdAt" TIMESTAMP NOT NULL DEFAULT now(),
      "updatedAt" TIMESTAMP NOT NULL DEFAULT now(),
      CONSTRAINT "PK_crm_lead_scoring_rules" PRIMARY KEY ("id"))`);
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_crm_lead_scoring_rules_companyId" ON "crm_lead_scoring_rules" ("companyId")`,
    );

    await queryRunner.query(`CREATE TABLE IF NOT EXISTS "crm_workflow_rules" (
      "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
      "companyId" character varying(36),
      "name" character varying(200) NOT NULL,
      "description" text,
      "category" character varying(40) NOT NULL DEFAULT 'follow-up',
      "status" character varying(20) NOT NULL DEFAULT 'draft',
      "trigger" jsonb NOT NULL,
      "conditions" jsonb NOT NULL DEFAULT '[]',
      "actions" jsonb NOT NULL DEFAULT '[]',
      "runCount" integer NOT NULL DEFAULT 0,
      "failureCount" integer NOT NULL DEFAULT 0,
      "lastRun" TIMESTAMP,
      "lastError" text,
      "createdAt" TIMESTAMP NOT NULL DEFAULT now(),
      "updatedAt" TIMESTAMP NOT NULL DEFAULT now(),
      CONSTRAINT "PK_crm_workflow_rules" PRIMARY KEY ("id"))`);
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_crm_workflow_rules_companyId" ON "crm_workflow_rules" ("companyId")`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS "crm_workflow_rules"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "crm_lead_scoring_rules"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "crm_sales_team_members"`);
  }
}
