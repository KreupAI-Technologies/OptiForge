import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * CPQ settings kept 13 switches nothing read (manual pricing, list-price
 * display, configuration rules, proposal view tracking, e-signature, CRM/ERP
 * sync, notification toggles) and four tables no screen or rule used: user
 * permissions, approval workflows, approval requests (quotes use
 * cpq_approval_items) and notification settings.
 */
const UNUSED_COLUMNS: Array<[string, string]> = [
  ['allowManualPricing', 'boolean NOT NULL DEFAULT false'],
  ['showListPrice', 'boolean NOT NULL DEFAULT true'],
  ['showDiscountOnQuote', 'boolean NOT NULL DEFAULT true'],
  ['enforceConfigurationRules', 'boolean NOT NULL DEFAULT true'],
  ['allowPartialConfiguration', 'boolean NOT NULL DEFAULT true'],
  ['requireConfigurationApproval', 'boolean NOT NULL DEFAULT false'],
  ['trackProposalViews', 'boolean NOT NULL DEFAULT true'],
  ['enableESignature', 'boolean NOT NULL DEFAULT false'],
  ['eSignatureProvider', 'character varying'],
  ['crmIntegration', 'json'],
  ['erpIntegration', 'json'],
  ['notifications', 'json'],
  ['expirationReminderDays', 'integer NOT NULL DEFAULT 7'],
];

const TABLES = [
  'cpq_user_permissions',
  'cpq_approval_workflows',
  'cpq_approval_requests',
  'cpq_notification_settings',
];

