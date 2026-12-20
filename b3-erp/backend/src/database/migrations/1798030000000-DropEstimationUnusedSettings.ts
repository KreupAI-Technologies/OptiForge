import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Estimation markup settings (pricing applies estimation_markup_rules) and
 * workflow stage settings (estimates follow a fixed draft -> pending ->
 * approved/rejected flow) were stored and never read.
 */
export class DropEstimationUnusedSettings1798030000000 implements MigrationInterface {
  name = 'DropEstimationUnusedSettings1798030000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS "estimation_markup_settings"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "estimation_workflow_stage_settings"`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`CREATE TABLE "estimation_markup_settings" (
      "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
      "companyId" character varying NOT NULL,
      "category" character varying NOT NULL,
      "subcategory" character varying,
      "defaultMarkup" numeric(5,2) NOT NULL DEFAULT '0',
      "minMarkup" numeric(5,2) NOT NULL DEFAULT '0',
      "maxMarkup" numeric(5,2) NOT NULL DEFAULT '0',
      "costBasis" character varying NOT NULL DEFAULT 'full-cost',
      "approvalRequired" boolean NOT NULL DEFAULT false,
      "approvalThreshold" numeric(5,2) NOT NULL DEFAULT '0',
      "updatedBy" character varying,
      "status" character varying NOT NULL DEFAULT 'active',
      "createdAt" TIMESTAMP NOT NULL DEFAULT now(),
      "updatedAt" TIMESTAMP NOT NULL DEFAULT now(),
      CONSTRAINT "PK_b9a2b2f07a4ac2334d97bd3cb93" PRIMARY KEY ("id"))`);
    await queryRunner.query(`CREATE TABLE "estimation_workflow_stage_settings" (
      "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
      "companyId" character varying NOT NULL,
      "stageCode" character varying NOT NULL,
      "stageName" character varying NOT NULL,
      "stageOrder" integer NOT NULL DEFAULT 0,
      "description" text,
      "approverRole" character varying,
      "approvalRequired" boolean NOT NULL DEFAULT false,
      "autoAdvance" boolean NOT NULL DEFAULT false,
      "notifyOnEntry" boolean NOT NULL DEFAULT false,
      "notifyOnApproval" boolean NOT NULL DEFAULT false,
      "maxDaysInStage" integer NOT NULL DEFAULT 0,
      "escalationEnabled" boolean NOT NULL DEFAULT false,
      "escalationDays" integer NOT NULL DEFAULT 0,
      "escalateTo" character varying,
      "allowReject" boolean NOT NULL DEFAULT false,
      "allowRevision" boolean NOT NULL DEFAULT false,
      "status" character varying NOT NULL DEFAULT 'active',
      "createdAt" TIMESTAMP NOT NULL DEFAULT now(),
      "updatedAt" TIMESTAMP NOT NULL DEFAULT now(),
      CONSTRAINT "PK_bbd01b3bd6505951f7b2b73eaa0" PRIMARY KEY ("id"))`);
  }
}
