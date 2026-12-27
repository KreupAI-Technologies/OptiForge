-- Demo seed — a full workflow inbox: approvals that wait for the administrators,
-- each about a record that exists in the sample data, plus some they raised
-- and some they already decided.
-- companyId anchors to core_companies row b3000000-0000-4000-8000-000000000001.
-- Safe to run again: ids are fixed and existing rows are left as they are.
-- Dates are relative to the day the file runs. People and companies are invented.
\set company '''b3000000-0000-4000-8000-000000000001'''

-- The records to decide on, up to `n` of each kind, open ones first
CREATE TEMP TABLE inbox53_record ON COMMIT DROP AS
WITH r(kind, ref, what, amount, currency, open, n) AS (
  SELECT 'purchase-requisition', "prNumber", coalesce(nullif(purpose, ''), 'Material request') || coalesce(' for ' || department, ''), "totalAmount", NULL, status::text = 'Submitted', 7 FROM purchase_requisitions WHERE "companyId" = :company
  UNION ALL SELECT 'purchase-order', "poNumber", 'Release the order to ' || "vendorName", "totalAmount", currency, status::text IN ('Draft', 'Submitted'), 7 FROM purchase_orders WHERE "companyId" = :company
  UNION ALL SELECT 'payment', "internalInvoiceNumber", 'Pay ' || "vendorName" || ' for bill ' || "vendorInvoiceNumber", "totalAmount", currency, status::text <> 'Paid', 6 FROM purchase_invoices WHERE "companyId" = :company
  UNION ALL SELECT 'quotation', "quotationNumber", 'Send the quotation to ' || "customerName", "totalAmount", currency, status::text = 'draft', 5 FROM sales_quotations WHERE "companyId" = :company
  UNION ALL SELECT 'sales-order', "orderNumber", 'Start work on the order of ' || "customerName", "totalAmount", currency, true, 5 FROM sales_orders WHERE "companyId" = :company AND status IN ('approved', 'confirmed')
  UNION ALL SELECT 'leave-request', l."applicationNumber", 'Leave of ' || e."firstName" || ' ' || e."lastName" || ' from ' || to_char(l."fromDate"::date, 'DD Mon YYYY'), NULL, NULL, l.status::text = 'Submitted', 4 FROM hr_leave_applications l JOIN hr_employees e ON e.id::text = l."employeeId"::text WHERE l."companyId" = :company
  UNION ALL SELECT 'expense-claim', "claimNumber", 'Expenses of ' || "employeeName" || coalesce(': ' || nullif(description, ''), ''), amount, NULL, status = 'pending', 5 FROM hr_expense_claims WHERE "companyId" = :company
  UNION ALL SELECT 'boq', "boqNumber", 'Freeze the quantities for ' || "projectName", "estimatedValue", currency, status::text = 'Under Review', 3 FROM estimation_boqs WHERE "companyId" = :company
  UNION ALL SELECT 'qc', "inspectionNumber", 'Release after inspection: ' || coalesce("itemName", "inspectionName"), NULL, NULL, status::text <> 'Approved', 4 FROM inspections WHERE "companyId" = :company
  UNION ALL SELECT 'work-order', "workOrderNumber", 'Start production of ' || "itemName", NULL, NULL, true, 3 FROM work_orders WHERE "companyId" = :company AND status::text IN ('Submitted', 'Released')
  UNION ALL SELECT 'stock-adjustment', "adjustmentNumber", 'Correct the stock of ' || "warehouseName" || coalesce(': ' || nullif(reason, ''), ''), "totalAdjustmentValue", currency, status::text <> 'Posted', 3 FROM stock_adjustments WHERE "companyId" = :company
), ranked AS (
  SELECT r.*, row_number() OVER (PARTITION BY kind ORDER BY open DESC, ref DESC) AS place FROM r
)
-- `k` mixes the kinds, so the list does not come in blocks
SELECT kind, ref, what, amount, currency, row_number() OVER (ORDER BY place, md5(ref)) AS k
FROM ranked WHERE place <= n;

CREATE TEMP TABLE inbox53_person ON COMMIT DROP AS
SELECT id::text AS id, "firstName" || ' ' || "lastName" AS name, row_number() OVER (ORDER BY username) - 1 AS n, count(*) OVER () AS total
FROM it_users WHERE "companyId" = :company AND NOT "isSystemAdmin" AND status = 'Active';

CREATE TEMP TABLE inbox53_item ON COMMIT DROP AS
SELECT md5('apr53' || u.id::text || r.ref)::uuid AS id, u.id::text AS admin, r.*,
       -- Of every ten: seven wait for the administrator, two are decided, one was raised by them
       CASE WHEN r.k % 10 = 4 THEN 'sent' WHEN r.k % 10 IN (6, 9) THEN 'done' ELSE 'waiting' END AS place,
       p.id AS person, q.id AS colleague, q.name AS colleague_name,
       now() - (r.k * r.k * 0.35 + r.k * 1.7) * interval '1 hour' AS at
