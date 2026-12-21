import { MigrationInterface, QueryRunner } from 'typeorm';

/** Notification rules record when they last fired (the dispatcher now sends them). */
export class NotificationRuleFiring1797740000000 implements MigrationInterface {
  name = 'NotificationRuleFiring1797740000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "it_notification_rules" ADD COLUMN IF NOT EXISTS "last_fired_at" TIMESTAMP`,
    );
    await queryRunner.query(
      `ALTER TABLE "it_notification_rules" ADD COLUMN IF NOT EXISTS "fire_count" integer NOT NULL DEFAULT 0`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "it_notification_rules" DROP COLUMN IF EXISTS "fire_count"`,
    );
    await queryRunner.query(
      `ALTER TABLE "it_notification_rules" DROP COLUMN IF EXISTS "last_fired_at"`,
    );
  }
}
