import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * it_two_factor_settings and it_two_factor_enrollments were a second
 * two-factor store: sign-in never read them, so the admin screen showed
 * everyone "Not enrolled", its reset did not reset and the backup codes it
 * generated did not work. Two-factor lives on it_users (secret + recovery
 * codes); the company rule is the password policy "MFA required".
 */
export class DropTwoFactorCopies1797920000000 implements MigrationInterface {
  name = 'DropTwoFactorCopies1797920000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS "it_two_factor_enrollments"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "it_two_factor_settings"`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`CREATE TABLE it_two_factor_enrollments (
          id uuid DEFAULT uuid_generate_v4() NOT NULL,
          "companyId" character varying,
          "userId" character varying NOT NULL,
          "userName" character varying,
          "userEmail" character varying,
          department character varying,
          role character varying,
          method character varying DEFAULT 'Not Set'::character varying NOT NULL,
          enrolled boolean DEFAULT false NOT NULL,
          "backupCodes" jsonb,
          "lastVerifiedAt" timestamp without time zone,
          "lastReminderAt" timestamp without time zone,
          "createdAt" timestamp without time zone DEFAULT now() NOT NULL,
          "updatedAt" timestamp without time zone DEFAULT now() NOT NULL
      )`);
    await queryRunner.query(`CREATE TABLE it_two_factor_settings (
          id uuid DEFAULT uuid_generate_v4() NOT NULL,
          "companyId" character varying,
          enabled boolean DEFAULT true NOT NULL,
          required boolean DEFAULT false NOT NULL,
          "allowedMethods" jsonb,
          "gracePeriodDays" integer DEFAULT 30 NOT NULL,
          config jsonb,
          "createdAt" timestamp without time zone DEFAULT now() NOT NULL,
          "updatedAt" timestamp without time zone DEFAULT now() NOT NULL
      )`);
    await queryRunner.query(`ALTER TABLE ONLY it_two_factor_enrollments
          ADD CONSTRAINT "PK_648dcff6cc0ee5aadeec0de7802" PRIMARY KEY (id)`);
    await queryRunner.query(`ALTER TABLE ONLY it_two_factor_settings
          ADD CONSTRAINT "PK_85eab6a8edbd64eccc435e255f8" PRIMARY KEY (id)`);
    await queryRunner.query(
      `CREATE INDEX "IDX_6d7ab1aa2002ec6bbf3178437f" ON it_two_factor_settings USING btree ("companyId")`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_7ebc6cf5105abc7749f15d16f6" ON it_two_factor_enrollments USING btree ("userId")`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_e0a744f3a7a38abb5f05e17cae" ON it_two_factor_enrollments USING btree ("companyId")`,
    );
  }
}
