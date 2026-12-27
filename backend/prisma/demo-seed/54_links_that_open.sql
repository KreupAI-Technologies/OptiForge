-- Demo seed: corrects sample records whose links opened a page that does not
-- exist, or a file that was never there. No record is removed: a link to a
-- missing page now goes to the screen that shows the same thing, and a link to
-- a missing file is emptied, so the screens say that no file is attached.
-- companyId anchors to core_companies row b3000000-0000-4000-8000-000000000001.
-- Safe to run again: only the exact sample values below are changed.
\set company '''b3000000-0000-4000-8000-000000000001'''

UPDATE procurement_notifications n SET "actionUrl" = m.new
FROM (VALUES
  ('/procurement/budgets', '/procurement/budget'),
  ('/procurement/ncr', '/quality/ncr'),
  ('/procurement/inspections', '/quality/inspections')
) AS m(old, new)
WHERE n."companyId" = :company AND n."actionUrl" = m.old;

UPDATE report_catalog_items r SET href = m.new
FROM (VALUES
  ('/reports/sales/monthly-summary', '/reports/sales'),
  ('/reports/sales/win-loss', '/reports/sales/quotations'),
  ('/reports/production/utilization', '/reports/production/performance/workcenter'),
  ('/reports/production/scrap-rework', '/reports/production/performance'),
  ('/reports/procurement/spend', '/reports/procurement/spend-analysis')
) AS m(old, new)
WHERE r."companyId" = :company AND r.href = m.old;

-- Custom CRM reports: definitions the report builder and runner can read.
-- A report that someone has saved again in the builder has a dataSource and is left as it is.
UPDATE crm_saved_reports r
SET definition = m.definition, "reportType" = m.type, module = m.source, category = m.category,
    description = m.description, "lastError" = NULL, "updatedAt" = now()
FROM (VALUES
  ('Pipeline by Stage%', 'opportunities', 'bar_chart', 'sales', 'Value and number of opportunities at each stage.',
   '{"dataSource":"opportunities","metrics":["sum:amount","count"],"dimensions":["stage"],"filters":[],"dateRange":"all_time"}'),
  ('Lead Source Conversion', 'leads', 'bar_chart', 'performance', 'Leads and average chance of winning by source.',
   '{"dataSource":"leads","metrics":["count","avg:probability"],"dimensions":["leadSource"],"filters":[],"dateRange":"all_time"}'),
  ('Campaign ROI Summary', 'leads', 'table', 'revenue', 'Leads and expected value brought in by each source, by status.',
   '{"dataSource":"leads","metrics":["sum:estimatedValue","count"],"dimensions":["leadSource","status"],"filters":[],"dateRange":"all_time"}'),
  ('Renewals at Risk', 'contracts', 'table', 'customers', 'Contracts by customer, with their end date and value.',
   '{"dataSource":"contracts","metrics":["sum:contractValue"],"dimensions":["customerName","endDate","status"],"filters":[],"dateRange":"all_time"}'),
  ('Rep Activity Scorecard', 'activities', 'table', 'activities', 'Calls, e-mails and meetings logged by each person.',
   '{"dataSource":"activities","metrics":["count"],"dimensions":["assignedToName","type"],"filters":[],"dateRange":"all_time"}'),
  ('Win-Back Cohort Tracking', 'customers', 'table', 'customers', 'Customers and their lifetime value by segment and status.',
   '{"dataSource":"customers","metrics":["count","sum:lifetimeValue"],"dimensions":["segment","status"],"filters":[],"dateRange":"all_time"}')
) AS m(name, source, type, category, description, definition)
WHERE r."companyId" = :company AND r.name LIKE m.name AND r.definition NOT LIKE '%"dataSource"%';

-- Files that were never uploaded
UPDATE after_sales_knowledge_base SET "fileUrl" = NULL WHERE "companyId" = :company AND "fileUrl" LIKE '/kb/demo/%';
UPDATE compliance_reg_reports SET file_url = NULL WHERE company_id = :company AND file_url LIKE '/reports/compliance/%';
UPDATE cpq_content_library SET "fileUrl" = NULL WHERE "companyId" = :company AND "fileUrl" LIKE '/demo-assets/%';
UPDATE external_approvals SET "signatureUrl" = NULL WHERE "companyId" = :company AND "signatureUrl" LIKE '/files/demo/%';
UPDATE finance_documents SET file_url = NULL WHERE company_id = :company AND file_url LIKE '/documents/finance/demo/%';
UPDATE portal_documents SET "downloadUrl" = NULL WHERE "companyId" = :company AND "downloadUrl" LIKE '/portal/files/demo/%';
UPDATE procurement_supplier_portal_documents SET "fileUrl" = NULL WHERE "companyId" = :company AND "fileUrl" LIKE '/uploads/portal/%';
