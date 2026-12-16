import { MigrationInterface, QueryRunner } from 'typeorm';

/** CRM: customer and lead information requests with their answer workflow. */
export class CrmInformationRequests1797437300000 implements MigrationInterface {
  name = 'CrmInformationRequests1797437300000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`CREATE TABLE "crm_information_requests" (
      "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
      "companyId" character varying,
      "requestNumber" character varying NOT NULL,
      "subject" character varying NOT NULL,
      "description" text,
      "requestType" character varying NOT NULL DEFAULT 'product_info',
      "channel" character varying NOT NULL DEFAULT 'email',
      "priority" character varying NOT NULL DEFAULT 'medium',
      "status" character varying NOT NULL DEFAULT 'new',
      "customerId" character varying,
      "customerName" character varying,
      "leadId" character varying,
      "leadName" character varying,
      "contactName" character varying,
      "contactEmail" character varying,
      "contactPhone" character varying,
      "assignedTo" character varying,
      "dueDate" date,
      "response" text,
      "respondedAt" TIMESTAMP,
      "respondedBy" character varying,
      "closedAt" TIMESTAMP,
      "closedBy" character varying,
      "cancelReason" text,
      "history" jsonb NOT NULL DEFAULT '[]',
      "createdBy" character varying,
      "createdAt" TIMESTAMP NOT NULL DEFAULT now(),
      "updatedAt" TIMESTAMP NOT NULL DEFAULT now(),
      CONSTRAINT "PK_crm_information_requests" PRIMARY KEY ("id")
    )`);
    await queryRunner.query(
      `CREATE UNIQUE INDEX "UQ_crm_information_requests_company_number" ON "crm_information_requests" ("companyId", "requestNumber")`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_crm_information_requests_customer" ON "crm_information_requests" ("customerId")`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE "crm_information_requests"`);
  }
}
