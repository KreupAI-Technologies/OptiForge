import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * GAP-23 Projects documents: document approval requests carry who raised them
 * (separation of duties), which document they are for and who decided them;
 * project documents link to their stored file (attachments module) and keep a
 * folder and access permissions.
 */
export class PmDocumentApprovalFlow1797437135986 implements MigrationInterface {
  name = 'PmDocumentApprovalFlow1797437135986';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "pm_document_approvals"
      ADD COLUMN IF NOT EXISTS "document_id" character varying,
      ADD COLUMN IF NOT EXISTS "requested_by" character varying,
      ADD COLUMN IF NOT EXISTS "decided_by" character varying,
      ADD COLUMN IF NOT EXISTS "decided_at" TIMESTAMP,
      ADD COLUMN IF NOT EXISTS "last_reminder_at" TIMESTAMP`);
    await queryRunner.query(`ALTER TABLE "pm_documents"
      ADD COLUMN IF NOT EXISTS "attachment_id" character varying,
      ADD COLUMN IF NOT EXISTS "folder" character varying,
      ADD COLUMN IF NOT EXISTS "permissions" jsonb`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "pm_documents"
      DROP COLUMN IF EXISTS "permissions", DROP COLUMN IF EXISTS "folder", DROP COLUMN IF EXISTS "attachment_id"`);
    await queryRunner.query(`ALTER TABLE "pm_document_approvals"
      DROP COLUMN IF EXISTS "last_reminder_at", DROP COLUMN IF EXISTS "decided_at",
      DROP COLUMN IF EXISTS "decided_by", DROP COLUMN IF EXISTS "requested_by", DROP COLUMN IF EXISTS "document_id"`);
  }
}
