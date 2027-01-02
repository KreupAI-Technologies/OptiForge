import { MigrationInterface, QueryRunner } from 'typeorm';

/** Who asked a client to approve, who answered, and the signature on a handover. */
export class ClientApprovalAnswers1798380000000 implements MigrationInterface {
  name = 'ClientApprovalAnswers1798380000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "external_approvals"
         ADD "requestedById" character varying,
         ADD "answeredBy" character varying,
         ADD "answeredAt" TIMESTAMP`,
    );
    await queryRunner.query(`ALTER TABLE "handover_certificates" ADD "signature_data" text`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "handover_certificates" DROP COLUMN "signature_data"`);
    await queryRunner.query(
      `ALTER TABLE "external_approvals"
         DROP COLUMN "answeredAt", DROP COLUMN "answeredBy", DROP COLUMN "requestedById"`,
    );
  }
}
