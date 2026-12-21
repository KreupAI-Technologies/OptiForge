import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * The CMS (cms_contents) and stand-alone proposals (proposals,
 * proposal_templates) modules were never imported into AppModule, so their
 * APIs were unreachable, and no screen used them (CRM and CPQ keep their own
 * proposals). The modules are removed; these tables and enum types go too.
 */
export class DropUnregisteredCmsProposals1798170000000 implements MigrationInterface {
  name = 'DropUnregisteredCmsProposals1798170000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS "proposals"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "proposal_templates"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "cms_contents"`);
    await queryRunner.query(`DROP TYPE IF EXISTS "public"."cms_contents_status_enum"`);
    await queryRunner.query(`DROP TYPE IF EXISTS "public"."cms_contents_type_enum"`);
    await queryRunner.query(`DROP TYPE IF EXISTS "public"."proposal_templates_type_enum"`);
    await queryRunner.query(`DROP TYPE IF EXISTS "public"."proposals_status_enum"`);
    await queryRunner.query(`DROP TYPE IF EXISTS "public"."proposals_type_enum"`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TYPE public.cms_contents_status_enum AS ENUM ('draft', 'published', 'archived', 'scheduled')`,
    );
    await queryRunner.query(
      `CREATE TYPE public.cms_contents_type_enum AS ENUM ('blog_post', 'page', 'announcement', 'case_study', 'documentation')`,
    );
    await queryRunner.query(
      `CREATE TYPE public.proposal_templates_type_enum AS ENUM ('standard', 'technical', 'commercial', 'rfp_response', 'quotation')`,
    );
    await queryRunner.query(
      `CREATE TYPE public.proposals_status_enum AS ENUM ('draft', 'pending_review', 'approved', 'sent', 'accepted', 'rejected', 'expired')`,
    );
    await queryRunner.query(
      `CREATE TYPE public.proposals_type_enum AS ENUM ('standard', 'technical', 'commercial', 'rfp_response', 'quotation')`,
    );
    await queryRunner.query(`CREATE TABLE public.cms_contents (
    id uuid DEFAULT public.uuid_generate_v4() NOT NULL,
    title character varying(255) NOT NULL,
    slug character varying(255) NOT NULL,
    excerpt text,
    content text NOT NULL,
    "contentJson" jsonb,
    type public.cms_contents_type_enum DEFAULT 'blog_post'::public.cms_contents_type_enum NOT NULL,
    status public.cms_contents_status_enum DEFAULT 'draft'::public.cms_contents_status_enum NOT NULL,
    "featuredImage" character varying,
    tags text,
    "categoryId" character varying,
    "authorId" character varying,
    "authorName" character varying,
    "metaTitle" character varying(160),
    "metaDescription" character varying(320),
    "metaKeywords" text,
    "canonicalUrl" character varying,
    indexable boolean DEFAULT true NOT NULL,
    "publishedAt" timestamp without time zone,
    "scheduledAt" timestamp without time zone,
    "viewCount" integer DEFAULT 0 NOT NULL,
    "shareCount" integer DEFAULT 0 NOT NULL,
    version integer DEFAULT 1 NOT NULL,
    "parentVersionId" character varying,
    "createdAt" timestamp without time zone DEFAULT now() NOT NULL,
    "updatedAt" timestamp without time zone DEFAULT now() NOT NULL,
    "companyId" character varying(36)
)`);
    await queryRunner.query(`CREATE TABLE public.proposal_templates (
    id uuid DEFAULT public.uuid_generate_v4() NOT NULL,
    name character varying(100) NOT NULL,
    description text,
    type public.proposal_templates_type_enum DEFAULT 'standard'::public.proposal_templates_type_enum NOT NULL,
    structure jsonb,
    "defaultContent" jsonb,
    styling jsonb,
    "isActive" boolean DEFAULT true NOT NULL,
    "isDefault" boolean DEFAULT false NOT NULL,
    "createdById" character varying,
    "createdAt" timestamp without time zone DEFAULT now() NOT NULL,
    "updatedAt" timestamp without time zone DEFAULT now() NOT NULL,
    "companyId" character varying(36)
)`);
    await queryRunner.query(`CREATE TABLE public.proposals (
    id uuid DEFAULT public.uuid_generate_v4() NOT NULL,
    "proposalNumber" character varying(50) NOT NULL,
    title character varying(255) NOT NULL,
    description text,
    type public.proposals_type_enum DEFAULT 'standard'::public.proposals_type_enum NOT NULL,
    status public.proposals_status_enum DEFAULT 'draft'::public.proposals_status_enum NOT NULL,
    "customerId" character varying,
    "customerName" character varying(255) NOT NULL,
    "customerContact" character varying,
    "customerEmail" character varying,
    "rfpNumber" character varying,
    "rfpId" character varying,
    "opportunityId" character varying,
    "executiveSummary" jsonb,
    "scopeOfWork" jsonb,
    deliverables jsonb,
    pricing jsonb,
    timeline jsonb,
    "termsAndConditions" jsonb,
    "technicalSpecifications" jsonb,
    "teamMembers" jsonb,
    "templateId" character varying,
    "createdById" character varying,
    "assignedToId" character varying,
    "validUntil" timestamp without time zone,
    "sentAt" timestamp without time zone,
    "respondedAt" timestamp without time zone,
    version integer DEFAULT 1 NOT NULL,
    "parentVersionId" character varying,
    "pdfUrl" character varying,
    attachments text,
    "createdAt" timestamp without time zone DEFAULT now() NOT NULL,
    "updatedAt" timestamp without time zone DEFAULT now() NOT NULL,
    "companyId" character varying(36)
)`);
    await queryRunner.query(`ALTER TABLE ONLY public.proposal_templates
    ADD CONSTRAINT "PK_36555230cdabf7e874b4d0b1b4a" PRIMARY KEY (id)`);
    await queryRunner.query(`ALTER TABLE ONLY public.cms_contents
    ADD CONSTRAINT "PK_d719ea0401814bb5af2b119d26f" PRIMARY KEY (id)`);
    await queryRunner.query(`ALTER TABLE ONLY public.proposals
    ADD CONSTRAINT "PK_db524c8db8e126a38a2f16d8cac" PRIMARY KEY (id)`);
    await queryRunner.query(`ALTER TABLE ONLY public.cms_contents
    ADD CONSTRAINT "UQ_cms_contents_company_slug" UNIQUE ("companyId", slug)`);
    await queryRunner.query(`ALTER TABLE ONLY public.proposals
    ADD CONSTRAINT "UQ_proposals_company_proposalNumber" UNIQUE ("companyId", "proposalNumber")`);
    await queryRunner.query(
      `CREATE INDEX "IDX_2785c219249cda57d46a6ff0e0" ON public.proposal_templates USING btree ("companyId")`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_ab6c8c12680bf05a687b80c531" ON public.proposals USING btree ("companyId")`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_e75ab7cc9100558fc35f6e3b08" ON public.cms_contents USING btree ("companyId")`,
    );
  }
}
