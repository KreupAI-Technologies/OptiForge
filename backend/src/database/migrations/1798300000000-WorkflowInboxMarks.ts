import { MigrationInterface, QueryRunner } from 'typeorm';

/** Read, flagged and snoozed marks each user puts on the items of the workflow inbox. */
export class WorkflowInboxMarks1798300000000 implements MigrationInterface {
  name = 'WorkflowInboxMarks1798300000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`CREATE TABLE "workflow_inbox_marks" (
      "companyId" character varying(36),
      "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
      "userId" character varying(36) NOT NULL,
      "itemKey" character varying(60) NOT NULL,
      "readAt" TIMESTAMP WITH TIME ZONE,
      "flaggedAt" TIMESTAMP WITH TIME ZONE,
      "snoozedUntil" TIMESTAMP WITH TIME ZONE,
      "createdAt" TIMESTAMP NOT NULL DEFAULT now(),
      "updatedAt" TIMESTAMP NOT NULL DEFAULT now(),
      CONSTRAINT "PK_workflow_inbox_marks" PRIMARY KEY ("id"),
      CONSTRAINT "UQ_workflow_inbox_marks_user_item" UNIQUE ("userId", "itemKey")
    )`);
    await queryRunner.query(
      `CREATE INDEX "IDX_workflow_inbox_marks_company" ON "workflow_inbox_marks" ("companyId")`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE "workflow_inbox_marks"`);
  }
}
