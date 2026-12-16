import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Vendor contract lifecycle (GAP-23): every submit, approval, amendment,
 * renewal, termination and expiry is recorded on the contract, and the
 * termination reason has its own column.
 */
export class VendorContractLifecycle1797439078098 implements MigrationInterface {
  name = 'VendorContractLifecycle1797439078098';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "vendor_contracts"
      ADD "lifecycleHistory" json,
      ADD "terminationReason" text,
      ADD "department" character varying(100)`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "vendor_contracts"
      DROP COLUMN "department",
      DROP COLUMN "terminationReason",
      DROP COLUMN "lifecycleHistory"`);
  }
}
