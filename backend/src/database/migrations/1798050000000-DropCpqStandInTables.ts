import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * CPQ tables that stood in for features without enforcing anything:
 * permission roles (access is RBAC roles), a hand-typed quote version list
 * (versions are now read from the quotes themselves), workflow requests,
 * notification prefs, integration endpoints and configurator steps (no screen
 * or rule used them).
 */
const TABLES = [
  'cpq_workflow_requests',
  'cpq_quote_versions_list',
  'cpq_notification_prefs',
  'cpq_permission_roles',
  'cpq_integration_endpoints',
  'cpq_config_steps',
];

export class DropCpqStandInTables1798050000000 implements MigrationInterface {
  name = 'DropCpqStandInTables1798050000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    for (const table of TABLES) {
      await queryRunner.query(`DROP TABLE IF EXISTS "${table}"`);
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`CREATE TABLE cpq_config_steps (
    id uuid DEFAULT uuid_generate_v4() NOT NULL,
    "companyId" character varying NOT NULL,
    title character varying,
    "stepOrder" integer DEFAULT 0 NOT NULL,
    completed boolean DEFAULT false NOT NULL,
    active boolean DEFAULT false NOT NULL,
    options json,
    "createdAt" timestamp without time zone DEFAULT now() NOT NULL,
    "updatedAt" timestamp without time zone DEFAULT now() NOT NULL
)`);
    await queryRunner.query(`CREATE TABLE cpq_integration_endpoints (
    id uuid DEFAULT uuid_generate_v4() NOT NULL,
    "companyId" character varying NOT NULL,
    system character varying DEFAULT 'cad'::character varying NOT NULL,
    name character varying,
    type character varying,
    status character varying(50) DEFAULT 'connected'::character varying NOT NULL,
    version character varying,
    "lastSync" character varying,
    "recordCount" integer DEFAULT 0 NOT NULL,
    metadata json,
    "createdAt" timestamp without time zone DEFAULT now() NOT NULL,
    "updatedAt" timestamp without time zone DEFAULT now() NOT NULL
)`);
    await queryRunner.query(`CREATE TABLE cpq_notification_prefs (
    id uuid DEFAULT uuid_generate_v4() NOT NULL,
    "companyId" character varying NOT NULL,
    "settingType" character varying(50) DEFAULT 'email-template'::character varying NOT NULL,
    name character varying,
    subject character varying,
    enabled boolean DEFAULT true NOT NULL,
    config json,
    "createdAt" timestamp without time zone DEFAULT now() NOT NULL,
    "updatedAt" timestamp without time zone DEFAULT now() NOT NULL
)`);
    await queryRunner.query(`CREATE TABLE cpq_permission_roles (
    id uuid DEFAULT uuid_generate_v4() NOT NULL,
    "companyId" character varying NOT NULL,
    name character varying,
    description text,
    "usersCount" integer DEFAULT 0 NOT NULL,
    permissions json,
    "approvalLimit" numeric(15,2),
    "createdAt" timestamp without time zone DEFAULT now() NOT NULL,
    "updatedAt" timestamp without time zone DEFAULT now() NOT NULL
)`);
    await queryRunner.query(`CREATE TABLE cpq_quote_versions_list (
    id uuid DEFAULT uuid_generate_v4() NOT NULL,
    "companyId" character varying NOT NULL,
    "quoteNumber" character varying,
    version character varying,
    "customerName" character varying,
    value numeric(15,2) DEFAULT '0'::numeric NOT NULL,
    changes json,
    "changeType" character varying(50) DEFAULT 'items-added'::character varying NOT NULL,
    "createdBy" character varying,
    "createdDate" character varying,
    status character varying(50) DEFAULT 'draft'::character varying NOT NULL,
    "createdAt" timestamp without time zone DEFAULT now() NOT NULL,
    "updatedAt" timestamp without time zone DEFAULT now() NOT NULL
)`);
    await queryRunner.query(`CREATE TABLE cpq_workflow_requests (
    id uuid DEFAULT uuid_generate_v4() NOT NULL,
    "companyId" character varying NOT NULL,
    "requestType" character varying(50) DEFAULT 'legal'::character varying NOT NULL,
    reference character varying,
    "documentNumber" character varying,
    "customerName" character varying,
    value numeric(15,2) DEFAULT '0'::numeric NOT NULL,
    "requestedBy" character varying,
    "assignedTo" character varying,
    priority character varying,
    status character varying,
    "requestDate" character varying,
    "dueDate" character varying,
    payload json,
    "createdAt" timestamp without time zone DEFAULT now() NOT NULL,
    "updatedAt" timestamp without time zone DEFAULT now() NOT NULL
)`);
    await queryRunner.query(`ALTER TABLE ONLY cpq_quote_versions_list
    ADD CONSTRAINT "PK_3864987e05db8e5a624b3093f6d" PRIMARY KEY (id)`);
    await queryRunner.query(`ALTER TABLE ONLY cpq_integration_endpoints
    ADD CONSTRAINT "PK_8faed629d9a08c07a927d1b616c" PRIMARY KEY (id)`);
    await queryRunner.query(`ALTER TABLE ONLY cpq_notification_prefs
    ADD CONSTRAINT "PK_cd05ed9b1e8b7b0fcb908886ce3" PRIMARY KEY (id)`);
    await queryRunner.query(`ALTER TABLE ONLY cpq_workflow_requests
    ADD CONSTRAINT "PK_d27806d050dd06d74d8710c4dcf" PRIMARY KEY (id)`);
    await queryRunner.query(`ALTER TABLE ONLY cpq_config_steps
    ADD CONSTRAINT "PK_f3449ac9a08fe052a5adac0d2d0" PRIMARY KEY (id)`);
    await queryRunner.query(`ALTER TABLE ONLY cpq_permission_roles
    ADD CONSTRAINT "PK_ff6d73838b3072b6cf6b1355754" PRIMARY KEY (id)`);
    await queryRunner.query(
      `CREATE INDEX "IDX_5e0438bdc3299ff0d46d4683b4" ON cpq_permission_roles USING btree ("companyId")`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_68988242a28f372660298d61a7" ON cpq_integration_endpoints USING btree ("companyId", system)`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_6dc7c2b470ad1db2519214a57b" ON cpq_config_steps USING btree ("companyId")`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_8e174267eca1ff5bfed81a472c" ON cpq_notification_prefs USING btree ("companyId", "settingType")`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_bf84e7d58581b81043e6471758" ON cpq_workflow_requests USING btree ("companyId", "requestType")`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_c790d31a4f212ea02136cf755b" ON cpq_quote_versions_list USING btree ("companyId", "quoteNumber")`,
    );
  }
}
