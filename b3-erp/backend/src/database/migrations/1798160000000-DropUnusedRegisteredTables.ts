import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Registered tables that nothing in the app reads or writes (only demo seeds
 * filled some of them): GST/TDS transaction and GSTR period stores (GST returns
 * are computed from invoices), CMS content categories (no API), replenishment
 * requests, PM resource capacity, workflow canvas nodes/edges (the builder
 * saves to workflow_builder_graphs) and the IT-admin email test log.
 */
export class DropUnusedRegisteredTables1798160000000 implements MigrationInterface {
  name = 'DropUnusedRegisteredTables1798160000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS "workflow_edges"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "workflow_nodes"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "gst_transactions"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "gstr_periods"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "tds_transactions"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "cms_content_categories"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "replenishment_requests"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "resource_capacity"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "it_email_test_logs"`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`CREATE TABLE public.cms_content_categories (
    id uuid DEFAULT public.uuid_generate_v4() NOT NULL,
    name character varying(100) NOT NULL,
    slug character varying(100) NOT NULL,
    description text,
    "parentId" uuid,
    "sortOrder" integer DEFAULT 0 NOT NULL,
    "isActive" boolean DEFAULT true NOT NULL,
    icon character varying,
    color character varying,
    "metaTitle" character varying(160),
    "metaDescription" character varying(320),
    "createdAt" timestamp without time zone DEFAULT now() NOT NULL,
    "updatedAt" timestamp without time zone DEFAULT now() NOT NULL,
    "companyId" character varying(36)
)`);
    await queryRunner.query(`CREATE TABLE public.gst_transactions (
    id uuid DEFAULT public.uuid_generate_v4() NOT NULL,
    "transactionNumber" character varying(50) NOT NULL,
    "transactionDate" date NOT NULL,
    "transactionType" character varying(50) NOT NULL,
    "partyId" character varying NOT NULL,
    "partyName" character varying(255) NOT NULL,
    "partyGSTIN" character varying(50) NOT NULL,
    "partyState" character varying(100) NOT NULL,
    "invoiceId" character varying,
    "invoiceNumber" character varying(50),
    "taxableAmount" numeric(15,2) NOT NULL,
    "cgstAmount" numeric(15,2) DEFAULT '0'::numeric NOT NULL,
    "sgstAmount" numeric(15,2) DEFAULT '0'::numeric NOT NULL,
    "igstAmount" numeric(15,2) DEFAULT '0'::numeric NOT NULL,
    "cessAmount" numeric(15,2) DEFAULT '0'::numeric NOT NULL,
    "totalTaxAmount" numeric(15,2) NOT NULL,
    "totalAmount" numeric(15,2) NOT NULL,
    "gstRate" numeric(5,2) NOT NULL,
    "placeOfSupply" character varying(100) NOT NULL,
    "isInterstate" boolean DEFAULT false NOT NULL,
    "isReverseCharge" boolean DEFAULT false NOT NULL,
    "hsnSacCode" character varying(20),
    "gstrPeriodId" character varying,
    "isFiledInGSTR" boolean DEFAULT false NOT NULL,
    "filedDate" date,
    notes text,
    "createdBy" character varying(100),
    "createdAt" timestamp without time zone DEFAULT now() NOT NULL,
    "updatedAt" timestamp without time zone DEFAULT now() NOT NULL,
    "companyId" character varying(36)
)`);
    await queryRunner.query(`CREATE TABLE public.gstr_periods (
    id uuid DEFAULT public.uuid_generate_v4() NOT NULL,
    "periodCode" character varying(50) NOT NULL,
    month integer NOT NULL,
    year integer NOT NULL,
    "returnType" character varying(20) NOT NULL,
    "periodStartDate" date NOT NULL,
    "periodEndDate" date NOT NULL,
    "dueDate" date NOT NULL,
    status character varying(50) DEFAULT 'Open'::character varying NOT NULL,
    "isFiled" boolean DEFAULT false NOT NULL,
    "filedDate" date,
    "acknowledgementNumber" character varying(100),
    summary json,
    notes text,
    "createdBy" character varying(100),
    "createdAt" timestamp without time zone DEFAULT now() NOT NULL,
    "updatedAt" timestamp without time zone DEFAULT now() NOT NULL,
    "companyId" character varying(36)
)`);
    await queryRunner.query(`CREATE TABLE public.it_email_test_logs (
    id uuid DEFAULT public.uuid_generate_v4() NOT NULL,
    "companyId" character varying,
    "toAddress" character varying(200) NOT NULL,
    "smtpHost" character varying(200),
    success boolean DEFAULT true NOT NULL,
    message text,
    "createdAt" timestamp without time zone DEFAULT now() NOT NULL
)`);
    await queryRunner.query(`CREATE TABLE public.replenishment_requests (
    id uuid DEFAULT public.uuid_generate_v4() NOT NULL,
    "requestNumber" character varying(50) NOT NULL,
    "itemCode" character varying(100) NOT NULL,
    "itemName" character varying(255),
    quantity numeric(15,4) NOT NULL,
    uom character varying(20),
    priority character varying(20) DEFAULT 'medium'::character varying NOT NULL,
    "requestDate" date,
    "requiredBy" date,
    notes text,
    status character varying(20) DEFAULT 'pending'::character varying NOT NULL,
    "createdAt" timestamp without time zone DEFAULT now() NOT NULL,
    "updatedAt" timestamp without time zone DEFAULT now() NOT NULL,
    "companyId" character varying(36)
)`);
    await queryRunner.query(`CREATE TABLE public.resource_capacity (
    id uuid DEFAULT public.uuid_generate_v4() NOT NULL,
    user_id character varying NOT NULL,
    date date NOT NULL,
    available_hours numeric(5,2) DEFAULT '8'::numeric NOT NULL,
    allocated_hours numeric(5,2) DEFAULT '0'::numeric NOT NULL,
    utilization_percentage numeric(5,2) DEFAULT '0'::numeric NOT NULL,
    created_at timestamp without time zone DEFAULT now() NOT NULL,
    updated_at timestamp without time zone DEFAULT now() NOT NULL,
    "companyId" character varying(36)
)`);
    await queryRunner.query(`CREATE TABLE public.tds_transactions (
    id uuid DEFAULT public.uuid_generate_v4() NOT NULL,
    "tdsNumber" character varying(50) NOT NULL,
    "transactionDate" date NOT NULL,
    "deductionDate" date NOT NULL,
    "partyId" character varying NOT NULL,
    "partyName" character varying(255) NOT NULL,
    "partyPAN" character varying(50) NOT NULL,
    "partyType" character varying(100) NOT NULL,
    "paymentId" character varying,
    "paymentNumber" character varying(50),
    "tdsSection" character varying(50) NOT NULL,
    "grossAmount" numeric(15,2) NOT NULL,
    "tdsRate" numeric(5,2) NOT NULL,
    "tdsAmount" numeric(15,2) NOT NULL,
    "netPayableAmount" numeric(15,2) NOT NULL,
    surcharge numeric(15,2) DEFAULT '0'::numeric NOT NULL,
    "educationCess" numeric(15,2) DEFAULT '0'::numeric NOT NULL,
    "totalTDSAmount" numeric(15,2) DEFAULT '0'::numeric NOT NULL,
    "certificateNumber" character varying(100),
    "certificateDate" date,
    "certificateIssued" boolean DEFAULT false NOT NULL,
    "financialYear" integer NOT NULL,
    quarter integer NOT NULL,
    "isFiledInReturn" boolean DEFAULT false NOT NULL,
    "filedDate" date,
    "challanNumber" character varying(100),
    "challanDate" date,
    "bsrCode" character varying(50),
    "isPaid" boolean DEFAULT false NOT NULL,
    "paidDate" date,
    notes text,
    "createdBy" character varying(100),
    "createdAt" timestamp without time zone DEFAULT now() NOT NULL,
    "updatedAt" timestamp without time zone DEFAULT now() NOT NULL,
    "companyId" character varying(36)
)`);
    await queryRunner.query(`CREATE TABLE public.workflow_edges (
    id uuid DEFAULT public.uuid_generate_v4() NOT NULL,
    "workflowDefinitionId" uuid NOT NULL,
    source character varying NOT NULL,
    target character varying NOT NULL,
    label character varying,
    data jsonb,
    "createdAt" timestamp without time zone DEFAULT now() NOT NULL,
    "updatedAt" timestamp without time zone DEFAULT now() NOT NULL,
    "companyId" character varying(36)
)`);
    await queryRunner.query(`CREATE TABLE public.workflow_nodes (
    id uuid DEFAULT public.uuid_generate_v4() NOT NULL,
    "workflowDefinitionId" uuid NOT NULL,
    type character varying NOT NULL,
    "positionX" double precision NOT NULL,
    "positionY" double precision NOT NULL,
    data jsonb,
    "createdAt" timestamp without time zone DEFAULT now() NOT NULL,
    "updatedAt" timestamp without time zone DEFAULT now() NOT NULL,
    "companyId" character varying(36)
)`);
    await queryRunner.query(`ALTER TABLE ONLY public.resource_capacity
    ADD CONSTRAINT "PK_0c921472b0697e77a2162bcd93f" PRIMARY KEY (id)`);
    await queryRunner.query(`ALTER TABLE ONLY public.workflow_edges
    ADD CONSTRAINT "PK_1dbcea5783d087d02ad22425d03" PRIMARY KEY (id)`);
    await queryRunner.query(`ALTER TABLE ONLY public.workflow_nodes
    ADD CONSTRAINT "PK_386d0b4b25d13fd4a7d12697911" PRIMARY KEY (id)`);
    await queryRunner.query(`ALTER TABLE ONLY public.cms_content_categories
    ADD CONSTRAINT "PK_4aa3a50c07877878a8a070bb446" PRIMARY KEY (id)`);
    await queryRunner.query(`ALTER TABLE ONLY public.gst_transactions
    ADD CONSTRAINT "PK_508c3648d44b1d8dc2a34183418" PRIMARY KEY (id)`);
    await queryRunner.query(`ALTER TABLE ONLY public.gstr_periods
    ADD CONSTRAINT "PK_7a5c07224926fb84f56921d28ab" PRIMARY KEY (id)`);
    await queryRunner.query(`ALTER TABLE ONLY public.it_email_test_logs
    ADD CONSTRAINT "PK_8ee448de52d54f0da3025102a94" PRIMARY KEY (id)`);
    await queryRunner.query(`ALTER TABLE ONLY public.replenishment_requests
    ADD CONSTRAINT "PK_c389f9db94dba0fc9efb0e30276" PRIMARY KEY (id)`);
    await queryRunner.query(`ALTER TABLE ONLY public.tds_transactions
    ADD CONSTRAINT "PK_c4df5dc7e426a67bcea09a76102" PRIMARY KEY (id)`);
    await queryRunner.query(`ALTER TABLE ONLY public.cms_content_categories
    ADD CONSTRAINT "UQ_cms_content_categories_company_slug" UNIQUE ("companyId", slug)`);
    await queryRunner.query(`ALTER TABLE ONLY public.gstr_periods
    ADD CONSTRAINT "UQ_gstr_periods_company_periodCode" UNIQUE ("companyId", "periodCode")`);
    await queryRunner.query(`ALTER TABLE ONLY public.replenishment_requests
    ADD CONSTRAINT "UQ_replenishment_requests_company_requestNumber" UNIQUE ("companyId", "requestNumber")`);
    await queryRunner.query(`ALTER TABLE ONLY public.tds_transactions
    ADD CONSTRAINT "UQ_tds_transactions_company_tdsNumber" UNIQUE ("companyId", "tdsNumber")`);
    await queryRunner.query(
      `CREATE INDEX "IDX_0cb27a252273dd1f6b4612b31e" ON public.replenishment_requests USING btree ("companyId")`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_2cd6463a19252d14f34b124302" ON public.workflow_edges USING btree ("companyId")`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_3a7a702bd08b851812d7d66648" ON public.gstr_periods USING btree ("companyId")`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_78df7258fe8a3934352389499f" ON public.gst_transactions USING btree ("companyId")`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_90837bf46d213c2331754d5c93" ON public.it_email_test_logs USING btree ("companyId")`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_ac691d4dd2be29abbc33a7df7f" ON public.resource_capacity USING btree ("companyId")`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_c68ed8173a26560f92f3b0dd2a" ON public.workflow_nodes USING btree ("companyId")`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_c83306dca5016ca94dc75cea57" ON public.cms_content_categories USING btree ("companyId")`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_f79a814015e51649c1cb02c68b" ON public.tds_transactions USING btree ("companyId")`,
    );
    await queryRunner.query(`ALTER TABLE ONLY public.workflow_edges
    ADD CONSTRAINT "FK_01c53719a706f3a80933571c41b" FOREIGN KEY ("workflowDefinitionId") REFERENCES public.workflow_definitions(id) ON DELETE CASCADE`);
    await queryRunner.query(`ALTER TABLE ONLY public.cms_content_categories
    ADD CONSTRAINT "FK_bc5ddce973d6ee0902165f8c15f" FOREIGN KEY ("parentId") REFERENCES public.cms_content_categories(id)`);
    await queryRunner.query(`ALTER TABLE ONLY public.workflow_nodes
    ADD CONSTRAINT "FK_e4a0a34e612f16c7ea3bbedf4f9" FOREIGN KEY ("workflowDefinitionId") REFERENCES public.workflow_definitions(id) ON DELETE CASCADE`);
  }
}
