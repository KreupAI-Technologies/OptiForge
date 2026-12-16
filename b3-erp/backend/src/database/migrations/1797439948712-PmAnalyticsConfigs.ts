import { MigrationInterface, QueryRunner } from 'typeorm';

/** Saved project-analytics views, KPI targets, alert thresholds and email schedules (GAP-23). */
export class PmAnalyticsConfigs1797439948712 implements MigrationInterface {
  name = 'PmAnalyticsConfigs1797439948712';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`CREATE TABLE "pm_analytics_configs" (
      "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
      "company_id" character varying(36),
      "kind" character varying(20) NOT NULL,
      "name" character varying(200) NOT NULL,
      "config" jsonb,
      "recipients" jsonb,
      "frequency" character varying(20),
      "next_run_at" TIMESTAMP,
      "last_run_at" TIMESTAMP,
      "is_active" boolean NOT NULL DEFAULT true,
      "created_by" character varying,
      "created_at" TIMESTAMP NOT NULL DEFAULT now(),
      "updated_at" TIMESTAMP NOT NULL DEFAULT now(),
      CONSTRAINT "PK_pm_analytics_configs" PRIMARY KEY ("id"))`);
    await queryRunner.query(
      `CREATE INDEX "IDX_pm_analytics_configs_company_kind" ON "pm_analytics_configs" ("company_id", "kind")`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE "pm_analytics_configs"`);
  }
}
