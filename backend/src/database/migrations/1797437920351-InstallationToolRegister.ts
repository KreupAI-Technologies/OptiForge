import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * GAP-23 Projects installation: a register of installation tools so tool prep
 * issues real assets to a site and returns bring them back to stores.
 */
export class InstallationToolRegister1797437920351 implements MigrationInterface {
  name = 'InstallationToolRegister1797437920351';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`CREATE TABLE "installation_tools" (
      "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
      "companyId" character varying(36),
      "code" character varying(60) NOT NULL,
      "name" character varying(200) NOT NULL,
      "category" character varying(60) NOT NULL DEFAULT 'Hand Tool',
      "condition" character varying(20) NOT NULL DEFAULT 'Good',
      "status" character varying(20) NOT NULL DEFAULT 'available',
      "current_project_id" character varying,
      "last_checked_at" TIMESTAMP,
      "notes" text,
      "created_at" TIMESTAMP NOT NULL DEFAULT now(),
      "updated_at" TIMESTAMP NOT NULL DEFAULT now(),
      CONSTRAINT "PK_installation_tools" PRIMARY KEY ("id")
    )`);
    await queryRunner.query(
      `CREATE INDEX "IDX_installation_tools_companyId" ON "installation_tools" ("companyId")`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "UQ_installation_tools_company_code" ON "installation_tools" ("companyId", "code")`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_tool_deployments_tool_id" ON "tool_deployments" ("tool_id")`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX IF EXISTS "IDX_tool_deployments_tool_id"`);
    await queryRunner.query(`DROP TABLE "installation_tools"`);
  }
}
