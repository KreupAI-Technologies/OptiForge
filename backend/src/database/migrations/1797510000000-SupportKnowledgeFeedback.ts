import { MigrationInterface, QueryRunner } from 'typeorm';

/** Support knowledge base: guide body text and "not helpful" votes on guides and troubleshooting articles. */
export class SupportKnowledgeFeedback1797510000000 implements MigrationInterface {
  name = 'SupportKnowledgeFeedback1797510000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "support_guides" ADD COLUMN IF NOT EXISTS "content" text`);
    await queryRunner.query(
      `ALTER TABLE "support_guides" ADD COLUMN IF NOT EXISTS "notHelpful" integer NOT NULL DEFAULT '0'`,
    );
    await queryRunner.query(
      `ALTER TABLE "support_troubleshooting_articles" ADD COLUMN IF NOT EXISTS "notHelpful" integer NOT NULL DEFAULT '0'`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "support_troubleshooting_articles" DROP COLUMN IF EXISTS "notHelpful"`,
    );
    await queryRunner.query(`ALTER TABLE "support_guides" DROP COLUMN IF EXISTS "notHelpful"`);
    await queryRunner.query(`ALTER TABLE "support_guides" DROP COLUMN IF EXISTS "content"`);
  }
}
