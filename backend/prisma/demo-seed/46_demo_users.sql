-- Demo seed — named users for B3 MACBIS.
--   Ayushi.Gupta@OptiForge.com  — admin rights
--   Didiya.Sujith@OptiForge.com — general user rights
--   Sabu.John@OptiForge.com     — Finance/Production/Stores roles
-- Passwords were provided out-of-band; only one-way hashes are stored here.
-- NestJS store: it_users (bcrypt; username = full email because auth
-- validateUser matches the username column exactly) + it_roles/it_user_roles.
-- Idempotent: deletes scoped to these three emails / the DEMO- role codes.
\set company '''b3000000-0000-4000-8000-000000000001'''

-- Rows below are the anchor company's: inserts that leave out companyId get it
-- from a default set for this load only (dropped again at the end of the file).
ALTER TABLE "it_users" ALTER COLUMN "companyId" SET DEFAULT 'b3000000-0000-4000-8000-000000000001';

SET CONSTRAINTS ALL IMMEDIATE;

-- ============ NestJS: it_users + roles ============

-- Functional roles for Sabu (STORES = inventory module in it_permissions terms)
DELETE FROM it_user_roles WHERE "userId" IN (SELECT id FROM it_users WHERE email IN
  ('Ayushi.Gupta@OptiForge.com','Didiya.Sujith@OptiForge.com','Sabu.John@OptiForge.com'));
DELETE FROM it_role_permissions WHERE "roleId" IN (SELECT id FROM it_roles WHERE code IN ('FINANCE','PRODUCTION','STORES'));
DELETE FROM it_roles WHERE code IN ('FINANCE','PRODUCTION','STORES');
INSERT INTO it_roles (id, code, name, description, "roleType", status, "hierarchyLevel", "createdBy", "createdAt", "updatedAt") VALUES
  ('de460000-0000-4000-8000-000000000001','FINANCE','Finance','Full finance-module access incl. approvals','Custom','Active',3,'demo-seed','2026-09-11 09:00:00','2026-09-11 09:00:00'),
  ('de460000-0000-4000-8000-000000000002','PRODUCTION','Production','Full production-module access','Custom','Active',3,'demo-seed','2026-09-11 09:00:00','2026-09-11 09:00:00'),
  ('de460000-0000-4000-8000-000000000003','STORES','Stores','Inventory/stores access incl. logistics visibility','Custom','Active',3,'demo-seed','2026-09-11 09:00:00','2026-09-11 09:00:00');

INSERT INTO it_role_permissions ("roleId", "permissionId", "isGranted", "grantedBy", "createdAt", "updatedAt")
SELECT r.id, p.id, true, 'demo-seed', now(), now()
FROM it_roles r
JOIN it_permissions p ON (
  (r.code = 'FINANCE'    AND p.code IN ('FINANCE_VIEW','FINANCE_CREATE','FINANCE_EDIT','FINANCE_APPROVE','REPORTS_VIEW','REPORTS_EXPORT')) OR
  (r.code = 'PRODUCTION' AND p.code IN ('PRODUCTION_VIEW','PRODUCTION_CREATE','PRODUCTION_EDIT','QUALITY_VIEW','REPORTS_VIEW')) OR
  (r.code = 'STORES'     AND p.code IN ('INVENTORY_VIEW','INVENTORY_CREATE','INVENTORY_EDIT','LOGISTICS_VIEW','REPORTS_VIEW'))
)
WHERE r.code IN ('FINANCE','PRODUCTION','STORES');

DELETE FROM it_users WHERE email IN
  ('Ayushi.Gupta@OptiForge.com','Didiya.Sujith@OptiForge.com','Sabu.John@OptiForge.com');
INSERT INTO it_users (id, username, email, "passwordHash", "firstName", "lastName", "fullName",
                      "userType", status, "isSystemAdmin", department, designation, "createdAt", "updatedAt") VALUES
  ('de460000-0000-4000-8000-000000000011','Ayushi.Gupta@OptiForge.com','Ayushi.Gupta@OptiForge.com',
   '$2a$10$UmKY3tZ3hTy6NwNoyARUceDhiksOWo.eNJScXB6Sp/u095h2P07f.',
   'Ayushi','Gupta','Ayushi Gupta','Internal','Active',true,'Management','System Administrator','2026-09-11 09:00:00','2026-09-11 09:00:00'),
  ('de460000-0000-4000-8000-000000000012','Didiya.Sujith@OptiForge.com','Didiya.Sujith@OptiForge.com',
   '$2a$10$ecpLfVUB7mBfCtnOBKSng.Go8cuQcWwC5vKejJ4LS2bziEZCoYhMe',
   'Didiya','Sujith','Didiya Sujith','Internal','Active',false,'Operations','Executive','2026-09-11 09:00:00','2026-09-11 09:00:00'),
  ('de460000-0000-4000-8000-000000000013','Sabu.John@OptiForge.com','Sabu.John@OptiForge.com',
   '$2a$10$ezngVyPJ4/oEbg.HSAd3KO/exPXGTszSGEBdcXb6956W4GaZpbisi',
   'Sabu','John','Sabu John','Internal','Active',false,'Finance','Finance Controller','2026-09-11 09:00:00','2026-09-11 09:00:00');

INSERT INTO it_user_roles ("userId", "roleId", status, "isPrimary", "assignedBy", "assignedAt", "createdAt", "updatedAt")
SELECT u.id, r.id, 'Active', m.is_primary, 'demo-seed', now(), now(), now()
FROM (VALUES
  ('Ayushi.Gupta@OptiForge.com','ADMIN',      true),
  ('Didiya.Sujith@OptiForge.com','OPERATOR',  true),
  ('Sabu.John@OptiForge.com','FINANCE',       true),
  ('Sabu.John@OptiForge.com','PRODUCTION',    false),
  ('Sabu.John@OptiForge.com','STORES',        false)
) AS m(email, role_code, is_primary)
JOIN it_users u ON u.email = m.email
JOIN it_roles r ON r.code = m.role_code;

-- The built-in administrator signs in as employee EMP-ADMIN-001. Without that
-- employee, every self-service screen (my leave, my claims, feedback, site
-- check-in) answers "your sign-in is not linked to an employee record".
INSERT INTO hr_employees ("companyId", "employeeCode", "firstName", "lastName", "fullName", gender, "companyEmail",
  "departmentId", "joiningDate", "confirmationDate", status, "basicSalary", "grossSalary", ctc)
SELECT :company, 'EMP-ADMIN-001', 'Demo', 'Administrator', 'Demo Administrator', 'Other', 'demo.administrator@example.com',
  (SELECT id FROM hr_departments WHERE code = 'IT' AND "companyId" = :company), '2024-04-01', '2024-10-01', 'Active', 60000, 84000, 96000
WHERE NOT EXISTS (SELECT 1 FROM hr_employees WHERE "employeeCode" = 'EMP-ADMIN-001' AND "companyId" = :company);

-- Restore the schema (no default company).
ALTER TABLE "it_users" ALTER COLUMN "companyId" DROP DEFAULT;

