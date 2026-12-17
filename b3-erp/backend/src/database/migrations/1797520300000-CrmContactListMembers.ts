import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * GAP-23 CRM contact lists: the contacts on a static list (dynamic lists are
 * computed from their criteria), so lists can be viewed, exported and mailed.
 */
export class CrmContactListMembers1797520300000 implements MigrationInterface {
  name = 'CrmContactListMembers1797520300000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`CREATE TABLE IF NOT EXISTS "crm_contact_list_members" (
      "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
      "companyId" character varying(36),
      "contactListId" uuid NOT NULL,
      "contactId" character varying(36) NOT NULL,
      "status" character varying(20) NOT NULL DEFAULT 'subscribed',
      "createdAt" TIMESTAMP NOT NULL DEFAULT now(),
      "updatedAt" TIMESTAMP NOT NULL DEFAULT now(),
      CONSTRAINT "PK_crm_contact_list_members" PRIMARY KEY ("id"))`);
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_crm_contact_list_members_companyId" ON "crm_contact_list_members" ("companyId")`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS "IDX_crm_contact_list_members_list_contact" ON "crm_contact_list_members" ("contactListId", "contactId")`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS "crm_contact_list_members"`);
  }
}
