-- Demo seed: the sample leads that sales already works on (qualified or later)
-- become opportunities, so that the Pipeline, Won, Lost and Forecast screens,
-- which read crm_opportunities, have the same deals the leads tell about.
-- An opportunity takes the id of its lead: links to these deals that were
-- shared before keep opening. No record is removed. Safe to run again: a lead
-- that has an opportunity is left alone.
-- Needs migration 1798320000000 (crm_opportunities."stageChangedAt").
-- companyId anchors to core_companies row b3000000-0000-4000-8000-000000000001.
\set company '''b3000000-0000-4000-8000-000000000001'''

SELECT COALESCE(MAX(NULLIF(regexp_replace("opportunityNumber", '^OPP-DEMO-', ''), '')::int), 1000) AS last_number
FROM crm_opportunities
WHERE "companyId" = :company AND "opportunityNumber" ~ '^OPP-DEMO-[0-9]+$' \gset

INSERT INTO crm_opportunities
  (id, "opportunityNumber", name, description, "customerName", stage, probability, amount, currency,
   "expectedCloseDate", "actualCloseDate", "stageChangedAt", "leadSource", "ownerName",
   "winReason", "lossReason", competitor, tags, "customFields", "companyId", "isActive", "createdAt", "updatedAt")
SELECT
  l.id::text,
  'OPP-DEMO-' || (:last_number + l.n),
  l.company || ' - ' || COALESCE(NULLIF(split_part(l."productInterest", ',', 1), ''), 'Kitchen project'),
  l.description,
  l.company,
  l.stage,
  CASE l.stage WHEN 'closed_won' THEN 100 WHEN 'closed_lost' THEN 0 ELSE COALESCE(l.probability, 50) END,
  COALESCE(l."estimatedValue", 0),
  (SELECT COALESCE(NULLIF("baseCurrency", ''), 'INR') FROM core_companies WHERE id::text = :company),
  CASE WHEN l.closed THEN l."estimatedCloseDate"
       ELSE GREATEST(l."estimatedCloseDate"::timestamp, date_trunc('day', now()::timestamp) + (12 + (l.n * 11) % 100) * interval '1 day') END,
  CASE WHEN l.closed THEN l."updatedAt" END,
  CASE WHEN l.closed THEN l."updatedAt" ELSE now()::timestamp - (3 + (l.n * 7) % 40) * interval '1 day' END,
  l."leadSource",
  l."assignedTo",
  CASE WHEN l.stage = 'closed_won' THEN
    (ARRAY['Better fit to the kitchen layout', 'Service network close to the site', 'Shorter delivery time', 'Lower running cost'])[1 + l.n % 4] END,
  CASE WHEN l.stage = 'closed_lost' THEN
    (ARRAY['Price too high', 'Timeline too long', 'Project cancelled', 'Price too high'])[1 + (l.n / 4) % 4] END,
  CASE WHEN l.closed AND l.n % 4 <> 2 THEN
    (ARRAY['Northline Kitchens', 'ChefPro Systems', 'Coldstream Equipment'])[1 + l.n % 3] END,
  '{}'::text[],
  jsonb_build_object(
    'leadId', l.id,
    'contactName', trim(COALESCE(l."firstName", '') || ' ' || COALESCE(l."lastName", '')),
    'contactEmail', l.email,
    'contactPhone', COALESCE(l.phone, l.mobile),
    'productInterest', to_jsonb(string_to_array(NULLIF(l."productInterest", ''), ',')))
  || CASE WHEN l.closed THEN '{}'::jsonb ELSE jsonb_build_object('nextStep',
       CASE l.stage WHEN 'qualification' THEN 'Site survey' WHEN 'proposal' THEN 'Present the proposal' ELSE 'Agree payment terms' END) END,
  :company,
  true,
  l."createdAt",
  l."updatedAt"
FROM (
  SELECT s.*, row_number() OVER (ORDER BY s."createdAt", s.id)::int AS n,
         CASE s.status::text WHEN 'won' THEN 'closed_won' WHEN 'lost' THEN 'closed_lost'
              WHEN 'qualified' THEN 'qualification' ELSE s.status::text END AS stage,
         s.status::text IN ('won', 'lost') AS closed
  FROM crm_leads s
  WHERE s."companyId" = :company
    AND s.status::text IN ('won', 'lost', 'negotiation', 'proposal', 'qualified')
    -- Fresh qualified leads stay leads, to be converted on the screen.
    AND (s.status::text <> 'qualified' OR s."createdAt" < now() - interval '60 days')
    AND s."customFields"->>'convertedOpportunityId' IS NULL
    AND NOT EXISTS (SELECT 1 FROM crm_opportunities o WHERE o.id = s.id::text)
) l
ON CONFLICT DO NOTHING;

