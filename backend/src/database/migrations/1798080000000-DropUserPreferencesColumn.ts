import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * it_users.preferences was written once by the admin seeder and read by
 * nothing: personal settings live in scoped settings (preferences.*, per
 * user), notification choices in notification_user_preferences.
 */
export class DropUserPreferencesColumn1798080000000 implements MigrationInterface {
  name = 'DropUserPreferencesColumn1798080000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "it_users" DROP COLUMN IF EXISTS "preferences"`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "it_users" ADD COLUMN IF NOT EXISTS "preferences" jsonb`);
  }
}
