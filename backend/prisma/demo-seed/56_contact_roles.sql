-- Demo seed: gives the sample contacts the buying role they play, so that the
-- Contact Roles screen has contacts to show. A contact that already has a role
-- is left alone. Safe to run again.
-- companyId anchors to core_companies row b3000000-0000-4000-8000-000000000001.
\set company '''b3000000-0000-4000-8000-000000000001'''

UPDATE crm_contacts c
SET roles = (
  SELECT jsonb_agg(jsonb_build_object('id', 'demo-' || n, 'role', role, 'department', c.department, 'isPrimary', n = 1))
  FROM unnest(v.roles) WITH ORDINALITY AS r(role, n)
)
FROM (VALUES
  ('Amelia', 'Torres', ARRAY['Procurement Lead']),
  ('Raj', 'Patel', ARRAY['Facilities Manager']),
  ('Priya', 'Shah', ARRAY['Economic Buyer']),
  ('Marcus', 'Lee', ARRAY['Executive Chef', 'Consultant / Kitchen Designer']),
  ('Henrik', 'Olsen', ARRAY['Economic Buyer', 'Finance Approver'])
) AS v("firstName", "lastName", roles)
WHERE c."companyId" = :company AND c."firstName" = v."firstName" AND c."lastName" = v."lastName"
  AND (c.roles IS NULL OR c.roles = '[]'::jsonb);

-- Two spellings that the edit screen of a service contract refuses.
UPDATE service_contracts SET "coverageType" = 'labor_only' WHERE "coverageType" = 'labour_only';
UPDATE service_contracts SET "billingFrequency" = 'annual' WHERE "billingFrequency" = 'yearly';
