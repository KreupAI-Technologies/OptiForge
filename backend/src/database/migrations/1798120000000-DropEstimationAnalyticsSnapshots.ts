import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * estimation_accuracy_records and estimation_estimator_performance were
 * snapshot tables nothing in the app wrote (their create/update endpoints had
 * no caller). Accuracy is now measured from converted estimates against their
 * completed projects' actual cost, and estimator performance from the
 * estimates, recorded outcomes and prices, on read.
 */
export class DropEstimationAnalyticsSnapshots1798120000000 implements MigrationInterface {
  name = 'DropEstimationAnalyticsSnapshots1798120000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS "estimation_accuracy_records"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "estimation_estimator_performance"`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`CREATE TABLE public.estimation_accuracy_records (
    id uuid DEFAULT public.uuid_generate_v4() NOT NULL,
    "companyId" character varying NOT NULL,
    "estimateId" character varying NOT NULL,
    "estimateNumber" character varying NOT NULL,
    "projectId" character varying NOT NULL,
    "projectName" character varying NOT NULL,
    currency character varying DEFAULT 'USD'::character varying NOT NULL,
    "estimatedMaterialCost" numeric(15,2) NOT NULL,
    "estimatedLaborCost" numeric(15,2) NOT NULL,
    "estimatedOverheadCost" numeric(15,2) NOT NULL,
    "estimatedTotalCost" numeric(15,2) NOT NULL,
    "actualMaterialCost" numeric(15,2),
    "actualLaborCost" numeric(15,2),
    "actualOverheadCost" numeric(15,2),
    "actualTotalCost" numeric(15,2),
    "materialVariance" numeric(15,2),
    "materialVariancePercentage" numeric(5,2),
    "laborVariance" numeric(15,2),
    "laborVariancePercentage" numeric(5,2),
    "overheadVariance" numeric(15,2),
    "overheadVariancePercentage" numeric(5,2),
    "totalVariance" numeric(15,2),
    "totalVariancePercentage" numeric(5,2),
    "accuracyScore" numeric(5,2),
    "varianceReasons" json,
    "estimatorId" character varying,
    "estimatorName" character varying,
    "estimateDate" date NOT NULL,
    "projectCompletionDate" date,
    "createdBy" character varying,
    "createdAt" timestamp without time zone DEFAULT now() NOT NULL,
    "updatedAt" timestamp without time zone DEFAULT now() NOT NULL
)`);
    await queryRunner.query(`CREATE TABLE public.estimation_estimator_performance (
    id uuid DEFAULT public.uuid_generate_v4() NOT NULL,
    "companyId" character varying NOT NULL,
    "estimatorId" character varying NOT NULL,
    "estimatorName" character varying NOT NULL,
    year integer NOT NULL,
    month integer NOT NULL,
    "totalEstimates" integer DEFAULT 0 NOT NULL,
    "wonEstimates" integer DEFAULT 0 NOT NULL,
    "lostEstimates" integer DEFAULT 0 NOT NULL,
    "winRate" numeric(5,2) DEFAULT '0'::numeric NOT NULL,
    "totalEstimatedValue" numeric(15,2) DEFAULT '0'::numeric NOT NULL,
    "totalWonValue" numeric(15,2) DEFAULT '0'::numeric NOT NULL,
    "averageAccuracy" numeric(5,2) DEFAULT '0'::numeric NOT NULL,
    "averageMargin" numeric(5,2) DEFAULT '0'::numeric NOT NULL,
    "averageTurnaroundDays" numeric(5,2) DEFAULT '0'::numeric NOT NULL,
    "categoryBreakdown" json,
    "monthlyTrend" json,
    "createdAt" timestamp without time zone DEFAULT now() NOT NULL,
    "updatedAt" timestamp without time zone DEFAULT now() NOT NULL
)`);
    await queryRunner.query(`ALTER TABLE ONLY public.estimation_estimator_performance
    ADD CONSTRAINT "PK_5e330ffa5417e01d667cbf0c804" PRIMARY KEY (id)`);
    await queryRunner.query(`ALTER TABLE ONLY public.estimation_accuracy_records
    ADD CONSTRAINT "PK_9cbd7ace7b3c58e0afe8037941d" PRIMARY KEY (id)`);
  }
}
