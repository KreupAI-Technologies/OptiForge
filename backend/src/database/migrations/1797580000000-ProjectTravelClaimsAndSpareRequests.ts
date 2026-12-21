import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Project field work: a travel claim is an HR expense claim with a project,
 * and an emergency spare request is its own record (they were faked: fixed
 * ids, nothing stored).
 */
export class ProjectTravelClaimsAndSpareRequests1797580000000 implements MigrationInterface {
  name = 'ProjectTravelClaimsAndSpareRequests1797580000000';

  public async up(q: QueryRunner): Promise<void> {
    await q.query(`ALTER TABLE "hr_expense_claims" ADD "projectId" character varying(36)`);
    await q.query(
      `CREATE INDEX "IDX_hr_expense_claims_projectId" ON "hr_expense_claims" ("projectId")`,
    );
    await q.query(`CREATE TABLE "project_spare_requests" (
      "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
      "companyId" character varying(36),
      "requestNumber" character varying(30) NOT NULL,
      "projectId" character varying(36) NOT NULL,
      "itemId" character varying(36),
      "partCode" character varying(100) NOT NULL,
      "partName" character varying(255),
      "quantity" numeric(15,3) NOT NULL,
      "uom" character varying(20),
      "urgency" character varying(20) NOT NULL DEFAULT 'High',
      "reason" text,
      "status" character varying(20) NOT NULL DEFAULT 'Pending Approval',
      "requestedBy" character varying(100),
      "approvedBy" character varying(100),
      "decidedAt" TIMESTAMP WITH TIME ZONE,
      "rejectionReason" text,
      "purchaseRequisitionId" character varying(36),
      "purchaseRequisitionNumber" character varying(50),
      "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
      "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
      CONSTRAINT "PK_project_spare_requests" PRIMARY KEY ("id"))`);
    await q.query(
      `CREATE INDEX "IDX_project_spare_requests_company_project" ON "project_spare_requests" ("companyId", "projectId")`,
    );
  }

  public async down(q: QueryRunner): Promise<void> {
    await q.query(`DROP TABLE "project_spare_requests"`);
    await q.query(`DROP INDEX "IDX_hr_expense_claims_projectId"`);
    await q.query(`ALTER TABLE "hr_expense_claims" DROP COLUMN "projectId"`);
  }
}
