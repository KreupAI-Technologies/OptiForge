import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * The boot seeder filled it_system_configs with 35 settings (company name,
 * currency, SMTP host, password length, session timeout, rate limits...)
 * that no code read: the IT admin System Settings page let admins change
 * them with no effect. The live equivalents are the company record, email
 * settings, password policy, session settings and server configuration.
 * The seeder is gone; this removes its rows and any per-company copies.
 * down() is a no-op: the rows held no value anything used.
 */
const UNREAD_KEYS = [
  'api.pagination_default_limit',
  'api.pagination_max_limit',
  'api.rate_limit_enabled',
  'api.rate_limit_requests',
  'company.address',
  'company.email',
  'company.gstin',
  'company.name',
  'company.pan',
  'company.phone',
  'email.from_address',
  'email.from_name',
  'email.smtp_host',
  'email.smtp_port',
  'email.smtp_secure',
  'fiscal.current_year',
  'fiscal.year_format',
  'fiscal.year_start',
  'notification.digest_frequency',
  'notification.email_enabled',
  'notification.push_enabled',
  'notification.sms_enabled',
  'regional.currency',
  'regional.currency_symbol',
  'regional.date_format',
  'regional.time_format',
  'regional.timezone',
  'security.lockout_duration',
  'security.max_login_attempts',
  'security.password_min_length',
  'security.password_require_number',
  'security.password_require_special',
  'security.password_require_uppercase',
  'security.session_timeout',
  'security.two_factor_enabled',
];

export class DropUnreadSystemConfigs1797970000000 implements MigrationInterface {
  name = 'DropUnreadSystemConfigs1797970000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DELETE FROM "it_scoped_settings" WHERE "key" = ANY($1)`, [
      UNREAD_KEYS,
    ]);
    await queryRunner.query(`DELETE FROM "it_system_configs" WHERE "key" = ANY($1)`, [UNREAD_KEYS]);
  }

  public async down(): Promise<void> {
    // Nothing to restore: these settings were never read.
  }
}
