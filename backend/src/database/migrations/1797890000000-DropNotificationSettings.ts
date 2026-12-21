import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * it_notification_settings held per-category channel switches that no
 * sender read. Notification routing is the notification rules; delivery is
 * reported from what was really sent (GET it-admin/notification-delivery).
 */
export class DropNotificationSettings1797890000000 implements MigrationInterface {
  name = 'DropNotificationSettings1797890000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS "it_notification_settings"`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TABLE "it_notification_settings" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "companyId" character varying, "category" character varying(100) NOT NULL DEFAULT 'general', "name" character varying(200) NOT NULL, "description" text, "channels" jsonb, "priority" character varying(50) NOT NULL DEFAULT 'medium', "roles" text, "createdAt" TIMESTAMP NOT NULL DEFAULT now(), "updatedAt" TIMESTAMP NOT NULL DEFAULT now(), CONSTRAINT "PK_80d413bba6d4f28a57643470e81" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_b0338dd26c1faa1bd798dfc9c5" ON "it_notification_settings" ("companyId")`,
    );
  }
}
