import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * feedback_analytics and as_service_analytics were registered entities that the
 * app never read or wrote (only the demo seed filled them). After-sales and
 * feedback analytics are computed on read from technicians, jobs, requests,
 * contracts and feedback records.
 */
export class DropAfterSalesAnalyticsSnapshots1798140000000 implements MigrationInterface {
  name = 'DropAfterSalesAnalyticsSnapshots1798140000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS "feedback_analytics"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "as_service_analytics"`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`CREATE TABLE public.feedback_analytics (
    id uuid DEFAULT public.uuid_generate_v4() NOT NULL,
    "periodStart" timestamp without time zone NOT NULL,
    "periodEnd" timestamp without time zone NOT NULL,
    "periodType" character varying NOT NULL,
    "totalFeedbackReceived" integer DEFAULT 0 NOT NULL,
    "feedbackResponseRate" numeric(5,2) DEFAULT '0'::numeric NOT NULL,
    "averageOverallSatisfaction" numeric(3,2) DEFAULT '0'::numeric NOT NULL,
    "satisfactionTrend" character varying,
    "averageServiceQuality" numeric(3,2) DEFAULT '0'::numeric NOT NULL,
    "averageEngineerProfessionalism" numeric(3,2) DEFAULT '0'::numeric NOT NULL,
    "averageResponseTime" numeric(3,2) DEFAULT '0'::numeric NOT NULL,
    "averageProblemResolution" numeric(3,2) DEFAULT '0'::numeric NOT NULL,
    "averageCommunication" numeric(3,2) DEFAULT '0'::numeric NOT NULL,
    "totalNPSResponses" integer DEFAULT 0 NOT NULL,
    "promotersCount" integer DEFAULT 0 NOT NULL,
    "passivesCount" integer DEFAULT 0 NOT NULL,
    "detractorsCount" integer DEFAULT 0 NOT NULL,
    "npsScore" integer DEFAULT 0 NOT NULL,
    "npsTrend" character varying,
    "csatScore" numeric(5,2) DEFAULT '0'::numeric NOT NULL,
    "csatTrend" character varying,
    "veryPositiveCount" integer DEFAULT 0 NOT NULL,
    "positiveCount" integer DEFAULT 0 NOT NULL,
    "neutralCount" integer DEFAULT 0 NOT NULL,
    "negativeCount" integer DEFAULT 0 NOT NULL,
    "veryNegativeCount" integer DEFAULT 0 NOT NULL,
    "sentimentScore" numeric(3,2) DEFAULT '0'::numeric NOT NULL,
    "channelPerformance" jsonb,
    "topPraiseTopics" jsonb,
    "topImprovementTopics" jsonb,
    "topRatedEngineers" jsonb,
    "totalComplaints" integer DEFAULT 0 NOT NULL,
    "complaintRate" numeric(5,2) DEFAULT '0'::numeric NOT NULL,
    "criticalComplaints" integer DEFAULT 0 NOT NULL,
    "complaintResolutionRate" numeric(5,2) DEFAULT '0'::numeric NOT NULL,
    "followUpsPending" integer DEFAULT 0 NOT NULL,
    "issuesUnresolved" integer DEFAULT 0 NOT NULL,
    "escalationsRequired" integer DEFAULT 0 NOT NULL,
    "strengthAreas" text,
    "improvementAreas" text,
    "urgentActions" text,
    "generatedBy" character varying NOT NULL,
    "generatedAt" timestamp without time zone DEFAULT now() NOT NULL,
    "companyId" character varying(36)
)`);
    await queryRunner.query(`ALTER TABLE ONLY public.feedback_analytics
    ADD CONSTRAINT "PK_fa367c2b3963a26e3cea68a1594" PRIMARY KEY (id)`);
    await queryRunner.query(
      `CREATE INDEX "IDX_ceb95815bfa34c3a02d0c08e1d" ON public.feedback_analytics USING btree ("companyId")`,
    );
    await queryRunner.query(`CREATE TABLE public.as_service_analytics (
    id uuid DEFAULT public.uuid_generate_v4() NOT NULL,
    "metricType" character varying(20) DEFAULT 'technician'::character varying NOT NULL,
    name character varying(200),
    region character varying(100),
    category character varying(100),
    data jsonb,
    "createdAt" timestamp without time zone DEFAULT now() NOT NULL,
    "updatedAt" timestamp without time zone DEFAULT now() NOT NULL,
    "companyId" character varying(36)
)`);
    await queryRunner.query(`ALTER TABLE ONLY public.as_service_analytics
    ADD CONSTRAINT "PK_91e70123c0b54ce4c11fa010ca4" PRIMARY KEY (id)`);
    await queryRunner.query(
      `CREATE INDEX "IDX_bfa2bbd562f65e89acfa57c716" ON public.as_service_analytics USING btree ("companyId")`,
    );
  }
}
