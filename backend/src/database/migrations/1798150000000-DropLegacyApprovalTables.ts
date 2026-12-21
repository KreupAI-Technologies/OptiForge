import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Tables of the retired first approval engine (chains, levels, requests,
 * history, comments, attachments, user tasks). Its API and seeder were removed
 * in #336; the app uses the workflow module's approvals. Nothing reads or
 * writes these tables, so they go, with their enum types.
 */
export class DropLegacyApprovalTables1798150000000 implements MigrationInterface {
  name = 'DropLegacyApprovalTables1798150000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS "user_tasks"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "approval_attachments"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "approval_comments"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "approval_history"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "approval_requests"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "approval_levels"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "approval_chains"`);
    await queryRunner.query(`DROP TYPE IF EXISTS "public"."approval_history_action_enum"`);
    await queryRunner.query(`DROP TYPE IF EXISTS "public"."approval_requests_priority_enum"`);
    await queryRunner.query(`DROP TYPE IF EXISTS "public"."approval_requests_status_enum"`);
    await queryRunner.query(`DROP TYPE IF EXISTS "public"."user_tasks_priority_enum"`);
    await queryRunner.query(`DROP TYPE IF EXISTS "public"."user_tasks_sla_status_enum"`);
    await queryRunner.query(`DROP TYPE IF EXISTS "public"."user_tasks_status_enum"`);
    await queryRunner.query(`DROP TYPE IF EXISTS "public"."user_tasks_task_type_enum"`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TYPE public.approval_history_action_enum AS ENUM ('approved', 'rejected', 'pending')`,
    );
    await queryRunner.query(
      `CREATE TYPE public.approval_requests_priority_enum AS ENUM ('low', 'medium', 'high', 'urgent')`,
    );
    await queryRunner.query(
      `CREATE TYPE public.approval_requests_status_enum AS ENUM ('pending', 'approved', 'rejected', 'expired')`,
    );
    await queryRunner.query(
      `CREATE TYPE public.user_tasks_priority_enum AS ENUM ('low', 'medium', 'high', 'critical')`,
    );
    await queryRunner.query(
      `CREATE TYPE public.user_tasks_sla_status_enum AS ENUM ('on-track', 'warning', 'breached')`,
    );
    await queryRunner.query(
      `CREATE TYPE public.user_tasks_status_enum AS ENUM ('pending', 'in-progress', 'completed', 'escalated')`,
    );
    await queryRunner.query(
      `CREATE TYPE public.user_tasks_task_type_enum AS ENUM ('approval', 'action', 'review')`,
    );
    await queryRunner.query(`CREATE TABLE public.approval_attachments (
    id uuid DEFAULT public.uuid_generate_v4() NOT NULL,
    request_id uuid NOT NULL,
    file_name character varying(255) NOT NULL,
    file_url character varying(500) NOT NULL,
    file_size integer,
    mime_type character varying(100),
    uploaded_by character varying NOT NULL,
    uploaded_at timestamp without time zone DEFAULT now() NOT NULL,
    "companyId" character varying(36)
)`);
    await queryRunner.query(`CREATE TABLE public.approval_chains (
    id uuid DEFAULT public.uuid_generate_v4() NOT NULL,
    name character varying(255) NOT NULL,
    entity_type character varying(100) NOT NULL,
    is_active boolean DEFAULT true NOT NULL,
    description text,
    created_at timestamp without time zone DEFAULT now() NOT NULL,
    updated_at timestamp without time zone DEFAULT now() NOT NULL,
    "companyId" character varying(36)
)`);
    await queryRunner.query(`CREATE TABLE public.approval_comments (
    id uuid DEFAULT public.uuid_generate_v4() NOT NULL,
    request_id uuid NOT NULL,
    user_id character varying NOT NULL,
    comment text NOT NULL,
    created_at timestamp without time zone DEFAULT now() NOT NULL,
    "companyId" character varying(36)
)`);
    await queryRunner.query(`CREATE TABLE public.approval_history (
    id uuid DEFAULT public.uuid_generate_v4() NOT NULL,
    request_id uuid NOT NULL,
    level integer NOT NULL,
    approver_id character varying NOT NULL,
    action public.approval_history_action_enum NOT NULL,
    comment text,
    "timestamp" timestamp without time zone DEFAULT now() NOT NULL,
    "companyId" character varying(36)
)`);
    await queryRunner.query(`CREATE TABLE public.approval_levels (
    id uuid DEFAULT public.uuid_generate_v4() NOT NULL,
    chain_id uuid NOT NULL,
    sequence integer NOT NULL,
    approver_type character varying(50) NOT NULL,
    approver_ids text NOT NULL,
    required_count integer DEFAULT 1 NOT NULL,
    sla_hours integer NOT NULL,
    conditions jsonb,
    escalation_rules jsonb,
    "companyId" character varying(36)
)`);
    await queryRunner.query(`CREATE TABLE public.approval_requests (
    id uuid DEFAULT public.uuid_generate_v4() NOT NULL,
    entity_type character varying(100) NOT NULL,
    entity_id character varying NOT NULL,
    reference_number character varying(100) NOT NULL,
    title character varying(500) NOT NULL,
    description text,
    requested_by character varying NOT NULL,
    amount numeric(15,2),
    priority public.approval_requests_priority_enum DEFAULT 'medium'::public.approval_requests_priority_enum NOT NULL,
    status public.approval_requests_status_enum DEFAULT 'pending'::public.approval_requests_status_enum NOT NULL,
    current_level integer DEFAULT 1 NOT NULL,
    total_levels integer NOT NULL,
    chain_id uuid NOT NULL,
    deadline timestamp without time zone,
    completed_at timestamp without time zone,
    created_at timestamp without time zone DEFAULT now() NOT NULL,
    updated_at timestamp without time zone DEFAULT now() NOT NULL,
    "companyId" character varying(36)
)`);
    await queryRunner.query(`CREATE TABLE public.user_tasks (
    id uuid DEFAULT public.uuid_generate_v4() NOT NULL,
    user_id character varying NOT NULL,
    task_type public.user_tasks_task_type_enum NOT NULL,
    title character varying(500) NOT NULL,
    description text,
    module character varying(100) NOT NULL,
    module_url character varying(500) NOT NULL,
    reference_number character varying(100) NOT NULL,
    priority public.user_tasks_priority_enum DEFAULT 'medium'::public.user_tasks_priority_enum NOT NULL,
    status public.user_tasks_status_enum DEFAULT 'pending'::public.user_tasks_status_enum NOT NULL,
    due_date timestamp without time zone,
    sla_status public.user_tasks_sla_status_enum,
    metadata jsonb,
    created_at timestamp without time zone DEFAULT now() NOT NULL,
    completed_at timestamp without time zone,
    updated_at timestamp without time zone DEFAULT now() NOT NULL,
    "companyId" character varying(36)
)`);
    await queryRunner.query(`ALTER TABLE ONLY public.approval_chains
    ADD CONSTRAINT "PK_19e868fb98a0586dc06188affe0" PRIMARY KEY (id)`);
    await queryRunner.query(`ALTER TABLE ONLY public.approval_requests
    ADD CONSTRAINT "PK_484806bb8ff331b851fc75973c0" PRIMARY KEY (id)`);
    await queryRunner.query(`ALTER TABLE ONLY public.approval_attachments
    ADD CONSTRAINT "PK_49499f1b1d1e0ddaf208e61668b" PRIMARY KEY (id)`);
    await queryRunner.query(`ALTER TABLE ONLY public.approval_history
    ADD CONSTRAINT "PK_8c0d98d2ebd152bc1e8f23c91af" PRIMARY KEY (id)`);
    await queryRunner.query(`ALTER TABLE ONLY public.approval_levels
    ADD CONSTRAINT "PK_b0e46ae53996f7b1f9f5986b094" PRIMARY KEY (id)`);
    await queryRunner.query(`ALTER TABLE ONLY public.approval_comments
    ADD CONSTRAINT "PK_b8fe980b3031e07ca6a78de1129" PRIMARY KEY (id)`);
    await queryRunner.query(`ALTER TABLE ONLY public.user_tasks
    ADD CONSTRAINT "PK_dd5ebb5c408af74cba775bd2326" PRIMARY KEY (id)`);
    await queryRunner.query(
      `CREATE INDEX "IDX_3a5bf6412e2f70aef46aa03dd0" ON public.approval_requests USING btree ("companyId")`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_3f95fe5635cf3ae1d7875f1179" ON public.approval_chains USING btree ("companyId")`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_597b7c1ec856f45882a2bbd78a" ON public.approval_levels USING btree ("companyId")`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_6f0545e1bbc5548e5b2fc9ee6f" ON public.approval_attachments USING btree ("companyId")`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_9c5142cac214a85c078a4e0113" ON public.approval_history USING btree ("companyId")`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_bb06386da4dd28f12ca59d7dbe" ON public.approval_comments USING btree ("companyId")`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_f7576278479782dc76ec24296a" ON public.user_tasks USING btree ("companyId")`,
    );
    await queryRunner.query(`ALTER TABLE ONLY public.approval_history
    ADD CONSTRAINT "FK_04cdad481c210cdbed5eb39948b" FOREIGN KEY (request_id) REFERENCES public.approval_requests(id) ON DELETE CASCADE`);
    await queryRunner.query(`ALTER TABLE ONLY public.approval_attachments
    ADD CONSTRAINT "FK_0b816c81b6d3e554880a9e5d43e" FOREIGN KEY (request_id) REFERENCES public.approval_requests(id) ON DELETE CASCADE`);
    await queryRunner.query(`ALTER TABLE ONLY public.approval_levels
    ADD CONSTRAINT "FK_6daa4f9d85e78d77e93e7d90210" FOREIGN KEY (chain_id) REFERENCES public.approval_chains(id) ON DELETE CASCADE`);
    await queryRunner.query(`ALTER TABLE ONLY public.approval_comments
    ADD CONSTRAINT "FK_8b931ba2621ac706b5a03f20d46" FOREIGN KEY (request_id) REFERENCES public.approval_requests(id) ON DELETE CASCADE`);
    await queryRunner.query(`ALTER TABLE ONLY public.approval_requests
    ADD CONSTRAINT "FK_efbea9c4eab610ff5037998c00a" FOREIGN KEY (chain_id) REFERENCES public.approval_chains(id)`);
  }
}