UPDATE crm_leads l
SET "customFields" = (COALESCE(l."customFields"::jsonb, '{}'::jsonb)
      || jsonb_build_object('convertedOpportunityId', o.id, 'convertedAt', o."createdAt"))::json,
    "wonAt" = CASE WHEN l.status::text = 'won' THEN COALESCE(l."wonAt", l."updatedAt") ELSE l."wonAt" END
FROM crm_opportunities o
WHERE o.id = l.id::text AND l."companyId" = :company
  AND l."customFields"->>'convertedOpportunityId' IS NULL;

-- The sample won deal that had no reason or closing date.
UPDATE crm_opportunities
SET "winReason" = 'Service network close to the site', competitor = COALESCE(competitor, 'ChefPro Systems'),
    "actualCloseDate" = COALESCE("actualCloseDate", "createdAt"),
    "stageChangedAt" = COALESCE("actualCloseDate", "createdAt"),
    "createdAt" = "createdAt" - interval '48 days'
WHERE "companyId" = :company AND "opportunityNumber" = 'OPP-DEMO-1005' AND "winReason" IS NULL;

-- Calls, meetings and mails on those deals over the last half year.
INSERT INTO crm_interactions
  (id, type, subject, "leadId", "opportunityId", "performedByName", "contactPerson", "dateTime", duration,
   outcome, "followUpRequired", tags, "companyId", "isActive", "createdAt", "updatedAt")
SELECT md5(d.id || ':interaction:' || k)::uuid::text,
       (ARRAY['call', 'email', 'meeting'])[1 + (d.n + k) % 3],
       (ARRAY['Follow-up call', 'Requested documents', 'Site discussion'])[1 + (d.n + k) % 3] || ' - ' || d."customerName",
       d.id, d.id, d."ownerName", d."customFields"->>'contactName', d.at,
       (ARRAY[15, 5, 60])[1 + (d.n + k) % 3],
       (ARRAY['Positive', 'Positive', 'Neutral', 'Negative', 'Positive'])[1 + (d.n * 3 + k) % 5],
       (d.n + k) % 4 = 0, '{}'::text[], :company, true, d.at, d.at
FROM (
  SELECT o.*, x.k, x.n, date_trunc('day', now()::timestamp) - ((x.n * 23 + x.k * 57) % 175 + 1) * interval '1 day' + interval '10 hours' AS at
  FROM (SELECT id AS oid, row_number() OVER (ORDER BY "opportunityNumber")::int AS n, k
        FROM crm_opportunities CROSS JOIN generate_series(0, 1) AS k
        WHERE "companyId" = :company AND id = "customFields"->>'leadId') x
  JOIN crm_opportunities o ON o.id = x.oid
) d
WHERE d."ownerName" IS NOT NULL
ON CONFLICT DO NOTHING;

-- The two sample salespeople the leads and territories name, in the sales team.
INSERT INTO crm_sales_team_members ("companyId", name, email, role, status, quota)
SELECT :company, v.name, v.email, 'sales_rep', 'active', v.quota
FROM (VALUES ('Sarah Mitchell', 'sarah.mitchell@example.com', 1500000),
             ('David Williams', 'david.williams@example.com', 1200000)) AS v(name, email, quota)
WHERE NOT EXISTS (SELECT 1 FROM crm_sales_team_members m WHERE m."companyId" = :company AND m.name = v.name);

UPDATE crm_sales_territories t SET "assignedUserId" = m.id::text
FROM crm_sales_team_members m
WHERE t."companyId" = :company AND m."companyId" = :company
  AND t."assignedUserId" = 'user-' || lower(replace(m.name, ' ', '-'));

-- Kind, difficulty and reading time of the sample knowledge articles.
UPDATE crm_knowledge_articles
SET details = jsonb_build_object(
  'type', CASE WHEN category = 'how_to' THEN 'tutorial' ELSE 'article' END,
  'difficultyLevel', CASE WHEN category IN ('troubleshooting', 'api_docs') THEN 'intermediate' ELSE 'beginner' END,
  'estimatedReadTime', GREATEST(1, CEIL(array_length(regexp_split_to_array(trim(content), '\s+'), 1) / 200.0))::int
)
WHERE details IS NULL AND "companyId" = :company;
