import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * HR recruitment: job requisitions, candidates, interviews and offers.
 * Every table carries companyId; numbers are unique per company.
 */
export class HrRecruitment1797440000000 implements MigrationInterface {
  name = 'HrRecruitment1797440000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`CREATE TABLE "hr_job_requisitions" (
      "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
      "companyId" character varying,
      "requisitionNumber" character varying NOT NULL,
      "title" character varying NOT NULL,
      "departmentId" character varying,
      "departmentName" character varying,
      "designationId" character varying,
      "designationName" character varying,
      "employmentType" character varying NOT NULL DEFAULT 'Full Time',
      "location" character varying,
      "openings" integer NOT NULL DEFAULT 1,
      "filled" integer NOT NULL DEFAULT 0,
      "minSalary" numeric(15,2),
      "maxSalary" numeric(15,2),
      "minExperienceYears" integer,
      "description" text,
      "requirements" text,
      "priority" character varying NOT NULL DEFAULT 'Medium',
      "targetDate" date,
      "hiringManager" character varying,
      "status" character varying NOT NULL DEFAULT 'Draft',
      "requestedBy" character varying,
      "submittedAt" TIMESTAMP,
      "approvedBy" character varying,
      "approvedAt" TIMESTAMP,
      "rejectionReason" text,
      "closeReason" text,
      "closedAt" TIMESTAMP,
      "createdAt" TIMESTAMP NOT NULL DEFAULT now(),
      "updatedAt" TIMESTAMP NOT NULL DEFAULT now(),
      CONSTRAINT "PK_hr_job_requisitions" PRIMARY KEY ("id"),
      CONSTRAINT "CHK_hr_job_requisitions_filled" CHECK ("filled" >= 0 AND "openings" >= 1)
    )`);
    await queryRunner.query(
      `CREATE UNIQUE INDEX "UQ_hr_job_requisitions_company_number" ON "hr_job_requisitions" ("companyId", "requisitionNumber")`,
    );

    await queryRunner.query(`CREATE TABLE "hr_job_candidates" (
      "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
      "companyId" character varying,
      "candidateNumber" character varying NOT NULL,
      "requisitionId" character varying NOT NULL,
      "firstName" character varying NOT NULL,
      "lastName" character varying NOT NULL,
      "email" character varying NOT NULL,
      "phone" character varying,
      "source" character varying NOT NULL DEFAULT 'Direct',
      "referredBy" character varying,
      "currentCompany" character varying,
      "currentDesignation" character varying,
      "experienceYears" numeric(5,1),
      "currentSalary" numeric(15,2),
      "expectedSalary" numeric(15,2),
      "noticePeriodDays" integer,
      "location" character varying,
      "skills" text,
      "resumeAttachmentId" character varying,
      "resumeUrl" character varying,
      "stage" character varying NOT NULL DEFAULT 'Applied',
      "rating" integer,
      "notes" text,
      "rejectionReason" text,
      "employeeId" character varying,
      "employeeCode" character varying,
      "hiredAt" TIMESTAMP,
      "createdBy" character varying,
      "createdAt" TIMESTAMP NOT NULL DEFAULT now(),
      "updatedAt" TIMESTAMP NOT NULL DEFAULT now(),
      CONSTRAINT "PK_hr_job_candidates" PRIMARY KEY ("id")
    )`);
    await queryRunner.query(
      `CREATE UNIQUE INDEX "UQ_hr_job_candidates_company_number" ON "hr_job_candidates" ("companyId", "candidateNumber")`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_hr_job_candidates_requisition" ON "hr_job_candidates" ("requisitionId")`,
    );

    await queryRunner.query(`CREATE TABLE "hr_candidate_interviews" (
      "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
      "companyId" character varying,
      "candidateId" character varying NOT NULL,
      "requisitionId" character varying NOT NULL,
      "round" integer NOT NULL DEFAULT 1,
      "interviewType" character varying NOT NULL DEFAULT 'Technical',
      "scheduledAt" TIMESTAMP NOT NULL,
      "durationMinutes" integer NOT NULL DEFAULT 60,
      "mode" character varying NOT NULL DEFAULT 'In Person',
      "location" character varying,
      "interviewer" character varying NOT NULL,
      "status" character varying NOT NULL DEFAULT 'Scheduled',
      "rating" integer,
      "recommendation" character varying,
      "feedback" text,
      "completedAt" TIMESTAMP,
      "createdBy" character varying,
      "createdAt" TIMESTAMP NOT NULL DEFAULT now(),
      "updatedAt" TIMESTAMP NOT NULL DEFAULT now(),
      CONSTRAINT "PK_hr_candidate_interviews" PRIMARY KEY ("id")
    )`);
    await queryRunner.query(
      `CREATE INDEX "IDX_hr_candidate_interviews_candidate" ON "hr_candidate_interviews" ("candidateId")`,
    );

    await queryRunner.query(`CREATE TABLE "hr_job_offers" (
      "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
      "companyId" character varying,
      "offerNumber" character varying NOT NULL,
      "candidateId" character varying NOT NULL,
      "requisitionId" character varying NOT NULL,
      "positionTitle" character varying NOT NULL,
      "departmentId" character varying,
      "designationId" character varying,
      "employmentType" character varying NOT NULL DEFAULT 'Full Time',
      "annualCtc" numeric(15,2),
      "joiningBonus" numeric(15,2),
      "joiningDate" date NOT NULL,
      "expiryDate" date NOT NULL,
      "probationMonths" integer,
      "workLocation" character varying,
      "terms" text,
      "status" character varying NOT NULL DEFAULT 'Draft',
      "createdBy" character varying,
      "sentAt" TIMESTAMP,
      "sentBy" character varying,
      "respondedAt" TIMESTAMP,
      "declineReason" text,
      "withdrawReason" text,
      "createdAt" TIMESTAMP NOT NULL DEFAULT now(),
      "updatedAt" TIMESTAMP NOT NULL DEFAULT now(),
      CONSTRAINT "PK_hr_job_offers" PRIMARY KEY ("id")
    )`);
    await queryRunner.query(
      `CREATE UNIQUE INDEX "UQ_hr_job_offers_company_number" ON "hr_job_offers" ("companyId", "offerNumber")`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_hr_job_offers_candidate" ON "hr_job_offers" ("candidateId")`,
    );
    // At most one live offer per candidate.
    await queryRunner.query(
      `CREATE UNIQUE INDEX "UQ_hr_job_offers_live" ON "hr_job_offers" ("candidateId") WHERE "status" IN ('Draft', 'Sent', 'Accepted')`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE "hr_job_offers"`);
    await queryRunner.query(`DROP TABLE "hr_candidate_interviews"`);
    await queryRunner.query(`DROP TABLE "hr_job_candidates"`);
    await queryRunner.query(`DROP TABLE "hr_job_requisitions"`);
  }
}
