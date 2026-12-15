-- Durable storage for services that kept records in process memory
-- (after-sales service requests, warranties, contracts, installations,
-- field-service jobs, service billing).
-- ADDITIVE ONLY. Entity: src/common/persistence/app-document.entity.ts
CREATE TABLE IF NOT EXISTS "app_documents" (
  "pk" uuid NOT NULL DEFAULT gen_random_uuid(),
  "collection" character varying(100) NOT NULL,
  "docId" character varying(100) NOT NULL,
  "companyId" character varying,
  "data" jsonb NOT NULL,
  "version" integer NOT NULL DEFAULT 1,
  "createdAt" timestamp without time zone NOT NULL DEFAULT now(),
  "updatedAt" timestamp without time zone NOT NULL DEFAULT now(),
  CONSTRAINT "PK_app_documents" PRIMARY KEY ("pk")
);
CREATE UNIQUE INDEX IF NOT EXISTS "UQ_app_documents_collection_doc"
  ON "app_documents" ("collection", "docId");
CREATE INDEX IF NOT EXISTS "IDX_app_documents_companyId"
  ON "app_documents" ("companyId");

CREATE TABLE IF NOT EXISTS "app_document_counters" (
  "name" character varying(100) NOT NULL,
  "value" bigint NOT NULL DEFAULT 0,
  CONSTRAINT "PK_app_document_counters" PRIMARY KEY ("name")
);
