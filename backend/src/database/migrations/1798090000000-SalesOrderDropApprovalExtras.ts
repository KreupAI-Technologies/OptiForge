import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Sales orders kept a "validations" checklist and approval-level fields
 * (approvalStatus, currentApprovalLevel, requiredApprovalLevels,
 * approvalHistory) in the attachments jsonb envelope. Only the legacy
 * PATCH :id/confirm read them, and nothing ever recorded an approval there:
 * confirm and approve are steps (POST sales/orders/:id/steps/:step) stamped
 * in confirmedAt/By and approvedAt/By. The stale keys are removed.
 */
export class SalesOrderDropApprovalExtras1798090000000 implements MigrationInterface {
  name = 'SalesOrderDropApprovalExtras1798090000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      UPDATE "sales_orders"
         SET "attachments" = "attachments" - 'validations' - 'approvalStatus'
             - 'currentApprovalLevel' - 'requiredApprovalLevels' - 'approvalHistory'
       WHERE jsonb_typeof("attachments") = 'object'
         AND ("attachments" ?| ARRAY['validations', 'approvalStatus', 'currentApprovalLevel',
                                     'requiredApprovalLevels', 'approvalHistory'])`);
  }

  public async down(): Promise<void> {
    // The removed keys were never read; nothing to restore.
  }
}
