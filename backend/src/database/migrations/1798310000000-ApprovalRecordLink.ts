import { MigrationInterface, QueryRunner } from 'typeorm';

/** The business record an approval decides on, so that the decision can be applied to it. */
export class ApprovalRecordLink1798310000000 implements MigrationInterface {
  name = 'ApprovalRecordLink1798310000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "workflow_approvals" ADD "recordType" character varying(60)`,
    );
    await queryRunner.query(
      `ALTER TABLE "workflow_approvals" ADD "recordId" character varying(100)`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_workflow_approvals_record" ON "workflow_approvals" ("companyId", "recordType", "recordId")`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX "IDX_workflow_approvals_record"`);
    await queryRunner.query(`ALTER TABLE "workflow_approvals" DROP COLUMN "recordId"`);
    await queryRunner.query(`ALTER TABLE "workflow_approvals" DROP COLUMN "recordType"`);
  }
}
