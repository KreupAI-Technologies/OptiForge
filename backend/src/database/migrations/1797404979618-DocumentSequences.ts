import { MigrationInterface, QueryRunner } from 'typeorm';

/** Per-company document number counters (common/numbering/document-sequence.ts). */
export class DocumentSequences1797404979618 implements MigrationInterface {
  name = 'DocumentSequences1797404979618';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TABLE IF NOT EXISTS "document_sequences" ("companyId" character varying(64) NOT NULL DEFAULT '', "series" character varying(255) NOT NULL, "lastValue" bigint NOT NULL, "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_b1d7e9ae05e1ed490ec95676865" PRIMARY KEY ("companyId", "series"))`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS "document_sequences"`);
  }
}
