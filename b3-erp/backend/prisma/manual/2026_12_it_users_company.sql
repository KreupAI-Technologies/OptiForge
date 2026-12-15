-- GAP-01: every user belongs to a company; the API scopes all data to it.
-- Idempotent. Backfills existing users only when there is exactly one company,
-- which is the single-customer (B3 MACBIS) case. With several companies, users
-- without a company are refused (403) until an admin assigns one.
ALTER TABLE public."it_users" ADD COLUMN IF NOT EXISTS "companyId" varchar;
CREATE INDEX IF NOT EXISTS "idx_it_users_companyId" ON public."it_users" ("companyId");

UPDATE public."it_users" u
   SET "companyId" = c.id::text
  FROM (SELECT id FROM public."core_companies") c
 WHERE u."companyId" IS NULL
   AND (SELECT count(*) FROM public."core_companies") = 1;
