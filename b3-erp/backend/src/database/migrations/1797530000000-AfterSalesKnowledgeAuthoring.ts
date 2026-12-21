import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * After-sales knowledge base authoring (GAP-23): articles get a draft /
 * published lifecycle and helpful counters, manuals point at their uploaded
 * file in the attachments store, troubleshooting guides keep symptoms, causes
 * and related products as lists, and readers' helpful votes are stored one
 * per user and item (after_sales_knowledge_votes).
 */
export class AfterSalesKnowledgeAuthoring1797530000000 implements MigrationInterface {
  name = 'AfterSalesKnowledgeAuthoring1797530000000';

  public async up(q: QueryRunner): Promise<void> {
    await q.query(`ALTER TABLE "after_sales_knowledge_base"
      ADD "status" character varying(20) NOT NULL DEFAULT 'published',
      ADD "summary" text,
      ADD "featured" boolean NOT NULL DEFAULT false,
      ADD "helpful" integer NOT NULL DEFAULT '0',
      ADD "unhelpful" integer NOT NULL DEFAULT '0',
      ADD "publishedAt" TIMESTAMP`);
    await q.query(
      `UPDATE "after_sales_knowledge_base" SET "publishedAt" = "createdAt" WHERE "status" = 'published'`,
    );

    await q.query(`ALTER TABLE "as_knowledge_faqs" ADD "author" character varying(150)`);

    await q.query(`ALTER TABLE "as_knowledge_manuals"
      ADD "attachmentId" character varying(36),
      ADD "fileName" character varying(255)`);

    await q.query(`ALTER TABLE "as_troubleshooting_guides"
      ADD "symptoms" jsonb,
      ADD "causes" jsonb,
      ADD "relatedProducts" jsonb,
      ADD "timeEstimateMinutes" integer,
      ADD "requiresService" boolean NOT NULL DEFAULT false,
      ADD "unhelpful" integer NOT NULL DEFAULT '0'`);
    await q.query(`UPDATE "as_troubleshooting_guides" SET "symptoms" = jsonb_build_array("symptom")
      WHERE "symptom" IS NOT NULL AND "symptoms" IS NULL`);

    await q.query(`CREATE TABLE "after_sales_knowledge_votes" (
      "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
      "companyId" character varying(36),
      "itemType" character varying(20) NOT NULL,
      "itemId" uuid NOT NULL,
      "userId" character varying(64) NOT NULL,
      "helpful" boolean NOT NULL,
      "createdAt" TIMESTAMP NOT NULL DEFAULT now(),
      "updatedAt" TIMESTAMP NOT NULL DEFAULT now(),
      CONSTRAINT "PK_add3909c4cdebbb08e018c05a74" PRIMARY KEY ("id"))`);
    await q.query(
      `CREATE INDEX "IDX_after_sales_knowledge_votes_company" ON "after_sales_knowledge_votes" ("companyId")`,
    );
    await q.query(
      `CREATE UNIQUE INDEX "UQ_after_sales_knowledge_votes_item_user" ON "after_sales_knowledge_votes" ("companyId", "itemType", "itemId", "userId")`,
    );
  }

  public async down(q: QueryRunner): Promise<void> {
    await q.query(`DROP TABLE "after_sales_knowledge_votes"`);
    await q.query(`ALTER TABLE "as_troubleshooting_guides"
      DROP COLUMN "unhelpful", DROP COLUMN "requiresService", DROP COLUMN "timeEstimateMinutes",
      DROP COLUMN "relatedProducts", DROP COLUMN "causes", DROP COLUMN "symptoms"`);
    await q.query(
      `ALTER TABLE "as_knowledge_manuals" DROP COLUMN "fileName", DROP COLUMN "attachmentId"`,
    );
    await q.query(`ALTER TABLE "as_knowledge_faqs" DROP COLUMN "author"`);
    await q.query(`ALTER TABLE "after_sales_knowledge_base"
      DROP COLUMN "publishedAt", DROP COLUMN "unhelpful", DROP COLUMN "helpful",
      DROP COLUMN "featured", DROP COLUMN "summary", DROP COLUMN "status"`);
  }
}