FROM it_users u CROSS JOIN inbox53_record r
JOIN inbox53_person p ON p.n = r.k % p.total
JOIN inbox53_person q ON q.n = (r.k + 1) % q.total
WHERE u."companyId" = :company AND u."isSystemAdmin";

INSERT INTO workflow_approvals (id, "companyId", "projectId", "approvalType", "referenceId", "workflowType", "currentStep", status, "createdBy", "completedAt", description, metadata, "createdAt")
SELECT i.id, :company, p.id::text, i.kind, i.ref, 'sequential',
       CASE WHEN i.k % 3 = 0 OR i.place = 'done' THEN 2 ELSE 1 END,
       CASE WHEN i.place <> 'done' THEN 'pending' WHEN i.k % 20 = 9 THEN 'rejected' ELSE 'approved' END,
       CASE WHEN i.place = 'sent' THEN i.admin ELSE i.person END,
       CASE WHEN i.place = 'done' THEN i.at + interval '20 hours' END,
       i.what,
       jsonb_strip_nulls(jsonb_build_object('seed', 'DEMO-INBOX', 'amount', i.amount, 'currency', i.currency,
         'priority', (ARRAY['medium', 'high', 'low', 'medium', 'urgent', 'medium', 'high'])[1 + i.k % 7])),
       i.at
FROM inbox53_item i
JOIN projects p ON p.project_code = 'PRJ-2026-0001' AND p."companyId" = :company
ON CONFLICT DO NOTHING;

-- Two steps each: a colleague first and the administrator second, or the other way round.
-- Deadlines run from half a day to six weeks, so some are late, some close and some far off.
INSERT INTO approval_steps (id, "companyId", "approvalId", "stepNumber", "approverId", "approverRole", status, "decidedAt", comments, metadata, "createdAt")
SELECT md5('stp53' || i.id::text || s.n)::uuid, :company, i.id, s.n,
       CASE WHEN (i.place = 'sent') OR ((s.n = 2) <> (i.k % 3 = 0 OR i.place = 'done')) THEN i.colleague ELSE i.admin END,
       CASE s.n WHEN 1 THEN 'Department head' ELSE 'Management' END,
       CASE WHEN i.place = 'done' AND s.n = 2 AND i.k % 20 = 9 THEN 'rejected'
            WHEN i.place = 'done' OR (s.n = 1 AND i.k % 3 = 0) THEN 'approved' ELSE 'pending' END,
       CASE WHEN i.place = 'done' THEN i.at + s.n * interval '10 hours'
            WHEN s.n = 1 AND i.k % 3 = 0 THEN i.at + interval '50 minutes' END,
       CASE WHEN i.place = 'done' AND s.n = 2 AND i.k % 20 = 9 THEN 'Sent back: please add the second offer.'
            WHEN s.n = 1 AND (i.place = 'done' OR i.k % 3 = 0) THEN 'Checked against the budget.' END,
       jsonb_build_object('slaHours', (ARRAY[336, 12, 720, 168, 1008, 24, 504, 840])[1 + i.k % 8]),
       i.at
FROM inbox53_item i CROSS JOIN generate_series(1, 2) s(n)
WHERE EXISTS (SELECT 1 FROM workflow_approvals a WHERE a.id = i.id)
ON CONFLICT DO NOTHING;

INSERT INTO workflow_approval_comments (id, "companyId", "approvalId", "authorId", "authorName", body, metadata, "createdAt")
SELECT md5('cmt53' || i.id::text)::uuid, :company, i.id::text, i.colleague, i.colleague_name,
       (ARRAY['The figures match the last order. Fine from my side.',
              'Please decide this week, the supplier holds the price until Friday.',
              'I spoke to the team, the dates are agreed.',
              'The attachment follows today.'])[1 + i.k % 4],
       '{"seed":"DEMO-INBOX"}', i.at + interval '40 minutes'
FROM inbox53_item i WHERE i.k % 2 = 0
ON CONFLICT DO NOTHING;

-- Sample queue items loaded before seed 33 was corrected point to pages that do not exist.
UPDATE workflow_pending_approvals q SET "moduleUrl" = f.page
FROM (VALUES ('/quality/gates', '/quality/inspections'),
             ('/projects/documents', '/project-management/documents'),
             ('/hr/expenses', '/hr/expenses/expense-management/pending-approvals'),
             ('/sales/boq', '/estimation/boq')) AS f(old, page)
WHERE q."companyId" = :company AND q."moduleUrl" = f.old;
