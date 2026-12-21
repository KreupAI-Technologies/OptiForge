import { MigrationInterface, QueryRunner } from 'typeorm';

/** Notes and lifecycle trail on ITIL changes, problems and incidents. */
export class SupportItilNotes1797513000000 implements MigrationInterface {
  name = 'SupportItilNotes1797513000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`CREATE TABLE IF NOT EXISTS "support_itil_notes" (
      "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
      "companyId" character varying NOT NULL,
      "recordType" character varying(20) NOT NULL,
      "recordId" uuid NOT NULL,
      "kind" character varying(40) NOT NULL DEFAULT 'comment',
      "content" text NOT NULL,
      "author" character varying,
      "createdAt" TIMESTAMP NOT NULL DEFAULT now(),
      CONSTRAINT "PK_support_itil_notes" PRIMARY KEY ("id")
    )`);
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_support_itil_notes_company_record" ON "support_itil_notes" ("companyId", "recordType", "recordId")`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS "support_itil_notes"`);
  }
}
