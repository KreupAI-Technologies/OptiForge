import { MigrationInterface, QueryRunner } from 'typeorm';

/** When an opportunity entered its present stage, for the "days in stage" figures. */
export class OpportunityStageDate1798320000000 implements MigrationInterface {
  name = 'OpportunityStageDate1798320000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "crm_opportunities" ADD "stageChangedAt" TIMESTAMP(3) WITHOUT TIME ZONE`,
    );
    await queryRunner.query(`UPDATE "crm_opportunities" SET "stageChangedAt" = "updatedAt"`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "crm_opportunities" DROP COLUMN "stageChangedAt"`);
  }
}
