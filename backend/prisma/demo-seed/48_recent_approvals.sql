-- Demo seed — approvals of the last quarter, for the workflow overview, SLA
-- and delay screens (file 33 has a handful with fixed, older dates).
-- companyId anchors to core_companies row b3000000-0000-4000-8000-000000000001.
-- 66 approvals: five still open (one near its deadline, one past it), the rest
-- decided, about one in four late. Needs the projects (20-22) and employees
-- (09) of the earlier files.
-- Safe to run again: ids are fixed and existing rows are left as they are.
-- Dates are relative to the day the file runs.
\set company '''b3000000-0000-4000-8000-000000000001'''

CREATE TEMP TABLE demo_approval ON COMMIT DROP AS
WITH kinds (kind, type, description, ref, sla, approver1, role1, approver2, role2) AS (
  VALUES
    (0, 'purchase-requisition', 'Purchase requisition for SS-304 sheets', 'PR', 24, 'EMP0014', 'procurement_manager', 'EMP0015', 'finance_manager'),
    (1, 'design', 'Kitchen layout drawing sign-off', 'DRW', 48, 'EMP0003', 'design_head', 'EMP0001', 'project_manager'),
    (2, 'boq', 'Bill of quantities freeze', 'BOQ', 24, 'EMP0002', 'sales_manager', 'EMP0015', 'finance_manager'),
    (3, 'qc', 'Final inspection release', 'QC', 24, 'EMP0008', 'qc_inspector', 'EMP0003', 'quality_head'),
    (4, 'payment', 'Milestone payment release', 'PAY', 48, 'EMP0015', 'finance_manager', 'EMP0017', 'general_manager'),
    (5, 'document', 'Installation method statement', 'DOC', 24, 'EMP0001', 'project_manager', 'EMP0017', 'general_manager'),
    (6, 'client_drawing', 'Client drawing revision', 'CDR', 48, 'EMP0003', 'design_head', 'EMP0002', 'sales_manager')
), timed AS (
  SELECT n, k.*,
         date_trunc('minute', now()::timestamp) - CASE
           WHEN n <= 5 THEN (ARRAY[4, 9, 42, 30, 76])[n] * interval '1 hour'
           ELSE interval '60 hours' + (n - 5) * interval '33 hours'
         END AS created,
         n <= 5 AS is_open,
         n > 5 AND n % 11 = 0 AS is_rejected,
         -- share of the deadline each approver used; above 1 is late
         CASE WHEN n % 6 = 0 THEN 1.3 + (n % 5) * 0.3 ELSE 0.15 + (n * 7 % 10) * 0.08 END AS used1,
         CASE WHEN n % 8 = 0 THEN 1.2 + (n % 7) * 0.2 ELSE 0.1 + (n * 3 % 10) * 0.08 END AS used2
  FROM generate_series(1, 66) AS n
  JOIN kinds k ON k.kind = (n * 5 + n / 7) % 7
), decided AS (
  SELECT t.*,
         LEAST(created + used1 * sla * interval '1 hour', now()::timestamp - interval '2 hours') AS decided1
  FROM timed t
)
SELECT d.*,
       LEAST(decided1 + used2 * sla * interval '1 hour', now()::timestamp - interval '1 hour') AS decided2,
       md5('demo-approval-' || n)::uuid AS id
FROM decided d;

CREATE TEMP TABLE demo_project ON COMMIT DROP AS
SELECT array_agg(id::text ORDER BY project_code) AS ids
FROM projects
WHERE "companyId" = :company AND project_code LIKE 'PRJ-2026-%';

INSERT INTO workflow_approvals
  (id, "companyId", "projectId", "approvalType", "referenceId", "workflowType", "currentStep",
   status, "createdBy", "completedAt", description, metadata, "createdAt")
SELECT id, :company,
       (SELECT ids[1 + n % array_length(ids, 1)] FROM demo_project),
       type, ref || '-DEMO-' || lpad((400 + n)::text, 4, '0'), 'sequential',
       CASE WHEN is_open OR is_rejected THEN 1 ELSE 2 END,
       CASE WHEN is_open THEN 'pending' WHEN is_rejected THEN 'rejected' ELSE 'approved' END,
       (ARRAY['EMP0001', 'EMP0002', 'EMP0003', 'EMP0008', 'EMP0014'])[1 + n % 5],
       CASE WHEN is_open THEN NULL WHEN is_rejected THEN decided1 ELSE decided2 END,
       description, '{"seed":"DEMO-RECENT"}', created
FROM demo_approval
ON CONFLICT DO NOTHING;

INSERT INTO approval_steps
  (id, "companyId", "approvalId", "stepNumber", "approverId", "approverRole", status,
   "decidedAt", comments, metadata, "createdAt")
SELECT md5('demo-approval-' || n || '-1')::uuid, :company, id, 1, approver1, role1,
       CASE WHEN is_open THEN 'pending' WHEN is_rejected THEN 'rejected' ELSE 'approved' END,
       CASE WHEN NOT is_open THEN decided1 END,
       CASE
         WHEN is_open THEN NULL
         WHEN is_rejected THEN 'Sent back: the attached revision is out of date.'
         WHEN used1 > 1 THEN (ARRAY[
           'Waited for a corrected attachment before signing.',
           'Approver was on site; signed on return.',
           'On leave; signed on the first day back.',
           'Figures had to be rechecked with the requester.'])[1 + n / 6 % 4]
         ELSE 'Checked and approved.'
       END,
       jsonb_build_object('slaHours', sla), created
FROM demo_approval
ON CONFLICT DO NOTHING;

INSERT INTO approval_steps
  (id, "companyId", "approvalId", "stepNumber", "approverId", "approverRole", status,
   "decidedAt", comments, metadata, "createdAt")
SELECT md5('demo-approval-' || n || '-2')::uuid, :company, id, 2, approver2, role2,
       CASE WHEN is_open OR is_rejected THEN 'pending' ELSE 'approved' END,
       CASE WHEN NOT is_open AND NOT is_rejected THEN decided2 END,
       CASE
         WHEN is_open OR is_rejected THEN NULL
         WHEN used2 > 1 THEN (ARRAY[
           'Held until the weekly review meeting.',
           'Asked for a clarification, which came late.',
           'Month-end closing took priority.'])[1 + n / 8 % 3]
         ELSE 'Approved.'
       END,
       jsonb_build_object('slaHours', sla), created
FROM demo_approval
ON CONFLICT DO NOTHING;
