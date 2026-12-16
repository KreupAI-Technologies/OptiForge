import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Quality NCR workflow (GAP-23): NCRs move through review, containment, root
 * cause, disposition and CAPA stages before verification and closure, so the
 * status enum gains those stages. 'in-progress' stays for older rows.
 *
 * Postgres cannot drop enum values, so down() leaves the extra values in place
 * after moving rows that use them back to 'in-progress'.
 */
export class QualityNcrWorkflow1797441000000 implements MigrationInterface {
  name = 'QualityNcrWorkflow1797441000000';

  private readonly stages = [
    'under_review',
    'containment',
    'root_cause',
    'disposition',
    'capa_required',
    'capa_in_progress',
    'verification',
    'rejected',
  ];

  public async up(queryRunner: QueryRunner): Promise<void> {
    for (const stage of this.stages) {
      await queryRunner.query(
        `ALTER TYPE "public"."ncrs_status_enum" ADD VALUE IF NOT EXISTS '${stage}'`,
      );
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    const list = this.stages.map((s) => `'${s}'`).join(', ');
    await queryRunner.query(
      `UPDATE "ncrs" SET "status" = 'in-progress' WHERE "status"::text IN (${list})`,
    );
  }
}
