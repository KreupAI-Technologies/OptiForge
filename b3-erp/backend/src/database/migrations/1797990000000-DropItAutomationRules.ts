import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * it_automation_rules was a second automation-rule list (IT admin > Workflows
 * and IT admin > Automation Rules) next to workflow_automation_rules
 * (Workflow > Automation). Nothing ran either list's rules from here; the two
 * IT admin pages now open Workflow > Automation.
 */
export class DropItAutomationRules1797990000000 implements MigrationInterface {
  name = 'DropItAutomationRules1797990000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS "it_automation_rules"`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`CREATE TABLE it_automation_rules (
          id uuid DEFAULT uuid_generate_v4() NOT NULL,
          "companyId" character varying,
          name character varying(200) NOT NULL,
          description text,
          category character varying(100) DEFAULT 'General'::character varying NOT NULL,
          trigger character varying(200),
          "triggerType" character varying(100),
          conditions text,
          actions text,
          status character varying(50) DEFAULT 'Active'::character varying NOT NULL,
          enabled boolean DEFAULT true NOT NULL,
          priority character varying(50) DEFAULT 'Medium'::character varying NOT NULL,
          "lastTriggered" character varying(50),
          "executionCount" integer DEFAULT 0 NOT NULL,
          "successCount" integer DEFAULT 0 NOT NULL,
          "failureCount" integer DEFAULT 0 NOT NULL,
          "successRate" numeric DEFAULT '0'::numeric NOT NULL,
          "createdBy" character varying(150),
          "createdAt" timestamp without time zone DEFAULT now() NOT NULL,
          "updatedAt" timestamp without time zone DEFAULT now() NOT NULL,
          CONSTRAINT "PK_8b4f59e0e3ea73202aac5fd19d7" PRIMARY KEY (id)
        )`);
    await queryRunner.query(
      `CREATE INDEX "IDX_982042a8977694da11009554b5" ON it_automation_rules USING btree ("companyId")`,
    );
  }
}
