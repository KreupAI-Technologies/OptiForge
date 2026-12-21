import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * it_security_policies and it_access_policies were free-text "policy" lists
 * (name, severity, enabled, roles) that nothing read: sign-in, sessions and
 * RBAC never consulted them, so a policy marked "enabled" enforced nothing.
 * The rules that do apply live in the password policy, two-factor, session,
 * IP allow-list and role permission screens, and the compliance page reports
 * on them.
 */
export class DropFreeTextPolicies1797930000000 implements MigrationInterface {
  name = 'DropFreeTextPolicies1797930000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS "it_security_policies"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "it_access_policies"`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`CREATE TABLE it_security_policies (
          id uuid DEFAULT uuid_generate_v4() NOT NULL,
          "companyId" character varying,
          name character varying(200) NOT NULL,
          description text,
          type character varying(50) DEFAULT 'security'::character varying NOT NULL,
          enabled boolean DEFAULT true NOT NULL,
          "appliedRoles" text,
          severity character varying(50) DEFAULT 'medium'::character varying NOT NULL,
          config jsonb,
          "createdAt" timestamp without time zone DEFAULT now() NOT NULL,
          "updatedAt" timestamp without time zone DEFAULT now() NOT NULL,
          CONSTRAINT "PK_bd40a4efb928e9a02e8cd8017a1" PRIMARY KEY (id)
        )`);
    await queryRunner.query(
      `CREATE INDEX "IDX_29de011b03d995487ed9c699f5" ON it_security_policies USING btree ("companyId")`,
    );
    await queryRunner.query(`CREATE TABLE it_access_policies (
          id uuid DEFAULT uuid_generate_v4() NOT NULL,
          "companyId" character varying,
          name character varying(200) NOT NULL,
          description text,
          type character varying(50) DEFAULT 'security'::character varying NOT NULL,
          enabled boolean DEFAULT true NOT NULL,
          "appliedRoles" text,
          severity character varying(50) DEFAULT 'medium'::character varying NOT NULL,
          config jsonb,
          "createdAt" timestamp without time zone DEFAULT now() NOT NULL,
          "updatedAt" timestamp without time zone DEFAULT now() NOT NULL,
          CONSTRAINT "PK_59581f08925f98aa16659bd5f42" PRIMARY KEY (id)
        )`);
    await queryRunner.query(
      `CREATE INDEX "IDX_dd98f97253634dda8beac27b50" ON it_access_policies USING btree ("companyId")`,
    );
  }
}
