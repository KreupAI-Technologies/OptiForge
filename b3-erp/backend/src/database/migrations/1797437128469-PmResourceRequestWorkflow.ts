import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Resource requests become a workflow: a pending request is approved (by
 * someone other than the requester), which assigns a named resource and
 * creates a resource allocation, or rejected with a reason. Allocations carry
 * their project and status so overlapping bookings of one resource can be
 * detected, and the overlaps a planner accepted are remembered.
 */
export class PmResourceRequestWorkflow1797437128469 implements MigrationInterface {
  name = 'PmResourceRequestWorkflow1797437128469';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "pm_resource_requests"
      ADD "role" character varying,
      ADD "project_name" character varying,
      ADD "resource_id" character varying,
      ADD "resource_name" character varying,
      ADD "allocation_id" character varying,
      ADD "approved_by" character varying,
      ADD "approved_at" TIMESTAMP,
      ADD "rejected_by" character varying,
      ADD "rejected_at" TIMESTAMP,
      ADD "rejection_reason" text`);
    await queryRunner.query(`ALTER TABLE "pm_resource_allocations"
      ADD "project_id" character varying,
      ADD "project_name" character varying,
      ADD "status" character varying NOT NULL DEFAULT 'active',
      ADD "request_id" character varying,
      ADD "acknowledged_overlaps" text,
      ADD "hourly_rate" numeric(10,2) NOT NULL DEFAULT '0'`);
    await queryRunner.query(
      `CREATE INDEX "IDX_pm_resource_allocations_company_resource" ON "pm_resource_allocations" ("company_id", "resource_name")`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_pm_resource_requests_company_status" ON "pm_resource_requests" ("company_id", "status")`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX "IDX_pm_resource_requests_company_status"`);
    await queryRunner.query(`DROP INDEX "IDX_pm_resource_allocations_company_resource"`);
    await queryRunner.query(`ALTER TABLE "pm_resource_allocations"
      DROP COLUMN "hourly_rate",
      DROP COLUMN "acknowledged_overlaps",
      DROP COLUMN "request_id",
      DROP COLUMN "status",
      DROP COLUMN "project_name",
      DROP COLUMN "project_id"`);
    await queryRunner.query(`ALTER TABLE "pm_resource_requests"
      DROP COLUMN "rejection_reason",
      DROP COLUMN "rejected_at",
      DROP COLUMN "rejected_by",
      DROP COLUMN "approved_at",
      DROP COLUMN "approved_by",
      DROP COLUMN "allocation_id",
      DROP COLUMN "resource_name",
      DROP COLUMN "resource_id",
      DROP COLUMN "project_name",
      DROP COLUMN "role"`);
  }
}
