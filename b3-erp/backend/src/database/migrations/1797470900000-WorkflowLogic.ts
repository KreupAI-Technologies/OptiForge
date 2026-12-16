import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * GAP-23 workflow logic: IF/THEN/ELSE branch rules, sample-data test
 * scenarios, error-recovery policies and versions of workflow definitions.
 */
export class WorkflowLogic1797470900000 implements MigrationInterface {
  name = 'WorkflowLogic1797470900000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`CREATE TABLE IF NOT EXISTS "workflow_branch_rules" (
      "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
      "companyId" character varying(36),
      "name" character varying(200) NOT NULL,
      "description" text,
      "status" character varying(20) NOT NULL DEFAULT 'draft',
      "branches" jsonb NOT NULL DEFAULT '[]',
      "defaultAction" character varying(200),
      "createdBy" character varying(100),
      "updatedBy" character varying(100),
      "createdAt" TIMESTAMP NOT NULL DEFAULT now(),
      "updatedAt" TIMESTAMP NOT NULL DEFAULT now(),
      CONSTRAINT "UQ_workflow_branch_rules_company_name" UNIQUE ("companyId", "name"),
      CONSTRAINT "PK_workflow_branch_rules" PRIMARY KEY ("id"))`);
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_workflow_branch_rules_companyId" ON "workflow_branch_rules" ("companyId")`,
    );

    await queryRunner.query(`CREATE TABLE IF NOT EXISTS "workflow_test_scenarios" (
      "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
      "companyId" character varying(36),
      "ruleId" uuid NOT NULL,
      "name" character varying(200) NOT NULL,
      "description" text,
      "mockData" jsonb NOT NULL DEFAULT '{}',
      "expectedBranch" character varying(200) NOT NULL,
      "lastStatus" character varying(20) NOT NULL DEFAULT 'idle',
      "lastRunAt" TIMESTAMP,
      "lastResult" jsonb,
      "createdAt" TIMESTAMP NOT NULL DEFAULT now(),
      "updatedAt" TIMESTAMP NOT NULL DEFAULT now(),
      CONSTRAINT "PK_workflow_test_scenarios" PRIMARY KEY ("id"),
      CONSTRAINT "FK_workflow_test_scenarios_rule" FOREIGN KEY ("ruleId")
        REFERENCES "workflow_branch_rules"("id") ON DELETE CASCADE ON UPDATE NO ACTION)`);
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_workflow_test_scenarios_companyId" ON "workflow_test_scenarios" ("companyId")`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_workflow_test_scenarios_ruleId" ON "workflow_test_scenarios" ("ruleId")`,
    );

    await queryRunner.query(`CREATE TABLE IF NOT EXISTS "workflow_error_policies" (
      "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
      "companyId" character varying(36),
      "name" character varying(200) NOT NULL,
      "description" text,
      "errorPattern" character varying(500) NOT NULL,
      "severity" character varying(20) NOT NULL DEFAULT 'medium',
      "maxRetries" integer NOT NULL DEFAULT 3,
      "retryDelayMs" integer NOT NULL DEFAULT 5000,
      "recoveryActions" jsonb NOT NULL DEFAULT '[]',
      "fallbackWorkflow" character varying(200),
      "notificationChannels" jsonb NOT NULL DEFAULT '[]',
      "enabled" boolean NOT NULL DEFAULT true,
      "createdAt" TIMESTAMP NOT NULL DEFAULT now(),
      "updatedAt" TIMESTAMP NOT NULL DEFAULT now(),
      CONSTRAINT "UQ_workflow_error_policies_company_name" UNIQUE ("companyId", "name"),
      CONSTRAINT "PK_workflow_error_policies" PRIMARY KEY ("id"))`);
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_workflow_error_policies_companyId" ON "workflow_error_policies" ("companyId")`,
    );

    await queryRunner.query(`CREATE TABLE IF NOT EXISTS "workflow_definition_versions" (
      "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
      "companyId" character varying(36),
      "definitionId" uuid NOT NULL,
      "version" integer NOT NULL,
      "status" character varying(20) NOT NULL DEFAULT 'draft',
      "snapshot" jsonb NOT NULL,
      "changeDescription" text NOT NULL,
      "changelog" jsonb NOT NULL DEFAULT '[]',
      "createdBy" character varying(100),
      "deployedAt" TIMESTAMP,
      "deployedBy" character varying(100),
      "createdAt" TIMESTAMP NOT NULL DEFAULT now(),
      CONSTRAINT "UQ_workflow_definition_versions_definition_version" UNIQUE ("definitionId", "version"),
      CONSTRAINT "PK_workflow_definition_versions" PRIMARY KEY ("id"),
      CONSTRAINT "FK_workflow_definition_versions_definition" FOREIGN KEY ("definitionId")
        REFERENCES "workflow_definitions"("id") ON DELETE CASCADE ON UPDATE NO ACTION)`);
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_workflow_definition_versions_companyId" ON "workflow_definition_versions" ("companyId")`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE "workflow_definition_versions"`);
    await queryRunner.query(`DROP TABLE "workflow_error_policies"`);
    await queryRunner.query(`DROP TABLE "workflow_test_scenarios"`);
    await queryRunner.query(`DROP TABLE "workflow_branch_rules"`);
  }
}
