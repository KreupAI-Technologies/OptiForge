import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * CPQ analytics snapshot tables (quote analytics, win/loss records, pricing,
 * sales cycle and discount analytics, product performance). Nothing in the
 * app ever wrote them: their record endpoints had no caller, only the demo
 * seed filled them. The CPQ analytics screens aggregate cpq_quotes directly
 * (cpq/analytics/dashboards/*, cpq/analytics/dashboard).
 */
const TABLES = [
  'cpq_quote_analytics',
  'cpq_win_loss_records',
  'cpq_pricing_analytics',
  'cpq_sales_cycle_analytics',
  'cpq_discount_analytics',
  'cpq_product_performance',
];
const ENUMS = [
  'cpq_pricing_analytics_periodtype_enum',
  'cpq_quote_analytics_outcome_enum',
  'cpq_win_loss_records_outcome_enum',
];

export class DropCpqAnalyticsSnapshots1798110000000 implements MigrationInterface {
  name = 'DropCpqAnalyticsSnapshots1798110000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    for (const table of TABLES) {
      await queryRunner.query(`DROP TABLE IF EXISTS "${table}"`);
    }
    for (const type of ENUMS) {
      await queryRunner.query(`DROP TYPE IF EXISTS "${type}"`);
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TYPE public.cpq_pricing_analytics_periodtype_enum AS ENUM ('daily', 'weekly', 'monthly', 'quarterly')`,
    );
    await queryRunner.query(
      `CREATE TYPE public.cpq_quote_analytics_outcome_enum AS ENUM ('won', 'lost', 'pending', 'expired', 'cancelled')`,
    );
    await queryRunner.query(
      `CREATE TYPE public.cpq_win_loss_records_outcome_enum AS ENUM ('won', 'lost')`,
    );
    await queryRunner.query(`CREATE TABLE public.cpq_discount_analytics (
    id uuid DEFAULT public.uuid_generate_v4() NOT NULL,
    "companyId" character varying NOT NULL,
    "periodStart" date NOT NULL,
    "periodEnd" date NOT NULL,
    "salesRepId" character varying,
    "productCategory" character varying,
    "customerSegment" character varying,
    "avgDiscountPercentage" numeric(5,2),
    "totalDiscountAmount" numeric(15,2),
    "discountApprovalCount" integer DEFAULT 0 NOT NULL,
    "discountRejectionCount" integer DEFAULT 0 NOT NULL,
    "discountDistribution" json,
    "discountsByType" json,
    "revenueImpact" numeric(15,2),
    "marginImpact" numeric(15,2),
    "createdAt" timestamp without time zone DEFAULT now() NOT NULL,
    "updatedAt" timestamp without time zone DEFAULT now() NOT NULL
)`);
    await queryRunner.query(`CREATE TABLE public.cpq_pricing_analytics (
    id uuid DEFAULT public.uuid_generate_v4() NOT NULL,
    "companyId" character varying NOT NULL,
    "productId" character varying NOT NULL,
    "productCategory" character varying,
    "periodStart" date NOT NULL,
    "periodEnd" date NOT NULL,
    "periodType" public.cpq_pricing_analytics_periodtype_enum DEFAULT 'monthly'::public.cpq_pricing_analytics_periodtype_enum NOT NULL,
    "avgListPrice" numeric(15,4),
    "avgSoldPrice" numeric(15,4),
    "avgDiscountPercentage" numeric(5,2),
    "minSoldPrice" numeric(15,4),
    "maxSoldPrice" numeric(15,4),
    "priceVariance" numeric(5,2),
    "quotesGenerated" integer DEFAULT 0 NOT NULL,
    "quotesWon" integer DEFAULT 0 NOT NULL,
    "totalRevenue" numeric(15,2) DEFAULT '0'::numeric NOT NULL,
    "totalQuantitySold" integer DEFAULT 0 NOT NULL,
    "avgMarginPercentage" numeric(5,2),
    "totalMarginAmount" numeric(15,2),
    "createdAt" timestamp without time zone DEFAULT now() NOT NULL,
    "updatedAt" timestamp without time zone DEFAULT now() NOT NULL
)`);
    await queryRunner.query(`CREATE TABLE public.cpq_product_performance (
    id uuid DEFAULT public.uuid_generate_v4() NOT NULL,
    "companyId" character varying NOT NULL,
    "productId" character varying NOT NULL,
    "productName" character varying,
    "productCategory" character varying,
    "periodStart" date NOT NULL,
    "periodEnd" date NOT NULL,
    "timesQuoted" integer DEFAULT 0 NOT NULL,
    "timesWon" integer DEFAULT 0 NOT NULL,
    "winRate" numeric(5,2),
    "totalRevenue" numeric(15,2) DEFAULT '0'::numeric NOT NULL,
    "totalQuantitySold" integer DEFAULT 0 NOT NULL,
    "avgSellingPrice" numeric(15,4),
    "configurationsCreated" integer DEFAULT 0 NOT NULL,
    "popularOptions" json,
    "timesSoldInBundle" integer DEFAULT 0 NOT NULL,
    "frequentlyBundledWith" json,
    "recommendationImpressions" integer DEFAULT 0 NOT NULL,
    "recommendationConversions" integer DEFAULT 0 NOT NULL,
    "createdAt" timestamp without time zone DEFAULT now() NOT NULL,
    "updatedAt" timestamp without time zone DEFAULT now() NOT NULL
)`);
    await queryRunner.query(`CREATE TABLE public.cpq_quote_analytics (
    id uuid DEFAULT public.uuid_generate_v4() NOT NULL,
    "companyId" character varying NOT NULL,
    "quoteId" character varying NOT NULL,
    "quoteNumber" character varying NOT NULL,
    "customerId" character varying,
    "salesRepId" character varying,
    "daysToCreate" integer,
    "daysToApproval" integer,
    "daysToSend" integer,
    "daysToResponse" integer,
    "totalCycleDays" integer,
    "revisionCount" integer DEFAULT 1 NOT NULL,
    "approvalAttempts" integer DEFAULT 0 NOT NULL,
    "initialValue" numeric(15,2),
    "finalValue" numeric(15,2),
    "valueChangePercentage" numeric(5,2),
    "totalDiscount" numeric(15,2),
    "discountPercentage" numeric(5,2),
    "marginPercentage" numeric(5,2),
    outcome public.cpq_quote_analytics_outcome_enum DEFAULT 'pending'::public.cpq_quote_analytics_outcome_enum NOT NULL,
    "lossReason" text,
    "competitorWon" character varying,
    "customerViewCount" integer DEFAULT 0 NOT NULL,
    "avgViewDuration" integer,
    "createdAt" timestamp without time zone DEFAULT now() NOT NULL,
    "updatedAt" timestamp without time zone DEFAULT now() NOT NULL
)`);
    await queryRunner.query(`CREATE TABLE public.cpq_sales_cycle_analytics (
    id uuid DEFAULT public.uuid_generate_v4() NOT NULL,
    "companyId" character varying NOT NULL,
    "periodStart" date NOT NULL,
    "periodEnd" date NOT NULL,
    "salesRepId" character varying,
    region character varying,
    "productCategory" character varying,
    "customerSegment" character varying,
    "avgCycleDays" numeric(10,2),
    "avgQuoteCreationDays" numeric(10,2),
    "avgApprovalDays" numeric(10,2),
    "avgCustomerDecisionDays" numeric(10,2),
    "minCycleDays" integer,
    "maxCycleDays" integer,
    "totalQuotes" integer DEFAULT 0 NOT NULL,
    "quotesConverted" integer DEFAULT 0 NOT NULL,
    "conversionRate" numeric(5,2),
    "stageMetrics" json,
    "createdAt" timestamp without time zone DEFAULT now() NOT NULL,
    "updatedAt" timestamp without time zone DEFAULT now() NOT NULL
)`);
    await queryRunner.query(`CREATE TABLE public.cpq_win_loss_records (
    id uuid DEFAULT public.uuid_generate_v4() NOT NULL,
    "companyId" character varying NOT NULL,
    "quoteId" character varying NOT NULL,
    "opportunityId" character varying,
    "customerId" character varying NOT NULL,
    "customerName" character varying,
    outcome public.cpq_win_loss_records_outcome_enum NOT NULL,
    "quoteValue" numeric(15,2) NOT NULL,
    currency character varying DEFAULT 'USD'::character varying NOT NULL,
    industry character varying,
    "productCategory" character varying,
    "salesRepId" character varying,
    region character varying,
    "winFactors" json,
    "lossReasons" json,
    "competitorWon" character varying,
    "competitorPrice" numeric(15,2),
    "feedbackNotes" text,
    "priceDifferencePercentage" numeric(5,2),
    "leadTimeDifferenceDays" integer,
    "recordedAt" timestamp without time zone DEFAULT now() NOT NULL
)`);
    await queryRunner.query(`ALTER TABLE ONLY public.cpq_sales_cycle_analytics
    ADD CONSTRAINT "PK_2ec2ae445f7a1eb009dd3df23e4" PRIMARY KEY (id)`);
    await queryRunner.query(`ALTER TABLE ONLY public.cpq_product_performance
    ADD CONSTRAINT "PK_4e9e6a4f4c2c3eec7c83bef8cba" PRIMARY KEY (id)`);
    await queryRunner.query(`ALTER TABLE ONLY public.cpq_discount_analytics
    ADD CONSTRAINT "PK_552a61642e505ef2913cf1a2834" PRIMARY KEY (id)`);
    await queryRunner.query(`ALTER TABLE ONLY public.cpq_pricing_analytics
    ADD CONSTRAINT "PK_8a19cdc36d2b7b94ee2782cc500" PRIMARY KEY (id)`);
    await queryRunner.query(`ALTER TABLE ONLY public.cpq_win_loss_records
    ADD CONSTRAINT "PK_95bbdb695bc5d61668d43d2474f" PRIMARY KEY (id)`);
    await queryRunner.query(`ALTER TABLE ONLY public.cpq_quote_analytics
    ADD CONSTRAINT "PK_f04692a29d3c46f588dcbd71e51" PRIMARY KEY (id)`);
  }
}
