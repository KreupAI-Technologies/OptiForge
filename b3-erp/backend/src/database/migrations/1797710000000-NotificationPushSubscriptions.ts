import { MigrationInterface, QueryRunner } from 'typeorm';

/** Browser push subscriptions, so notifications reach users who are not on the page. */
export class NotificationPushSubscriptions1797710000000 implements MigrationInterface {
  name = 'NotificationPushSubscriptions1797710000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "notification_push_subscriptions" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "companyId" varchar(36),
        "userId" varchar(36) NOT NULL,
        "endpoint" text NOT NULL,
        "p256dh" varchar(255) NOT NULL,
        "auth" varchar(255) NOT NULL,
        "userAgent" varchar(255),
        "lastSuccessAt" TIMESTAMP WITH TIME ZONE,
        "failureCount" integer NOT NULL DEFAULT 0,
        "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        CONSTRAINT "PK_notification_push_subscriptions" PRIMARY KEY ("id")
      )`);
    await queryRunner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS "UQ_notification_push_subscriptions_endpoint" ON "notification_push_subscriptions" ("endpoint")`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_notification_push_subscriptions_company" ON "notification_push_subscriptions" ("companyId")`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_notification_push_subscriptions_user" ON "notification_push_subscriptions" ("userId")`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS "notification_push_subscriptions"`);
  }
}
