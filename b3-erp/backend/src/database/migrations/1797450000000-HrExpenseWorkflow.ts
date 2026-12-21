import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * HR expense claims, travel requests and travel advances get an approval
 * workflow: who raised each one is recorded so that person can't approve it,
 * and an advance points at the travel request it is for.
 */
export class HrExpenseWorkflow1797450000000 implements MigrationInterface {
  name = 'HrExpenseWorkflow1797450000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    for (const t of ['hr_expense_claims', 'hr_travel_requests', 'hr_travel_advances']) {
      await queryRunner.query(
        `ALTER TABLE "${t}" ADD COLUMN IF NOT EXISTS "createdBy" character varying`,
      );
    }
    await queryRunner.query(
      `ALTER TABLE "hr_travel_advances" ADD COLUMN IF NOT EXISTS "travelRequestId" character varying`,
    );
    await queryRunner.query(
      `ALTER TABLE "hr_travel_advances" ADD COLUMN IF NOT EXISTS "rejectionReason" text`,
    );
    await queryRunner.query(
      `ALTER TABLE "hr_travel_advances" ADD COLUMN IF NOT EXISTS "paymentReference" character varying`,
    );
    await queryRunner.query(
      `ALTER TABLE "hr_travel_requests" ADD COLUMN IF NOT EXISTS "employeeId" character varying`,
    );
    await queryRunner.query(
      `ALTER TABLE "hr_expense_claims" ADD COLUMN IF NOT EXISTS "employeeId" character varying`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "hr_expense_claims" DROP COLUMN IF EXISTS "employeeId"`);
    await queryRunner.query(`ALTER TABLE "hr_travel_requests" DROP COLUMN IF EXISTS "employeeId"`);
    for (const c of ['paymentReference', 'rejectionReason', 'travelRequestId']) {
      await queryRunner.query(`ALTER TABLE "hr_travel_advances" DROP COLUMN IF EXISTS "${c}"`);
    }
    for (const t of ['hr_travel_advances', 'hr_travel_requests', 'hr_expense_claims']) {
      await queryRunner.query(`ALTER TABLE "${t}" DROP COLUMN IF EXISTS "createdBy"`);
    }
  }
}
