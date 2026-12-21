import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * it_compliance_requirements held seeded claims ("GDPR 95% compliant",
 * "PCI DSS 96%") that nothing measured. Controls are now checked live
 * (GET it-admin/compliance-controls); findings stay in
 * it_compliance_violations.
 */
export class DropComplianceRequirements1797910000000 implements MigrationInterface {
  name = 'DropComplianceRequirements1797910000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS "it_compliance_requirements"`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`CREATE TABLE it_compliance_requirements (
          id uuid DEFAULT uuid_generate_v4() NOT NULL,
          "companyId" character varying,
          standard character varying(100) DEFAULT 'General'::character varying NOT NULL,
          requirement character varying(200) NOT NULL,
          description text,
          category character varying(100) DEFAULT 'General'::character varying NOT NULL,
          status character varying(50) DEFAULT 'Compliant'::character varying NOT NULL,
          severity character varying(50) DEFAULT 'Medium'::character varying NOT NULL,
          compliance integer DEFAULT 100 NOT NULL,
          "lastAssessed" character varying(50),
          "nextReview" character varying(50),
          owner character varying(200),
          "createdAt" timestamp without time zone DEFAULT now() NOT NULL,
          "updatedAt" timestamp without time zone DEFAULT now() NOT NULL
      )`);
    await queryRunner.query(`ALTER TABLE ONLY it_compliance_requirements
          ADD CONSTRAINT "PK_675d03a395af7aa0dd752f51c88" PRIMARY KEY (id)`);
    await queryRunner.query(
      `CREATE INDEX "IDX_7bc154a86ad14fc3975b36e793" ON it_compliance_requirements USING btree ("companyId")`,
    );
  }
}
