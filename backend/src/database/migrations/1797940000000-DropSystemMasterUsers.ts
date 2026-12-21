import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * sys_users, sys_roles and sys_permissions were a second user and role store
 * behind the common-masters User Master and Role Master screens. Sign-in and
 * RBAC use it_users / it_roles / it_user_roles; nothing created rows here
 * except the Prisma seed (an "admin" with a placeholder password), so the
 * screens listed nobody while edits went to it_users by the same id.
 */
export class DropSystemMasterUsers1797940000000 implements MigrationInterface {
  name = 'DropSystemMasterUsers1797940000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS "sys_permissions"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "sys_users"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "sys_roles"`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`CREATE TABLE sys_roles (
          id text NOT NULL,
          "roleCode" text NOT NULL,
          "roleName" text NOT NULL,
          category text NOT NULL,
          description text,
          "isActive" boolean DEFAULT true NOT NULL,
          "companyId" uuid NOT NULL,
          "createdAt" timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
          "updatedAt" timestamp(3) without time zone NOT NULL,
          CONSTRAINT sys_roles_pkey PRIMARY KEY (id)
        )`);
    await queryRunner.query(
      `CREATE UNIQUE INDEX "sys_roles_roleCode_companyId_key" ON sys_roles USING btree ("roleCode", "companyId")`,
    );
    await queryRunner.query(
      `ALTER TABLE sys_roles ADD CONSTRAINT "sys_roles_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES core_companies(id) ON UPDATE CASCADE ON DELETE RESTRICT`,
    );
    await queryRunner.query(`CREATE TABLE sys_users (
          id text NOT NULL,
          username text NOT NULL,
          password text NOT NULL,
          email text,
          "fullName" text,
          "employeeCode" text,
          "employeeId" uuid,
          "roleId" text,
          "accessLevel" text DEFAULT 'employee'::text NOT NULL,
          "isActive" boolean DEFAULT true NOT NULL,
          "mfaEnabled" boolean DEFAULT false NOT NULL,
          "accountLocked" boolean DEFAULT false NOT NULL,
          "loginAttempts" integer DEFAULT 0 NOT NULL,
          "lastLogin" timestamp(3) without time zone,
          "passwordLastChanged" timestamp(3) without time zone,
          "companyId" uuid NOT NULL,
          "createdAt" timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
          "updatedAt" timestamp(3) without time zone NOT NULL,
          CONSTRAINT sys_users_pkey PRIMARY KEY (id)
        )`);
    await queryRunner.query(
      `CREATE UNIQUE INDEX "sys_users_employeeId_key" ON sys_users USING btree ("employeeId")`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX sys_users_username_key ON sys_users USING btree (username)`,
    );
    await queryRunner.query(
      `ALTER TABLE sys_users ADD CONSTRAINT "sys_users_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES core_companies(id) ON UPDATE CASCADE ON DELETE RESTRICT`,
    );
    await queryRunner.query(
      `ALTER TABLE sys_users ADD CONSTRAINT "sys_users_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES hr_employees(id) ON UPDATE CASCADE ON DELETE SET NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE sys_users ADD CONSTRAINT "sys_users_roleId_fkey" FOREIGN KEY ("roleId") REFERENCES sys_roles(id) ON UPDATE CASCADE ON DELETE SET NULL`,
    );
    await queryRunner.query(`CREATE TABLE sys_permissions (
          id text NOT NULL,
          module text NOT NULL,
          "canView" boolean DEFAULT false NOT NULL,
          "canCreate" boolean DEFAULT false NOT NULL,
          "canEdit" boolean DEFAULT false NOT NULL,
          "canDelete" boolean DEFAULT false NOT NULL,
          "canApprove" boolean DEFAULT false NOT NULL,
          "roleId" text NOT NULL,
          "createdAt" timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
          "updatedAt" timestamp(3) without time zone NOT NULL,
          CONSTRAINT sys_permissions_pkey PRIMARY KEY (id)
        )`);
    await queryRunner.query(
      `ALTER TABLE sys_permissions ADD CONSTRAINT "sys_permissions_roleId_fkey" FOREIGN KEY ("roleId") REFERENCES sys_roles(id) ON UPDATE CASCADE ON DELETE RESTRICT`,
    );
  }
}
