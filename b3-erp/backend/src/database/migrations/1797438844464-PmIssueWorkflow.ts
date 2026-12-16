import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Project issues and risks get their lifecycle (GAP-23): assignment, status
 * changes, comments, links, escalation, root cause, resolution and closure,
 * all recorded in activity.
 */
export class PmIssueWorkflow1797438844464 implements MigrationInterface {
  name = 'PmIssueWorkflow1797438844464';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "pm_project_issues"
      ADD "created_by" character varying,
      ADD "root_cause" text,
      ADD "preventive_measures" text,
      ADD "resolution" text,
      ADD "lessons_learned" text,
      ADD "actual_cost" numeric(15,2),
      ADD "actual_days" integer,
      ADD "escalated_to" character varying,
      ADD "escalation_level" integer NOT NULL DEFAULT 0,
      ADD "closure_notes" text,
      ADD "closed_by" character varying,
      ADD "links" jsonb,
      ADD "activity" jsonb`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "pm_project_issues"
      DROP COLUMN "activity",
      DROP COLUMN "links",
      DROP COLUMN "closed_by",
      DROP COLUMN "closure_notes",
      DROP COLUMN "escalation_level",
      DROP COLUMN "escalated_to",
      DROP COLUMN "actual_days",
      DROP COLUMN "actual_cost",
      DROP COLUMN "lessons_learned",
      DROP COLUMN "resolution",
      DROP COLUMN "preventive_measures",
      DROP COLUMN "root_cause",
      DROP COLUMN "created_by"`);
  }
}
