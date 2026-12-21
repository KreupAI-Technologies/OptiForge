import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * user_preferences (theme/density/sidebar per user, behind GET/PUT
 * /user/preferences) had no caller: the app keeps those in the browser and
 * personal settings in it_scoped_settings (preferences.*). it_scheduled_jobs
 * was never read: the scheduler screens list the registered cron jobs and
 * their runs (scheduled_job_runs).
 */
export class DropUnusedPreferenceAndJobTables1797980000000 implements MigrationInterface {
  name = 'DropUnusedPreferenceAndJobTables1797980000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS "user_preferences"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "it_scheduled_jobs"`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`CREATE TABLE it_scheduled_jobs (
          id uuid DEFAULT uuid_generate_v4() NOT NULL,
          "companyId" character varying,
          name character varying(200) NOT NULL,
          description text,
          type character varying(100) DEFAULT 'Custom'::character varying NOT NULL,
          schedule character varying(200),
          "cronExpression" character varying(100),
          status character varying(50) DEFAULT 'Active'::character varying NOT NULL,
          "lastRun" character varying(50),
          "lastRunStatus" character varying(50),
          "nextRun" character varying(50),
          duration character varying(50),
          "successRate" numeric DEFAULT '0'::numeric NOT NULL,
          "totalRuns" integer DEFAULT 0 NOT NULL,
          "failedRuns" integer DEFAULT 0 NOT NULL,
          enabled boolean DEFAULT true NOT NULL,
          priority character varying(50) DEFAULT 'Medium'::character varying NOT NULL,
          "createdBy" character varying(150),
          "createdAt" timestamp without time zone DEFAULT now() NOT NULL,
          "updatedAt" timestamp without time zone DEFAULT now() NOT NULL,
          CONSTRAINT "PK_cab95e127dfd802e98903b52552" PRIMARY KEY (id)
        )`);
    await queryRunner.query(
      `CREATE INDEX "IDX_aeb8ad07b980f6aa53673c4036" ON it_scheduled_jobs USING btree ("companyId")`,
    );
    await queryRunner.query(`CREATE TABLE user_preferences (
          id uuid DEFAULT uuid_generate_v4() NOT NULL,
          "userId" uuid NOT NULL,
          theme character varying DEFAULT 'light'::character varying NOT NULL,
          density character varying DEFAULT 'relaxed'::character varying NOT NULL,
          "sidebarOpen" boolean DEFAULT true NOT NULL,
          "createdAt" timestamp without time zone DEFAULT now() NOT NULL,
          "updatedAt" timestamp without time zone DEFAULT now() NOT NULL,
          CONSTRAINT "PK_e8cfb5b31af61cd363a6b6d7c25" PRIMARY KEY (id),
          CONSTRAINT "REL_b6202d1cacc63a0b9c8dac2abd" UNIQUE ("userId"),
          CONSTRAINT "FK_b6202d1cacc63a0b9c8dac2abd4" FOREIGN KEY ("userId") REFERENCES it_users(id)
        )`);
  }
}
