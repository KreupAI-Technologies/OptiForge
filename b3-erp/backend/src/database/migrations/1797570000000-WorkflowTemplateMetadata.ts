import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Approval workflow templates (/api/workflow/templates) used to live in process
 * memory. They are now rows of workflow_config_templates; this column holds the
 * template fields that have no column of their own (approval type, code,
 * version, SLA and notification settings, the built-in template key).
 */
export class WorkflowTemplateMetadata1797570000000 implements MigrationInterface {
  name = 'WorkflowTemplateMetadata1797570000000';

  public async up(q: QueryRunner): Promise<void> {
    await q.query(`ALTER TABLE "workflow_config_templates" ADD "metadata" jsonb`);
  }

  public async down(q: QueryRunner): Promise<void> {
    await q.query(`ALTER TABLE "workflow_config_templates" DROP COLUMN "metadata"`);
  }
}
