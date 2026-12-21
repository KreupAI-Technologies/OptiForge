import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * it_user_groups held groups with free-text "permissions" (view, export,
 * manage_users...) and a members list that sign-in and RBAC never read, so
 * adding someone to a group granted nothing. Access comes from roles
 * (it_user_roles), which the users and bulk screens assign.
 */
export class DropUserGroups1797950000000 implements MigrationInterface {
  name = 'DropUserGroups1797950000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS "it_user_groups"`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`CREATE TABLE it_user_groups (
          id uuid DEFAULT uuid_generate_v4() NOT NULL,
          "companyId" character varying,
          name character varying(200) NOT NULL,
          description text,
          "memberCount" integer DEFAULT 0 NOT NULL,
          permissions text,
          members jsonb,
          "createdDate" character varying(50),
          status character varying(50) DEFAULT 'Active'::character varying NOT NULL,
          "createdAt" timestamp without time zone DEFAULT now() NOT NULL,
          "updatedAt" timestamp without time zone DEFAULT now() NOT NULL,
          CONSTRAINT "PK_f3d9954f58b4014cddddf192f04" PRIMARY KEY (id)
        )`);
    await queryRunner.query(
      `CREATE INDEX "IDX_f1f6de7991c9598b7bd2a26400" ON it_user_groups USING btree ("companyId")`,
    );
  }
}
