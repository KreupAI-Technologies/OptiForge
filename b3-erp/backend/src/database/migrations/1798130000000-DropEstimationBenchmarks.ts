import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * estimation_historical_benchmarks had no writer in the app (its create and
 * calculate endpoints had no caller; only the demo seed filled it), and the
 * Historical Benchmarking tab read fields it does not have. The tab now shows
 * converted estimates against their completed projects' actual cost.
 */
export class DropEstimationBenchmarks1798130000000 implements MigrationInterface {
  name = 'DropEstimationBenchmarks1798130000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS "estimation_historical_benchmarks"`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`CREATE TABLE public.estimation_historical_benchmarks (
    id uuid DEFAULT public.uuid_generate_v4() NOT NULL,
    "companyId" character varying NOT NULL,
    category character varying NOT NULL,
    "subCategory" character varying,
    "metricName" character varying NOT NULL,
    unit character varying NOT NULL,
    currency character varying DEFAULT 'USD'::character varying NOT NULL,
    "averageValue" numeric(15,4) NOT NULL,
    "minValue" numeric(15,4) NOT NULL,
    "maxValue" numeric(15,4) NOT NULL,
    "medianValue" numeric(15,4) NOT NULL,
    "standardDeviation" numeric(15,4),
    "sampleSize" integer NOT NULL,
    "periodStart" date NOT NULL,
    "periodEnd" date NOT NULL,
    "sourceData" json,
    trend json,
    region character varying,
    notes text,
    "updatedBy" character varying,
    "createdAt" timestamp without time zone DEFAULT now() NOT NULL,
    "updatedAt" timestamp without time zone DEFAULT now() NOT NULL
)`);
    await queryRunner.query(`ALTER TABLE ONLY public.estimation_historical_benchmarks
    ADD CONSTRAINT "PK_e9dcc30123ba81fd7ff22337e8a" PRIMARY KEY (id)`);
  }
}
