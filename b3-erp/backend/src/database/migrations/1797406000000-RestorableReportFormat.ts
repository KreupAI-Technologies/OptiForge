import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * PostgreSQL 16 parses `format json` in a column list as the SQL/JSON FORMAT
 * clause, and pg_dump 16 writes the column unquoted, so a dump of this
 * database could not be restored. jsonb has no such clause.
 */
export class RestorableReportFormat1797406000000 implements MigrationInterface {
  name = 'RestorableReportFormat1797406000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "support_report_templates" ALTER COLUMN "format" TYPE jsonb USING "format"::jsonb`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "support_report_templates" ALTER COLUMN "format" TYPE json USING "format"::json`,
    );
  }
}
