import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * it_custom_fields and it_document_templates were definition lists that no
 * form, email or document generator read: a custom field never appeared on
 * any screen and a template was never used to send or print anything. The
 * customisation that works lives with its module (CRM custom fields, CPQ
 * document templates, support reply templates, procurement report templates).
 */
export class DropUnusedCustomisation1797960000000 implements MigrationInterface {
  name = 'DropUnusedCustomisation1797960000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS "it_custom_fields"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "it_document_templates"`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`CREATE TABLE it_custom_fields (
          id uuid DEFAULT uuid_generate_v4() NOT NULL,
          "companyId" character varying,
          name character varying(150) NOT NULL,
          label character varying(200) NOT NULL,
          module character varying(100),
          "fieldType" character varying(50) DEFAULT 'text'::character varying NOT NULL,
          required boolean DEFAULT false NOT NULL,
          "defaultValue" character varying(255),
          options text,
          validation character varying(255),
          "helpText" text,
          "createdAtLabel" character varying(50),
          active boolean DEFAULT true NOT NULL,
          "createdAt" timestamp without time zone DEFAULT now() NOT NULL,
          "updatedAt" timestamp without time zone DEFAULT now() NOT NULL,
          CONSTRAINT "PK_42a159d277b5bc9acf54eed6877" PRIMARY KEY (id)
        )`);
    await queryRunner.query(
      `CREATE INDEX "IDX_7767777d5e1784f359511dc94b" ON it_custom_fields USING btree ("companyId")`,
    );
    await queryRunner.query(`CREATE TABLE it_document_templates (
          id uuid DEFAULT uuid_generate_v4() NOT NULL,
          "companyId" character varying,
          name character varying(200) NOT NULL,
          description text,
          type character varying(50) DEFAULT 'email'::character varying NOT NULL,
          category character varying(100),
          content text,
          variables text,
          format character varying(50) DEFAULT 'html'::character varying NOT NULL,
          "lastModified" character varying(50),
          "usageCount" integer DEFAULT 0 NOT NULL,
          "isDefault" boolean DEFAULT false NOT NULL,
          active boolean DEFAULT true NOT NULL,
          "createdAt" timestamp without time zone DEFAULT now() NOT NULL,
          "updatedAt" timestamp without time zone DEFAULT now() NOT NULL,
          CONSTRAINT "PK_9ed46a3693304506b442878676e" PRIMARY KEY (id)
        )`);
    await queryRunner.query(
      `CREATE INDEX "IDX_6f155ad6774eb28b45d8728d4b" ON it_document_templates USING btree ("companyId")`,
    );
  }
}
