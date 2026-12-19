import { MigrationInterface, QueryRunner } from 'typeorm';

/** POSH Internal Committee roster per company (was a hardcoded list). */
export class PoshCommitteeMembers1797600000000 implements MigrationInterface {
  name = 'PoshCommitteeMembers1797600000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "hr_posh_committee_members" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "companyId" character varying(36) NOT NULL,
        "employeeId" character varying(36),
        "name" character varying(200) NOT NULL,
        "designation" character varying(200),
        "role" character varying(40) NOT NULL DEFAULT 'Member',
        "gender" character varying(20),
        "termFrom" date,
        "termTo" date,
        "createdAt" TIMESTAMP NOT NULL DEFAULT now(),
        "updatedAt" TIMESTAMP NOT NULL DEFAULT now(),
        CONSTRAINT "PK_hr_posh_committee_members" PRIMARY KEY ("id")
      )`);
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_hr_posh_committee_members_companyId" ON "hr_posh_committee_members" ("companyId")`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS "hr_posh_committee_members"`);
  }
}