export class TrimCpqSettings1798040000000 implements MigrationInterface {
  name = 'TrimCpqSettings1798040000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    for (const [column] of UNUSED_COLUMNS) {
      await queryRunner.query(`ALTER TABLE "cpq_settings" DROP COLUMN "${column}"`);
    }
    for (const table of TABLES) {
      await queryRunner.query(`DROP TABLE IF EXISTS "${table}"`);
    }
    await queryRunner.query(`DROP TYPE IF EXISTS "cpq_approval_requests_entitytype_enum"`);
    await queryRunner.query(`DROP TYPE IF EXISTS "cpq_approval_requests_status_enum"`);
    await queryRunner.query(`DROP TYPE IF EXISTS "cpq_approval_workflows_workflowtype_enum"`);
    await queryRunner.query(
      `DROP TYPE IF EXISTS "cpq_notification_settings_notificationtype_enum"`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TYPE "cpq_approval_requests_entitytype_enum" AS ENUM('quote', 'discount', 'proposal', 'contract')`,
    );
    await queryRunner.query(
      `CREATE TYPE "cpq_approval_requests_status_enum" AS ENUM('pending', 'approved', 'rejected', 'cancelled', 'escalated')`,
    );
    await queryRunner.query(
      `CREATE TYPE "cpq_approval_workflows_workflowtype_enum" AS ENUM('quote', 'discount', 'proposal', 'contract')`,
    );
    await queryRunner.query(
      `CREATE TYPE "cpq_notification_settings_notificationtype_enum" AS ENUM('quote_created', 'quote_approved', 'quote_rejected', 'quote_expiring', 'approval_required', 'discount_approved', 'proposal_viewed', 'contract_signed', 'contract_expiring')`,
    );
    await queryRunner.query(`CREATE TABLE cpq_approval_requests (
    id uuid DEFAULT uuid_generate_v4() NOT NULL,
    "companyId" character varying NOT NULL,
    "workflowId" character varying NOT NULL,
    "entityType" cpq_approval_requests_entitytype_enum NOT NULL,
    "entityId" character varying NOT NULL,
    "entityNumber" character varying,
    status cpq_approval_requests_status_enum DEFAULT 'pending'::cpq_approval_requests_status_enum NOT NULL,
    "currentStep" integer DEFAULT 1 NOT NULL,
    "stepHistory" json,
    "requestedBy" character varying,
    "requestNotes" text,
    "requestedAmount" numeric(15,2),
    "requestedDiscountPercentage" numeric(5,2),
    "finalApproverId" character varying,
    "completedAt" timestamp without time zone,
    "finalComments" text,
    "createdAt" timestamp without time zone DEFAULT now() NOT NULL,
    "updatedAt" timestamp without time zone DEFAULT now() NOT NULL
)`);
    await queryRunner.query(`CREATE TABLE cpq_approval_workflows (
    id uuid DEFAULT uuid_generate_v4() NOT NULL,
    "companyId" character varying NOT NULL,
    name character varying NOT NULL,
    description text,
    "workflowType" cpq_approval_workflows_workflowtype_enum NOT NULL,
    "isActive" boolean DEFAULT true NOT NULL,
    "isDefault" boolean DEFAULT false NOT NULL,
    steps json NOT NULL,
    conditions json,
    "thresholdAmount" numeric(15,2),
    "thresholdDiscountPercentage" numeric(5,2),
    "createdBy" character varying,
    "createdAt" timestamp without time zone DEFAULT now() NOT NULL,
    "updatedAt" timestamp without time zone DEFAULT now() NOT NULL
)`);
    await queryRunner.query(`CREATE TABLE cpq_notification_settings (
    id uuid DEFAULT uuid_generate_v4() NOT NULL,
    "companyId" character varying NOT NULL,
    "userId" character varying NOT NULL,
    "notificationType" cpq_notification_settings_notificationtype_enum NOT NULL,
    "emailEnabled" boolean DEFAULT true NOT NULL,
    "inAppEnabled" boolean DEFAULT true NOT NULL,
    "smsEnabled" boolean DEFAULT false NOT NULL,
    "createdAt" timestamp without time zone DEFAULT now() NOT NULL,
    "updatedAt" timestamp without time zone DEFAULT now() NOT NULL
)`);
    await queryRunner.query(`CREATE TABLE cpq_user_permissions (
    id uuid DEFAULT uuid_generate_v4() NOT NULL,
    "companyId" character varying NOT NULL,
    "userId" character varying NOT NULL,
    "roleId" character varying,
    "canCreateQuotes" boolean DEFAULT true NOT NULL,
    "canApproveQuotes" boolean DEFAULT false NOT NULL,
    "quoteApprovalLimit" numeric(15,2),
    "canViewAllQuotes" boolean DEFAULT true NOT NULL,
    "canEditOwnQuotes" boolean DEFAULT true NOT NULL,
    "canEditAllQuotes" boolean DEFAULT false NOT NULL,
    "canDeleteQuotes" boolean DEFAULT false NOT NULL,
    "canOverridePrice" boolean DEFAULT false NOT NULL,
    "canApplyAnyDiscount" boolean DEFAULT false NOT NULL,
    "maxDiscountPercentage" numeric(5,2),
    "canApproveDiscounts" boolean DEFAULT false NOT NULL,
    "discountApprovalLimit" numeric(15,2),
    "canCreateConfigurations" boolean DEFAULT true NOT NULL,
    "canOverrideRules" boolean DEFAULT false NOT NULL,
    "canCreateProposals" boolean DEFAULT true NOT NULL,
    "canApproveProposals" boolean DEFAULT false NOT NULL,
    "canSendProposals" boolean DEFAULT true NOT NULL,
    "canCreateContracts" boolean DEFAULT false NOT NULL,
    "canApproveContracts" boolean DEFAULT false NOT NULL,
    "contractApprovalLimit" numeric(15,2),
    "canModifyContractClauses" boolean DEFAULT false NOT NULL,
    "canViewOwnAnalytics" boolean DEFAULT true NOT NULL,
    "canViewAllAnalytics" boolean DEFAULT false NOT NULL,
    "canExportReports" boolean DEFAULT false NOT NULL,
    "canManageSettings" boolean DEFAULT false NOT NULL,
    "canManageTemplates" boolean DEFAULT false NOT NULL,
    "canManageProducts" boolean DEFAULT false NOT NULL,
    "canManagePricingRules" boolean DEFAULT false NOT NULL,
    "createdBy" character varying,
    "createdAt" timestamp without time zone DEFAULT now() NOT NULL,
    "updatedAt" timestamp without time zone DEFAULT now() NOT NULL
)`);
    await queryRunner.query(`ALTER TABLE ONLY cpq_user_permissions
    ADD CONSTRAINT "PK_14ed620a8ab47117d73bd33b19a" PRIMARY KEY (id)`);
    await queryRunner.query(`ALTER TABLE ONLY cpq_approval_requests
    ADD CONSTRAINT "PK_424a37821b3c18318644678c767" PRIMARY KEY (id)`);
    await queryRunner.query(`ALTER TABLE ONLY cpq_notification_settings
    ADD CONSTRAINT "PK_59517f3d45eaa1dcd4290ebde90" PRIMARY KEY (id)`);
    await queryRunner.query(`ALTER TABLE ONLY cpq_approval_workflows
    ADD CONSTRAINT "PK_cd51a9725b12b11689742bc9669" PRIMARY KEY (id)`);
    for (const [column, type] of UNUSED_COLUMNS) {
      await queryRunner.query(`ALTER TABLE "cpq_settings" ADD "${column}" ${type}`);
    }
  }
}
