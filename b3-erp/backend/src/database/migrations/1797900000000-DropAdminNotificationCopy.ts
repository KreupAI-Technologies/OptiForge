import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * it_notifications and it_notification_preferences were a second in-app
 * notification store (IT-admin routes) that nothing wrote and no screen
 * read. The bell, push and email use the "notifications" table and
 * notification_user_preferences. The enum types are kept so down() can
 * recreate the tables.
 */
export class DropAdminNotificationCopy1797900000000 implements MigrationInterface {
  name = 'DropAdminNotificationCopy1797900000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS "it_notifications"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "it_notification_preferences"`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`CREATE TABLE it_notification_preferences (
          id uuid DEFAULT uuid_generate_v4() NOT NULL,
          "userId" character varying NOT NULL,
          category character varying(50) NOT NULL,
          enabled boolean DEFAULT true NOT NULL,
          "enabledChannels" it_notification_preferences_enabledchannels_enum[] DEFAULT '{In-App}'::it_notification_preferences_enabledchannels_enum[] NOT NULL,
          frequency it_notification_preferences_frequency_enum DEFAULT 'Realtime'::it_notification_preferences_frequency_enum NOT NULL,
          "emailEnabled" boolean DEFAULT false NOT NULL,
          "smsEnabled" boolean DEFAULT false NOT NULL,
          "pushEnabled" boolean DEFAULT true NOT NULL,
          "inAppEnabled" boolean DEFAULT true NOT NULL,
          "quietHours" jsonb,
          "mutedTypes" text,
          "priorityFilter" text,
          "soundEnabled" boolean DEFAULT true NOT NULL,
          "vibrationEnabled" boolean DEFAULT true NOT NULL,
          "desktopNotifications" boolean DEFAULT true NOT NULL,
          "mobileNotifications" boolean DEFAULT true NOT NULL,
          "customSound" text,
          filters jsonb,
          "digestSettings" jsonb,
          metadata jsonb,
          "createdBy" character varying(100),
          "updatedBy" character varying(100),
          "createdAt" timestamp without time zone DEFAULT now() NOT NULL,
          "updatedAt" timestamp without time zone DEFAULT now() NOT NULL
      )`);
    await queryRunner.query(`CREATE TABLE it_notifications (
          id uuid DEFAULT uuid_generate_v4() NOT NULL,
          "userId" uuid NOT NULL,
          type it_notifications_type_enum DEFAULT 'Info'::it_notifications_type_enum NOT NULL,
          priority it_notifications_priority_enum DEFAULT 'Medium'::it_notifications_priority_enum NOT NULL,
          status it_notifications_status_enum DEFAULT 'Unread'::it_notifications_status_enum NOT NULL,
          title character varying(200) NOT NULL,
          message text NOT NULL,
          category character varying(50),
          module character varying(50),
          "relatedEntityType" character varying(100),
          "relatedEntityId" character varying(100),
          "actionUrl" character varying(500),
          "actionLabel" character varying(100),
          "iconUrl" character varying(100),
          "imageUrl" character varying(100),
          channels it_notifications_channels_enum[] DEFAULT '{In-App}'::it_notifications_channels_enum[] NOT NULL,
          "scheduledFor" timestamp without time zone,
          "sentAt" timestamp without time zone,
          "readAt" timestamp without time zone,
          "archivedAt" timestamp without time zone,
          "expiresAt" timestamp without time zone,
          "isRead" boolean DEFAULT false NOT NULL,
          "isArchived" boolean DEFAULT false NOT NULL,
          "isPinned" boolean DEFAULT false NOT NULL,
          "requiresAcknowledgment" boolean DEFAULT false NOT NULL,
          "acknowledgedAt" timestamp without time zone,
          data jsonb,
          metadata jsonb,
          "createdBy" character varying(100),
          "updatedBy" character varying(100),
          "createdAt" timestamp without time zone DEFAULT now() NOT NULL,
          "updatedAt" timestamp without time zone DEFAULT now() NOT NULL,
          "companyId" character varying(36)
      )`);
    await queryRunner.query(`ALTER TABLE ONLY it_notifications
          ADD CONSTRAINT "PK_57f795029186dbf009b7b40e1eb" PRIMARY KEY (id)`);
    await queryRunner.query(`ALTER TABLE ONLY it_notification_preferences
          ADD CONSTRAINT "PK_8e0425acc35ecfd9d8482e5b8ed" PRIMARY KEY (id)`);
    await queryRunner.query(
      `CREATE INDEX "IDX_021af4ed59b19c83d3aac2b191" ON it_notifications USING btree ("companyId")`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_94e41c72f3ad317a7afba23727" ON it_notifications USING btree ("createdAt")`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_a5f4932d609e61cd936c39ae49" ON it_notifications USING btree (priority)`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_abdb792f3942384b5acbbb205b" ON it_notifications USING btree (type)`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_b26ffc7b5c214d27d6f45f4ff6" ON it_notifications USING btree ("userId")`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_b8890c83a9617a0d391e9f84d5" ON it_notifications USING btree (status)`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "IDX_df7f0734af2a26c301c62ddb41" ON it_notification_preferences USING btree ("userId", category)`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_f2a3dabc767e89ad09106d4835" ON it_notification_preferences USING btree ("userId")`,
    );
    await queryRunner.query(`ALTER TABLE ONLY it_notifications
          ADD CONSTRAINT "FK_b26ffc7b5c214d27d6f45f4ff68" FOREIGN KEY ("userId") REFERENCES it_users(id) ON DELETE CASCADE`);
  }
}
