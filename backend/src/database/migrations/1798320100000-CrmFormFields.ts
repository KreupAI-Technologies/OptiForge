import { MigrationInterface, QueryRunner } from 'typeorm';

/** Fields the CRM forms ask for that had nowhere to be stored. */
export class CrmFormFields1798320100000 implements MigrationInterface {
  name = 'CrmFormFields1798320100000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "crm_customers" ADD "details" jsonb`);
    await queryRunner.query(`ALTER TABLE "crm_pipeline_stage_configs" ADD "rottenDays" integer`);
    await queryRunner.query(`ALTER TABLE "crm_knowledge_articles" ADD "details" jsonb`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "crm_knowledge_articles" DROP COLUMN "details"`);
    await queryRunner.query(`ALTER TABLE "crm_pipeline_stage_configs" DROP COLUMN "rottenDays"`);
    await queryRunner.query(`ALTER TABLE "crm_customers" DROP COLUMN "details"`);
  }
}
