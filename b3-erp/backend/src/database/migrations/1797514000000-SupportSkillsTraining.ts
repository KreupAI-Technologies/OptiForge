import { MigrationInterface, QueryRunner } from 'typeorm';

/** Skill requirements (for the gap analysis) and agent training plans. */
export class SupportSkillsTraining1797514000000 implements MigrationInterface {
  name = 'SupportSkillsTraining1797514000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`CREATE TABLE IF NOT EXISTS "support_skill_requirements" (
      "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
      "companyId" character varying NOT NULL,
      "skill" character varying NOT NULL,
      "category" character varying,
      "requiredAgents" integer NOT NULL DEFAULT 1,
      "minimumLevel" character varying NOT NULL DEFAULT 'Intermediate',
      "priority" character varying NOT NULL DEFAULT 'Medium',
      "createdAt" TIMESTAMP NOT NULL DEFAULT now(),
      "updatedAt" TIMESTAMP NOT NULL DEFAULT now(),
      CONSTRAINT "PK_support_skill_requirements" PRIMARY KEY ("id")
    )`);
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_support_skill_requirements_company" ON "support_skill_requirements" ("companyId")`,
    );
    await queryRunner.query(`CREATE TABLE IF NOT EXISTS "support_training_plans" (
      "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
      "companyId" character varying NOT NULL,
      "agentId" character varying NOT NULL,
      "agentName" character varying NOT NULL,
      "skill" character varying NOT NULL,
      "category" character varying,
      "targetLevel" character varying NOT NULL DEFAULT 'Intermediate',
      "dueDate" date,
      "status" character varying NOT NULL DEFAULT 'Planned',
      "notes" text,
      "certification" character varying,
      "completedAt" TIMESTAMP,
      "createdAt" TIMESTAMP NOT NULL DEFAULT now(),
      "updatedAt" TIMESTAMP NOT NULL DEFAULT now(),
      CONSTRAINT "PK_support_training_plans" PRIMARY KEY ("id")
    )`);
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_support_training_plans_company_agent" ON "support_training_plans" ("companyId", "agentId")`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS "support_training_plans"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "support_skill_requirements"`);
  }
}
