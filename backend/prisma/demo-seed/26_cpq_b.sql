-- Demo seed — CPQ part B (approvals, contracts, proposals, documents, guided selling,
-- recommendations, integrations, notifications, permissions) for B3 MACBIS.
-- companyId anchors to core_companies row b3000000-0000-4000-8000-000000000001.
-- Idempotent: every table is cleared for this company first (delete predicate is
-- "companyId" = :company), then re-inserted with fixed dcb000xx-* UUIDs.
-- Cross-file references: cpq_quotes (QTE-DEMO-*) and cpq_products (dc9a0000-*) are
-- seeded by 25_cpq_a and applied before this file; quote ids are resolved via
-- subselects with COALESCE fallbacks so this file also validates standalone.
\set company '''b3000000-0000-4000-8000-000000000001'''

-- ============================================================================
-- 2. Approval matrix (discount / value escalation rules)
-- ============================================================================
DELETE FROM cpq_approval_matrix WHERE "companyId" = :company;
INSERT INTO cpq_approval_matrix
  (id, "companyId", name, description, condition, "requiredApprovers", priority,
   "isActive", "createdAt", "updatedAt")
VALUES
  ('dcb00002-0000-4000-8000-000000000001', :company, 'Discount 10-20 percent', 'Quote discounts between 10 and 20 percent need a manager''s sign-off.',
   '{"type":"discount_percent","operator":"between","value":[10,20]}', '[{"role":"MANAGER","count":1}]', 'medium', true, '2025-10-04 09:00:00', '2025-10-04 09:00:00'),
  ('dcb00002-0000-4000-8000-000000000002', :company, 'Discount above 20 percent', 'Discounts above 20 percent need a manager and an executive.',
   '{"type":"discount_percent","operator":"greater_than","value":20}', '[{"role":"MANAGER","count":1},{"role":"EXECUTIVE","count":1}]', 'high', true, '2025-10-04 09:05:00', '2025-10-04 09:05:00'),
  ('dcb00002-0000-4000-8000-000000000003', :company, 'Quote value above 150k', 'High-value quotes need an executive''s sign-off.',
   '{"type":"deal_value","operator":"greater_than","value":150000}', '[{"role":"EXECUTIVE","count":1}]', 'high', true, '2025-10-04 09:10:00', '2026-02-15 14:00:00');

-- ============================================================================
-- 4. Approval items (generic approval queues)
-- ============================================================================
DELETE FROM cpq_approval_items WHERE "companyId" = :company;
INSERT INTO cpq_approval_items
  (id, "companyId", category, reference, title, "customerName", value, "requestedBy", status,
   priority, reason, "dueDate", payload, "createdAt", "updatedAt")
VALUES
  ('dcb0000e-0000-4000-8000-000000000001', :company, 'quote', 'QTE-DEMO-0005', 'Banquet kitchen line — final quote sign-off', 'Bayside Convention Center', 410000, 'Sunita Rao', 'pending', 'high',
   'Quote value exceeds 150k threshold; director approval outstanding.', '2026-09-12 17:00:00', '{"discountPercentage":9.5,"marginPercentage":24.1}', '2026-08-21 09:35:00', '2026-08-21 09:35:00'),
  ('dcb0000e-0000-4000-8000-000000000002', :company, 'discount', 'QTE-DEMO-0006', '14 percent discount — Campus Dining refresh', 'Campus Dining Co-op', 96000, 'Ajay Pillai', 'pending', 'medium',
   'Above the 10 percent manager band.', '2026-09-15 17:00:00', '{"requestedDiscount":14,"standardDiscount":10}', '2026-09-08 11:30:00', '2026-09-08 11:30:00'),
  ('dcb0000e-0000-4000-8000-000000000003', :company, 'contract', 'DEMO-CTR-2026-004', 'Master agreement renewal — Golden Spoon', 'Golden Spoon Franchises', 480000, 'Amit Verma', 'pending', 'high',
   'Renewal with revised rebate schedule; needs legal and finance.', '2026-09-20 17:00:00', '{"termMonths":24,"autoRenewal":true}', '2026-09-01 10:00:00', '2026-09-05 09:00:00'),
  ('dcb0000e-0000-4000-8000-000000000004', :company, 'legal', 'DEMO-CTR-2026-002', 'Liability cap redline — Metro Hospital', 'Metro Hospital Kitchens', 300000, 'Suresh Patel', 'approved', 'high',
   'Customer requested liability cap at 2x contract value; legal accepted with carve-outs.', '2026-02-10 17:00:00', '{"redlines":3,"acceptedRedlines":2}', '2026-02-02 09:00:00', '2026-02-09 16:30:00'),
  ('dcb0000e-0000-4000-8000-000000000005', :company, 'executive', 'QTE-DEMO-0001', 'Cruise galley fitout — exec visibility', 'Fjordline Cruises USA', 415000, 'Priya Sharma', 'approved', 'urgent',
   'Largest single quote of FY26 Q2; flagged for executive dashboard.', '2025-11-10 17:00:00', '{"vpNotified":true}', '2025-11-06 12:00:00', '2025-11-08 10:00:00'),
  ('dcb0000e-0000-4000-8000-000000000006', :company, 'discount', 'QTE-DEMO-0003', '22 percent discount — Big Sky Steakhouse', 'Big Sky Steakhouse', 36000, 'Deepak Joshi', 'rejected', 'low',
   'Requested discount breaches floor price.', '2026-01-16 17:00:00', '{"requestedDiscount":22,"maxOffered":15}', '2026-01-12 10:00:00', '2026-01-14 10:10:00'),
  ('dcb0000e-0000-4000-8000-000000000007', :company, 'proposal', 'DEMO-PRP-2026-003', 'Proposal review — Lakeside Resort spa cafe', 'Lakeside Resort & Spa', 118000, 'Anita Desai', 'approved', 'medium',
   'Content and pricing reviewed; case studies attached.', '2026-04-05 17:00:00', '{"sectionsReviewed":6}', '2026-04-01 09:30:00', '2026-04-03 15:45:00'),
  ('dcb0000e-0000-4000-8000-000000000008', :company, 'quote', 'QTE-DEMO-0002', 'Aurelia Grand Hotel kitchen refresh', 'Aurelia Grand Hotel', 388000, 'Kiran Reddy', 'escalated', 'high',
   'Manager SLA of 24h exceeded; auto-escalated to director.', '2025-12-03 17:00:00', '{"escalatedAt":"2025-12-02T09:00:00Z"}', '2025-12-01 14:25:00', '2025-12-02 09:00:00');

-- ============================================================================
-- 6. Contract templates
-- ============================================================================
DELETE FROM cpq_contract_templates WHERE "companyId" = :company;
INSERT INTO cpq_contract_templates
  (id, "companyId", name, description, "contractType", "isActive", "isDefault", clauses,
   "defaultTermMonths", "usageCount", "createdBy", "createdAt", "updatedAt")
VALUES
  ('dcb00003-0000-4000-8000-000000000001', :company, 'Standard Equipment Supply Agreement', 'Default supply contract for kitchen equipment orders.', 'standard', true, true,
   '["dcb00004-0000-4000-8000-000000000001","dcb00004-0000-4000-8000-000000000002","dcb00004-0000-4000-8000-000000000003","dcb00004-0000-4000-8000-000000000005","dcb00004-0000-4000-8000-000000000008"]',
   12, 14, 'Suresh Patel', '2025-10-06 09:00:00', '2026-03-01 10:00:00'),
  ('dcb00003-0000-4000-8000-000000000002', :company, 'Master Supply Agreement (Multi-Site)', 'Framework agreement for franchise and hotel groups with call-off orders.', 'master_agreement', true, false,
   '["dcb00004-0000-4000-8000-000000000001","dcb00004-0000-4000-8000-000000000002","dcb00004-0000-4000-8000-000000000004","dcb00004-0000-4000-8000-000000000005","dcb00004-0000-4000-8000-000000000006","dcb00004-0000-4000-8000-000000000008"]',
   24, 5, 'Suresh Patel', '2025-10-06 09:30:00', '2025-10-06 09:30:00'),
  ('dcb00003-0000-4000-8000-000000000003', :company, 'Installation Services SOW', 'Statement of work for site installation and commissioning services.', 'sow', true, false,
   '["dcb00004-0000-4000-8000-000000000003","dcb00004-0000-4000-8000-000000000005","dcb00004-0000-4000-8000-000000000007"]',
   6, 8, 'Anita Desai', '2025-10-07 11:00:00', '2025-10-07 11:00:00'),
  ('dcb00003-0000-4000-8000-000000000004', :company, 'Service Contract Renewal', 'Renewal template for annual maintenance and service contracts.', 'renewal', true, false,
   '["dcb00004-0000-4000-8000-000000000002","dcb00004-0000-4000-8000-000000000007","dcb00004-0000-4000-8000-000000000008"]',
   12, 6, 'Suresh Patel', '2025-10-08 10:00:00', '2025-10-08 10:00:00'),
  ('dcb00003-0000-4000-8000-000000000005', :company, 'Contract Amendment', 'Amendment template for scope or pricing changes on live contracts.', 'amendment', true, false,
   '["dcb00004-0000-4000-8000-000000000001","dcb00004-0000-4000-8000-000000000006"]',
   0, 3, 'Suresh Patel', '2025-10-08 10:30:00', '2025-10-08 10:30:00');

-- ============================================================================
-- 7. Contract clauses
-- ============================================================================
DELETE FROM cpq_contract_clauses WHERE "companyId" = :company;
INSERT INTO cpq_contract_clauses
  (id, "companyId", name, content, category, tags, "clauseType", "isActive", "usageCount",
   "createdBy", "approvedBy", "createdAt", "updatedAt")
VALUES
  ('dcb00004-0000-4000-8000-000000000001', :company, 'Payment Terms', 'Invoices are due within thirty (30) days of invoice date unless otherwise stated on the order form. Late payments accrue interest at 1.5 percent per month.', 'Commercial', '["payment","finance"]', 'standard', true, 22, 'Suresh Patel', 'Meera Nair', '2025-10-05 09:00:00', '2025-10-05 09:00:00'),
  ('dcb00004-0000-4000-8000-000000000002', :company, 'Equipment Warranty', 'Seller warrants all equipment against defects in material and workmanship for twelve (12) months from commissioning or fifteen (15) months from delivery, whichever occurs first.', 'Warranty', '["warranty","service"]', 'standard', true, 20, 'Suresh Patel', 'Priya Sharma', '2025-10-05 09:10:00', '2025-10-05 09:10:00'),
  ('dcb00004-0000-4000-8000-000000000003', :company, 'Delivery and Risk of Loss', 'Delivery is DAP customer site. Risk of loss transfers on delivery; title transfers on payment in full. Delivery dates are estimates and subject to site readiness.', 'Logistics', '["delivery","incoterms"]', 'standard', true, 18, 'Suresh Patel', 'Priya Sharma', '2025-10-05 09:20:00', '2025-10-05 09:20:00'),
  ('dcb00004-0000-4000-8000-000000000004', :company, 'Volume Rebate Schedule', 'Buyer earns a rebate of 2 percent on annual call-off volume above 250,000 USD and 4 percent above 500,000 USD, credited quarterly in arrears.', 'Commercial', '["rebate","master-agreement"]', 'optional', true, 4, 'Amit Verma', 'Meera Nair', '2025-10-05 09:30:00', '2026-01-20 12:00:00'),
  ('dcb00004-0000-4000-8000-000000000005', :company, 'Limitation of Liability', 'Except for gross negligence or willful misconduct, aggregate liability of either party shall not exceed the total contract value. Neither party is liable for indirect or consequential damages.', 'Legal', '["liability"]', 'legal_required', true, 25, 'Suresh Patel', 'Suresh Patel', '2025-10-05 09:40:00', '2026-02-09 16:00:00'),
  ('dcb00004-0000-4000-8000-000000000006', :company, 'Termination for Convenience', 'Either party may terminate on ninety (90) days written notice. Buyer shall pay for all equipment delivered and work performed through the effective date of termination.', 'Legal', '["termination"]', 'legal_required', true, 9, 'Suresh Patel', 'Suresh Patel', '2025-10-05 09:50:00', '2025-10-05 09:50:00'),
  ('dcb00004-0000-4000-8000-000000000007', :company, 'Service Level — Response Times', 'For active service contracts, Seller responds to critical equipment failures within four (4) business hours and provides on-site attendance within one (1) business day in metro areas.', 'Service', '["sla","after-sales"]', 'optional', true, 7, 'Anita Desai', 'Priya Sharma', '2025-10-05 10:00:00', '2025-10-05 10:00:00'),
  ('dcb00004-0000-4000-8000-000000000008', :company, 'Confidentiality', 'Each party shall keep the terms of this agreement and any non-public information received from the other party confidential for a period of three (3) years after termination.', 'Legal', '["confidentiality"]', 'legal_required', true, 24, 'Suresh Patel', 'Suresh Patel', '2025-10-05 10:10:00', '2025-10-05 10:10:00');

-- ============================================================================
-- 8. Contracts
-- ============================================================================
DELETE FROM cpq_contracts WHERE "companyId" = :company;
INSERT INTO cpq_contracts
  (id, "companyId", "contractNumber", name, "customerId", "customerName", "quoteId", "proposalId", status,
   "templateId", "contractType", "totalValue", currency, "startDate", "endDate", "termMonths", "autoRenewal",
   "renewalNoticeDays", clauses, signatories, "createdBy", "approvedBy", "approvedAt", "approvalNotes",
   version, "createdAt", "updatedAt")
VALUES
  ('dcb00009-0000-4000-8000-000000000001', :company, 'DEMO-CTR-2026-001', 'Fjordline Cruises — Galley Fitout Supply', COALESCE((SELECT id::text FROM crm_leads WHERE company='Fjordline Cruises USA' LIMIT 1),'demo-lead-fjordline'), 'Fjordline Cruises USA',
   (SELECT id::text FROM cpq_quotes WHERE "quoteNumber"='QTE-DEMO-0001' LIMIT 1), 'dcb0000a-0000-4000-8000-000000000001', 'Active', 'dcb00003-0000-4000-8000-000000000001', 'standard', 415000, 'USD',
   '2025-12-15', '2026-12-14', 12, false, 60, '["dcb00004-0000-4000-8000-000000000001","dcb00004-0000-4000-8000-000000000002","dcb00004-0000-4000-8000-000000000003","dcb00004-0000-4000-8000-000000000005"]',
   '[{"name":"Ingrid Sorensen","role":"F&B Director","party":"customer","signedAt":"2025-12-10"},{"name":"Priya Sharma","role":"Sales Director","party":"seller","signedAt":"2025-12-09"}]',
   'Amit Verma', 'Priya Sharma', '2025-12-05 15:00:00', 'Approved after legal review of maritime supply terms.', 1, '2025-11-28 10:00:00', '2025-12-15 09:00:00'),
  ('dcb00009-0000-4000-8000-000000000002', :company, 'DEMO-CTR-2026-002', 'Metro Hospital Kitchens — Equipment Supply', COALESCE((SELECT id::text FROM crm_customers WHERE "customerName"='Metro Hospital Kitchens' AND "companyId"=:company LIMIT 1),'demo-cust-metro'), 'Metro Hospital Kitchens',
   NULL, NULL, 'Fully Signed', 'dcb00003-0000-4000-8000-000000000001', 'standard', 300000, 'USD',
   '2026-03-01', '2027-02-28', 12, true, 90, '["dcb00004-0000-4000-8000-000000000001","dcb00004-0000-4000-8000-000000000002","dcb00004-0000-4000-8000-000000000005","dcb00004-0000-4000-8000-000000000008"]',
   '[{"name":"Dr. Karen Ng","role":"Facilities Director","party":"customer","signedAt":"2026-02-20"},{"name":"Priya Sharma","role":"Sales Director","party":"seller","signedAt":"2026-02-19"}]',
   'Ravi Menon', 'Suresh Patel', '2026-02-12 11:00:00', 'Liability cap amended to 2x contract value with carve-outs.', 2, '2026-02-01 09:00:00', '2026-02-20 16:00:00'),
  ('dcb00009-0000-4000-8000-000000000003', :company, 'DEMO-CTR-2026-003', 'St. Aldric Medical — Kitchen Modernisation', COALESCE((SELECT id::text FROM crm_leads WHERE company='St. Aldric Medical Center' LIMIT 1),'demo-lead-staldric'), 'St. Aldric Medical Center',
   (SELECT id::text FROM cpq_quotes WHERE "quoteNumber"='QTE-DEMO-0004' LIMIT 1), NULL, 'Active', 'dcb00003-0000-4000-8000-000000000001', 'standard', 265000, 'USD',
   '2026-04-01', '2027-03-31', 12, false, 60, '["dcb00004-0000-4000-8000-000000000001","dcb00004-0000-4000-8000-000000000002","dcb00004-0000-4000-8000-000000000003","dcb00004-0000-4000-8000-000000000005"]',
   '[{"name":"Grace Kim","role":"COO","party":"customer","signedAt":"2026-03-25"},{"name":"Rajesh Kumar","role":"Sales Manager","party":"seller","signedAt":"2026-03-24"}]',
   'Ravi Menon', 'Rajesh Kumar', '2026-03-18 14:00:00', 'Standard terms; healthcare hygiene addendum attached.', 1, '2026-03-10 09:30:00', '2026-04-01 08:00:00'),
  ('dcb00009-0000-4000-8000-000000000004', :company, 'DEMO-CTR-2026-004', 'Golden Spoon Franchises — Master Supply Renewal', COALESCE((SELECT id::text FROM crm_customers WHERE "customerName"='Golden Spoon Franchises' AND "companyId"=:company LIMIT 1),'demo-cust-goldenspoon'), 'Golden Spoon Franchises',
   NULL, NULL, 'Pending Approval', 'dcb00003-0000-4000-8000-000000000002', 'master_agreement', 480000, 'USD',
   '2026-10-01', '2028-09-30', 24, true, 90, '["dcb00004-0000-4000-8000-000000000001","dcb00004-0000-4000-8000-000000000002","dcb00004-0000-4000-8000-000000000004","dcb00004-0000-4000-8000-000000000005","dcb00004-0000-4000-8000-000000000006","dcb00004-0000-4000-8000-000000000008"]',
   '[{"name":"Priya Shah","role":"Head of Procurement","party":"customer"},{"name":"Vikram Singh","role":"VP Sales","party":"seller"}]',
   'Amit Verma', NULL, NULL, NULL, 3, '2026-08-25 10:00:00', '2026-09-02 09:45:00'),
  ('dcb00009-0000-4000-8000-000000000005', :company, 'DEMO-CTR-2026-005', 'Harbour Grill — Installation Services SOW', COALESCE((SELECT id::text FROM crm_customers WHERE "customerName"='Harbour Grill Restaurants' AND "companyId"=:company LIMIT 1),'demo-cust-harbourgrill'), 'Harbour Grill Restaurants',
   NULL, NULL, 'Sent for Signature', 'dcb00003-0000-4000-8000-000000000003', 'sow', 187500, 'USD',
   '2026-10-01', '2027-03-31', 6, false, 30, '["dcb00004-0000-4000-8000-000000000003","dcb00004-0000-4000-8000-000000000005","dcb00004-0000-4000-8000-000000000007"]',
   '[{"name":"Marcus Lee","role":"Head of Operations","party":"customer"},{"name":"Rajesh Kumar","role":"Sales Manager","party":"seller","signedAt":"2026-09-05"}]',
   'Kiran Reddy', 'Rajesh Kumar', '2026-09-04 13:00:00', 'Install schedule confirmed with ops.', 1, '2026-08-27 09:00:00', '2026-09-05 10:30:00'),
  ('dcb00009-0000-4000-8000-000000000006', :company, 'DEMO-CTR-2026-006', 'Blue Fig Hotels — Service Contract Draft', COALESCE((SELECT id::text FROM crm_customers WHERE "customerName"='Blue Fig Hotels Group' AND "companyId"=:company LIMIT 1),'demo-cust-bluefig'), 'Blue Fig Hotels Group',
   NULL, NULL, 'Draft', 'dcb00003-0000-4000-8000-000000000004', 'renewal', 96000, 'USD',
   '2027-01-01', '2027-12-31', 12, true, 60, '["dcb00004-0000-4000-8000-000000000002","dcb00004-0000-4000-8000-000000000007","dcb00004-0000-4000-8000-000000000008"]',
   NULL, 'Sunita Rao', NULL, NULL, NULL, 1, '2026-09-08 14:20:00', '2026-09-08 14:20:00');

-- ============================================================================
-- 9. Proposal templates
-- ============================================================================
DELETE FROM cpq_proposal_templates WHERE "companyId" = :company;
INSERT INTO cpq_proposal_templates
  (id, "companyId", name, description, category, "isActive", "isDefault", sections, styling,
   "defaultCoverLetter", "defaultFooter", "usageCount", "createdBy", "createdAt", "updatedAt")
VALUES
  ('dcb00010-0000-4000-8000-000000000001', :company, 'Standard Kitchen Proposal', 'Default proposal layout for single-site kitchen equipment deals.', 'Standard', true, true,
   '[{"order":1,"title":"Executive Summary"},{"order":2,"title":"Proposed Solution"},{"order":3,"title":"Equipment Schedule"},{"order":4,"title":"Pricing"},{"order":5,"title":"Delivery and Installation"},{"order":6,"title":"Terms"}]',
   '{"primaryColor":"#1f4e79","font":"Inter","logoPosition":"top-left"}', 'Thank you for the opportunity to propose a complete kitchen solution for your site.', 'B3 MACBIS — Commercial Kitchen Solutions', 19, 'Anita Desai', '2025-10-10 09:00:00', '2026-02-01 10:00:00'),
  ('dcb00010-0000-4000-8000-000000000002', :company, 'Enterprise Multi-Site Proposal', 'Layout for hotel groups and franchise chains with rollout plans.', 'Enterprise', true, false,
   '[{"order":1,"title":"Executive Summary"},{"order":2,"title":"Rollout Plan"},{"order":3,"title":"Standardised Equipment Packages"},{"order":4,"title":"Volume Pricing"},{"order":5,"title":"Service and SLA"},{"order":6,"title":"Case Studies"},{"order":7,"title":"Terms"}]',
   '{"primaryColor":"#0e2a47","font":"Inter","logoPosition":"top-center"}', 'We are pleased to present a standardised multi-site kitchen program.', 'B3 MACBIS — Commercial Kitchen Solutions', 6, 'Anita Desai', '2025-10-10 09:30:00', '2025-10-10 09:30:00'),
  ('dcb00010-0000-4000-8000-000000000003', :company, 'Healthcare Facility Proposal', 'Includes hygiene compliance and HACCP sections for hospitals and senior living.', 'Healthcare', true, false,
   '[{"order":1,"title":"Executive Summary"},{"order":2,"title":"Hygiene and HACCP Compliance"},{"order":3,"title":"Proposed Solution"},{"order":4,"title":"Pricing"},{"order":5,"title":"Service and SLA"},{"order":6,"title":"Terms"}]',
   '{"primaryColor":"#0f6d5c","font":"Inter","logoPosition":"top-left"}', 'Our proposal addresses your clinical nutrition and food-safety requirements.', 'B3 MACBIS — Commercial Kitchen Solutions', 4, 'Anita Desai', '2025-10-11 11:00:00', '2025-10-11 11:00:00'),
  ('dcb00010-0000-4000-8000-000000000004', :company, 'Marine and Cruise Proposal', 'Galley fitout layout with marine certification and weight schedules.', 'Marine', true, false,
   '[{"order":1,"title":"Executive Summary"},{"order":2,"title":"Galley Layout"},{"order":3,"title":"Marine Certifications"},{"order":4,"title":"Equipment Schedule"},{"order":5,"title":"Pricing"},{"order":6,"title":"Terms"}]',
   '{"primaryColor":"#123b5e","font":"Inter","logoPosition":"top-left"}', 'A complete galley program engineered for marine service conditions.', 'B3 MACBIS — Commercial Kitchen Solutions', 2, 'Anita Desai', '2025-10-12 10:00:00', '2025-10-12 10:00:00'),
  ('dcb00010-0000-4000-8000-000000000005', :company, 'Quick Quote Cover Proposal', 'Lightweight two-page proposal wrapper for small SMB quotes.', 'SMB', true, false,
   '[{"order":1,"title":"Summary"},{"order":2,"title":"Pricing"},{"order":3,"title":"Terms"}]',
   '{"primaryColor":"#333333","font":"Inter","logoPosition":"top-left"}', 'Please find our quotation summary below.', 'B3 MACBIS — Commercial Kitchen Solutions', 11, 'Kiran Reddy', '2025-10-12 10:30:00', '2025-10-12 10:30:00');

-- ============================================================================
-- 10. Proposals
-- ============================================================================
DELETE FROM cpq_proposals WHERE "companyId" = :company;
INSERT INTO cpq_proposals
  (id, "companyId", "proposalNumber", name, "customerId", "customerName", "quoteId", status, "templateId",
   "coverLetter", "executiveSummary", sections, "totalValue", currency, "proposalDate", "expirationDate",
   "validityDays", "requiresSignature", "viewCount", "lastViewedAt", "createdBy", "approvedBy", "approvedAt",
   "sentAt", "sentBy", "customerResponseAt", "customerFeedback", "createdAt", "updatedAt")
VALUES
  ('dcb0000a-0000-4000-8000-000000000001', :company, 'DEMO-PRP-2026-001', 'Fjordline Cruises — Full Galley Fitout', COALESCE((SELECT id::text FROM crm_leads WHERE company='Fjordline Cruises USA' LIMIT 1),'demo-lead-fjordline'), 'Fjordline Cruises USA',
   (SELECT id::text FROM cpq_quotes WHERE "quoteNumber"='QTE-DEMO-0001' LIMIT 1), 'Accepted', 'dcb00010-0000-4000-8000-000000000004',
   'Thank you for inviting B3 MACBIS to propose the galley program for your two refit vessels.', 'A complete marine-certified galley fitout covering hot line, cold rooms, warewashing and pastry sections, delivered dockside in two phases.',
   '[{"title":"Executive Summary"},{"title":"Galley Layout"},{"title":"Marine Certifications"},{"title":"Equipment Schedule"},{"title":"Pricing"},{"title":"Terms"}]',
   415000, 'USD', '2025-11-10', '2025-12-10', 30, true, 9, '2025-11-24 15:30:00', 'Amit Verma', 'Priya Sharma', '2025-11-09 17:00:00',
   '2025-11-10 09:00:00', 'Amit Verma', '2025-11-25 10:00:00', 'Accepted phase plan; requested dockside delivery windows be contractual.', '2025-11-07 09:00:00', '2025-11-25 10:05:00'),
  ('dcb0000a-0000-4000-8000-000000000002', :company, 'DEMO-PRP-2026-002', 'Aurelia Grand Hotel — Banquet Kitchen Refresh', COALESCE((SELECT id::text FROM crm_leads WHERE company='Aurelia Grand Hotel' LIMIT 1),'demo-lead-aurelia'), 'Aurelia Grand Hotel',
   (SELECT id::text FROM cpq_quotes WHERE "quoteNumber"='QTE-DEMO-0002' LIMIT 1), 'Accepted', 'dcb00010-0000-4000-8000-000000000001',
   'We appreciate the walkthrough of your banquet operation and present the refreshed line below.', 'Replacement of the hot line and warewashing corridor with high-efficiency combi and conveyor systems, phased over closed weeks.',
   '[{"title":"Executive Summary"},{"title":"Proposed Solution"},{"title":"Equipment Schedule"},{"title":"Pricing"},{"title":"Delivery and Installation"},{"title":"Terms"}]',
   388000, 'USD', '2025-12-03', '2026-01-02', 30, true, 6, '2025-12-16 11:00:00', 'Kiran Reddy', 'Rajesh Kumar', '2025-12-02 16:00:00',
   '2025-12-03 09:30:00', 'Kiran Reddy', '2025-12-17 09:00:00', 'Signed after discount approval; install to start February.', '2025-12-01 15:00:00', '2025-12-17 09:05:00'),
  ('dcb0000a-0000-4000-8000-000000000003', :company, 'DEMO-PRP-2026-003', 'Lakeside Resort — Spa Cafe Kitchen', COALESCE((SELECT id::text FROM crm_customers WHERE "customerName"='Lakeside Resort & Spa' AND "companyId"=:company LIMIT 1),'demo-cust-lakeside'), 'Lakeside Resort & Spa',
   NULL, 'Viewed', 'dcb00010-0000-4000-8000-000000000001',
   'Following our site survey of the new spa wing, we propose the compact cafe kitchen below.', 'A compact all-electric cafe kitchen with induction line, blast chiller and undercounter refrigeration sized for the spa wing.',
   '[{"title":"Executive Summary"},{"title":"Proposed Solution"},{"title":"Equipment Schedule"},{"title":"Pricing"},{"title":"Delivery and Installation"},{"title":"Terms"}]',
   118000, 'USD', '2026-04-06', '2026-05-06', 30, false, 4, '2026-04-18 14:20:00', 'Anita Desai', 'Rajesh Kumar', '2026-04-03 16:00:00',
   '2026-04-06 10:00:00', 'Anita Desai', NULL, NULL, '2026-04-01 09:00:00', '2026-04-18 14:25:00'),
  ('dcb0000a-0000-4000-8000-000000000004', :company, 'DEMO-PRP-2026-004', 'St. Aldric Medical — Kitchen Modernisation', COALESCE((SELECT id::text FROM crm_leads WHERE company='St. Aldric Medical Center' LIMIT 1),'demo-lead-staldric'), 'St. Aldric Medical Center',
   (SELECT id::text FROM cpq_quotes WHERE "quoteNumber"='QTE-DEMO-0004' LIMIT 1), 'Accepted', 'dcb00010-0000-4000-8000-000000000003',
   'Thank you for the detailed brief on your patient meal service upgrade.', 'HACCP-compliant cook-chill line with combi ovens, blast chillers and tray-line refrigeration for 600 patient meals per service.',
   '[{"title":"Executive Summary"},{"title":"Hygiene and HACCP Compliance"},{"title":"Proposed Solution"},{"title":"Pricing"},{"title":"Service and SLA"},{"title":"Terms"}]',
   265000, 'USD', '2026-03-05', '2026-04-04', 30, true, 7, '2026-03-19 10:00:00', 'Ravi Menon', 'Rajesh Kumar', '2026-03-04 15:00:00',
   '2026-03-05 09:00:00', 'Ravi Menon', '2026-03-20 11:00:00', 'Accepted; contract signed late March.', '2026-03-02 10:00:00', '2026-03-20 11:05:00'),
  ('dcb0000a-0000-4000-8000-000000000005', :company, 'DEMO-PRP-2026-005', 'Northgate School District — Cafeteria Program', COALESCE((SELECT id::text FROM crm_leads WHERE company='Northgate School District' LIMIT 1),'demo-lead-northgate'), 'Northgate School District',
   NULL, 'Rejected', 'dcb00010-0000-4000-8000-000000000002',
   'We propose a standardised cafeteria equipment package across your six school sites.', 'Standardised serving lines, dishwashing systems and walk-in refrigeration across six sites with summer-break installation.',
   '[{"title":"Executive Summary"},{"title":"Rollout Plan"},{"title":"Standardised Equipment Packages"},{"title":"Volume Pricing"},{"title":"Service and SLA"},{"title":"Terms"}]',
   96000, 'USD', '2026-02-10', '2026-03-12', 30, false, 3, '2026-03-01 09:30:00', 'Ajay Pillai', 'Rajesh Kumar', '2026-02-09 14:00:00',
   '2026-02-10 08:30:00', 'Ajay Pillai', '2026-03-06 15:00:00', 'Lost to lower-priced regional bidder on the public tender.', '2026-02-05 11:00:00', '2026-03-06 15:05:00'),
  ('dcb0000a-0000-4000-8000-000000000006', :company, 'DEMO-PRP-2026-006', 'Bayside Convention Center — Banquet Kitchen Line', COALESCE((SELECT id::text FROM crm_leads WHERE company='Bayside Convention Center' LIMIT 1),'demo-lead-bayside'), 'Bayside Convention Center',
   (SELECT id::text FROM cpq_quotes WHERE "quoteNumber"='QTE-DEMO-0005' LIMIT 1), 'Sent', 'dcb00010-0000-4000-8000-000000000002',
   'Following the banquet capacity study, we present the full production kitchen line below.', 'High-throughput banquet production line rated for 3,000 covers, including cook-chill, holding and mobile service equipment.',
   '[{"title":"Executive Summary"},{"title":"Rollout Plan"},{"title":"Standardised Equipment Packages"},{"title":"Volume Pricing"},{"title":"Service and SLA"},{"title":"Terms"}]',
   410000, 'USD', '2026-08-24', '2026-09-23', 30, true, 2, '2026-09-02 16:40:00', 'Sunita Rao', 'Priya Sharma', '2026-08-23 17:00:00',
   '2026-08-24 09:00:00', 'Sunita Rao', NULL, NULL, '2026-08-20 10:00:00', '2026-09-02 16:45:00'),
  ('dcb0000a-0000-4000-8000-000000000007', :company, 'DEMO-PRP-2026-007', 'Riverside Bistro — Starter Kitchen Package', COALESCE((SELECT id::text FROM crm_customers WHERE "customerName"='Riverside Bistro Chain' AND "companyId"=:company LIMIT 1),'demo-cust-riverside'), 'Riverside Bistro Chain',
   NULL, 'Draft', 'dcb00010-0000-4000-8000-000000000005',
   'Quotation summary for the Pike Street opening.', 'Starter package of range, fryer bank, prep refrigeration and warewashing for the new Pike Street location.',
   '[{"title":"Summary"},{"title":"Pricing"},{"title":"Terms"}]',
   52000, 'USD', '2026-09-09', '2026-10-09', 30, false, 0, NULL, 'Deepak Joshi', NULL, NULL,
   NULL, NULL, NULL, NULL, '2026-09-09 13:00:00', '2026-09-09 13:00:00');

-- ============================================================================
-- 11. Content library
-- ============================================================================
DELETE FROM cpq_content_library WHERE "companyId" = :company;
INSERT INTO cpq_content_library
  (id, "companyId", name, description, "contentType", category, tags, content, "fileUrl",
   "isActive", "usageCount", "createdBy", "createdAt", "updatedAt")
VALUES
  ('dcb00011-0000-4000-8000-000000000001', :company, 'Company Overview Block', 'Standard boilerplate introducing B3 MACBIS.', 'text_block', 'Boilerplate', '["intro","about"]',
   'B3 MACBIS designs, manufactures and installs commercial kitchen equipment for hospitality, healthcare, education and marine customers across North America.', NULL, true, 31, 'Anita Desai', '2025-10-14 09:00:00', '2025-10-14 09:00:00'),
  ('dcb00011-0000-4000-8000-000000000002', :company, 'Combi Oven Energy Savings Block', 'Value proposition for high-efficiency combi ovens.', 'text_block', 'Product', '["combi-oven","energy"]',
   'Our latest combi oven range reduces energy consumption by up to 28 percent versus conventional convection lines while cutting cook times by 15 percent.', NULL, true, 17, 'Anita Desai', '2025-10-14 09:20:00', '2026-01-15 10:00:00'),
  ('dcb00011-0000-4000-8000-000000000003', :company, 'Harbour Grill Case Study', 'Multi-site rollout case study with measured outcomes.', 'case_study', 'Case Study', '["hospitality","rollout"]',
   'Harbour Grill Restaurants standardised 12 kitchens on our combi and refrigeration platform, cutting service-call volume 34 percent in year one.', NULL, true, 12, 'Anita Desai', '2025-10-15 10:00:00', '2025-10-15 10:00:00'),
  ('dcb00011-0000-4000-8000-000000000004', :company, 'Metro Hospital Testimonial', 'Reference quote from healthcare facilities director.', 'testimonial', 'Testimonial', '["healthcare"]',
   'The cook-chill line was commissioned on schedule and passed our HACCP audit first time. — Dr. Karen Ng, Metro Hospital Kitchens', NULL, true, 8, 'Kiran Reddy', '2025-11-02 11:00:00', '2025-11-02 11:00:00'),
  ('dcb00011-0000-4000-8000-000000000005', :company, 'Warranty and Service Summary', 'One-paragraph summary of warranty and SLA coverage.', 'text_block', 'Service', '["warranty","sla"]',
   'All equipment carries a 12-month parts-and-labour warranty with optional service contracts offering 4-hour critical response in metro areas.', NULL, true, 23, 'Anita Desai', '2025-10-16 09:00:00', '2025-10-16 09:00:00'),
  ('dcb00011-0000-4000-8000-000000000006', :company, 'Stainless Fabrication Capability Sheet', 'PDF datasheet for custom stainless fabrication.', 'document', 'Product', '["fabrication","custom"]',
   NULL, '/demo-assets/cpq/fabrication-capability.pdf', true, 6, 'Anita Desai', '2025-10-20 14:00:00', '2025-10-20 14:00:00'),
  ('dcb00011-0000-4000-8000-000000000007', :company, 'Banquet Line Hero Image', 'Rendered hero image of the banquet production line.', 'image', 'Imagery', '["banquet","hero"]',
   NULL, '/demo-assets/cpq/banquet-line-hero.jpg', true, 14, 'Anita Desai', '2025-10-21 10:00:00', '2025-10-21 10:00:00'),
  ('dcb00011-0000-4000-8000-000000000008', :company, 'Galley Fitout Walkthrough Video', 'Three-minute walkthrough of a completed cruise galley.', 'video', 'Imagery', '["marine","galley"]',
   NULL, '/demo-assets/cpq/galley-walkthrough.mp4', true, 5, 'Amit Verma', '2025-11-28 15:00:00', '2025-11-28 15:00:00');

-- ============================================================================
-- 12. Document templates
-- ============================================================================
DELETE FROM cpq_document_templates WHERE "companyId" = :company;
INSERT INTO cpq_document_templates
  (id, "companyId", name, description, "documentType", content, sections, "isActive", "createdAt", "updatedAt")
VALUES
  ('dcb00005-0000-4000-8000-000000000001', :company, 'Quote PDF Layout', 'Default quote document with line items and totals.', 'quote',
   'Quote {{quoteNumber}} for {{customerName}} — total {{totalValue}} valid until {{expirationDate}}.',
   '[{"title":"Header","body":"{{companyLogo}} Quote {{quoteNumber}}"},{"title":"Line Items","body":"{{lineItemsTable}}"},{"title":"Totals","body":"{{totalsBlock}}"},{"title":"Terms","body":"{{standardTerms}}"}]',
   true, '2025-10-09 09:00:00', '2025-10-09 09:00:00'),
  ('dcb00005-0000-4000-8000-000000000002', :company, 'Proposal Document Layout', 'Long-form proposal document with cover letter.', 'proposal',
   'Proposal {{proposalNumber}} prepared for {{customerName}} on {{proposalDate}}.',
   '[{"title":"Cover Letter","body":"{{coverLetter}}"},{"title":"Executive Summary","body":"{{executiveSummary}}"},{"title":"Solution","body":"{{solutionSections}}"},{"title":"Pricing","body":"{{pricingTable}}"}]',
   true, '2025-10-09 09:30:00', '2025-10-09 09:30:00'),
  ('dcb00005-0000-4000-8000-000000000003', :company, 'Contract Document Layout', 'Contract rendering with clause library merge.', 'contract',
   'Agreement {{contractNumber}} between B3 MACBIS and {{customerName}} effective {{startDate}}.',
   '[{"title":"Parties","body":"{{partiesBlock}}"},{"title":"Clauses","body":"{{clauseList}}"},{"title":"Signatures","body":"{{signatureBlock}}"}]',
   true, '2025-10-09 10:00:00', '2026-02-01 09:00:00'),
  ('dcb00005-0000-4000-8000-000000000004', :company, 'Cover Letter', 'Standalone cover letter for printed packs.', 'cover_letter',
   'Dear {{contactName}}, please find enclosed our {{documentKind}} for {{customerName}}.',
   '[{"title":"Body","body":"{{letterBody}}"},{"title":"Signature","body":"{{senderBlock}}"}]',
   true, '2025-10-09 10:30:00', '2025-10-09 10:30:00'),
  ('dcb00005-0000-4000-8000-000000000005', :company, 'Site Survey Report', 'Custom template for pre-installation site survey output.', 'custom',
   'Site survey report for {{customerName}} — surveyed {{surveyDate}} by {{surveyorName}}.',
   '[{"title":"Site Conditions","body":"{{siteConditions}}"},{"title":"Utilities","body":"{{utilitiesTable}}"},{"title":"Recommendations","body":"{{recommendations}}"}]',
   true, '2025-11-05 11:00:00', '2025-11-05 11:00:00');

-- ============================================================================
-- 13. Generated documents
-- ============================================================================
DELETE FROM cpq_generated_documents WHERE "companyId" = :company;
INSERT INTO cpq_generated_documents
  (id, "companyId", "templateId", title, "documentType", "referenceId", "customerName", content, status,
   "generatedBy", "createdAt", "updatedAt")
VALUES
  ('dcb00012-0000-4000-8000-000000000001', :company, 'dcb00005-0000-4000-8000-000000000001', 'Quote QTE-DEMO-0001 — Fjordline Cruises', 'quote', 'QTE-DEMO-0001', 'Fjordline Cruises USA',
   'Quote QTE-DEMO-0001 for Fjordline Cruises USA — total 415,000 USD valid until 2025-12-10.', 'sent', 'Amit Verma', '2025-11-05 10:00:00', '2025-11-05 10:05:00'),
  ('dcb00012-0000-4000-8000-000000000002', :company, 'dcb00005-0000-4000-8000-000000000002', 'Proposal DEMO-PRP-2026-001 — Galley Fitout', 'proposal', 'DEMO-PRP-2026-001', 'Fjordline Cruises USA',
   'Proposal DEMO-PRP-2026-001 prepared for Fjordline Cruises USA on 2025-11-10.', 'signed', 'Amit Verma', '2025-11-10 08:45:00', '2025-11-25 10:10:00'),
  ('dcb00012-0000-4000-8000-000000000003', :company, 'dcb00005-0000-4000-8000-000000000003', 'Contract DEMO-CTR-2026-001 — Fjordline Supply', 'contract', 'DEMO-CTR-2026-001', 'Fjordline Cruises USA',
   'Agreement DEMO-CTR-2026-001 between B3 MACBIS and Fjordline Cruises USA effective 2025-12-15.', 'signed', 'Suresh Patel', '2025-12-08 14:00:00', '2025-12-10 16:00:00'),
  ('dcb00012-0000-4000-8000-000000000004', :company, 'dcb00005-0000-4000-8000-000000000002', 'Proposal DEMO-PRP-2026-004 — St. Aldric Medical', 'proposal', 'DEMO-PRP-2026-004', 'St. Aldric Medical Center',
   'Proposal DEMO-PRP-2026-004 prepared for St. Aldric Medical Center on 2026-03-05.', 'signed', 'Ravi Menon', '2026-03-05 08:30:00', '2026-03-20 11:10:00'),
  ('dcb00012-0000-4000-8000-000000000005', :company, 'dcb00005-0000-4000-8000-000000000005', 'Site Survey — Bayside Convention Center', 'custom', 'QTE-DEMO-0005', 'Bayside Convention Center',
   'Site survey report for Bayside Convention Center — surveyed 2026-08-12 by Ganesh Patil.', 'generated', 'Ganesh Patil', '2026-08-13 09:00:00', '2026-08-13 09:00:00'),
  ('dcb00012-0000-4000-8000-000000000006', :company, 'dcb00005-0000-4000-8000-000000000002', 'Proposal DEMO-PRP-2026-006 — Bayside Banquet Line', 'proposal', 'DEMO-PRP-2026-006', 'Bayside Convention Center',
   'Proposal DEMO-PRP-2026-006 prepared for Bayside Convention Center on 2026-08-24.', 'sent', 'Sunita Rao', '2026-08-24 08:50:00', '2026-08-24 09:05:00'),
  ('dcb00012-0000-4000-8000-000000000007', :company, 'dcb00005-0000-4000-8000-000000000004', 'Cover Letter — Riverside Bistro Pack', 'cover_letter', 'DEMO-PRP-2026-007', 'Riverside Bistro Chain',
   'Dear Tom Becker, please find enclosed our proposal for Riverside Bistro Chain.', 'draft', 'Deepak Joshi', '2026-09-09 13:10:00', '2026-09-09 13:10:00');

-- ============================================================================
-- 14. Sales playbooks
-- ============================================================================
DELETE FROM cpq_sales_playbooks WHERE "companyId" = :company;
INSERT INTO cpq_sales_playbooks
  (id, "companyId", name, description, industry, "customerSegment", "productCategory", stages,
   "talkingPoints", "competitiveInsights", "successMetrics", "isActive", "usageCount", "createdBy",
   "createdAt", "updatedAt")
VALUES
  ('dcb0000b-0000-4000-8000-000000000001', :company, 'Hotel and Resort Kitchen Playbook', 'Selling motion for hotel groups replacing banquet and all-day-dining kitchens.', 'Hospitality', 'Enterprise', 'Cooking Equipment',
   '[{"stage":"Discovery","goals":["map covers per service","identify closure windows"]},{"stage":"Site Survey","goals":["utilities audit","layout constraints"]},{"stage":"Proposal","goals":["phased install plan","energy savings model"]},{"stage":"Negotiation","goals":["service SLA","payment milestones"]},{"stage":"Close","goals":["contract signature","install kickoff"]}]',
   '["Lead with energy savings per cover","Phased installs avoid revenue loss during closures"]', '["Competitor X discounts hardware but charges premium install rates"]', '{"targetWinRate":45,"targetCycleDays":60}', true, 12, 'Priya Sharma', '2025-10-18 09:00:00', '2026-01-05 10:00:00'),
  ('dcb0000b-0000-4000-8000-000000000002', :company, 'Healthcare Cook-Chill Playbook', 'Motion for hospitals and senior living moving to cook-chill production.', 'Healthcare', 'Enterprise', 'Cook-Chill Systems',
   '[{"stage":"Discovery","goals":["patient meal volumes","HACCP audit dates"]},{"stage":"Compliance Review","goals":["hygiene requirements","dietitian sign-off"]},{"stage":"Proposal","goals":["tray-line design","SLA commitments"]},{"stage":"Close","goals":["board approval","contract signature"]}]',
   '["First-time HACCP pass rate is the strongest reference point"]', '["Regional integrators lack clinical references"]', '{"targetWinRate":50,"targetCycleDays":90}', true, 7, 'Priya Sharma', '2025-10-18 09:30:00', '2025-10-18 09:30:00'),
  ('dcb0000b-0000-4000-8000-000000000003', :company, 'Marine Galley Playbook', 'Cruise and ferry galley fitout selling motion with certification focus.', 'Cruise', 'Enterprise', 'Galley Systems',
   '[{"stage":"Discovery","goals":["vessel refit schedule","classification society"]},{"stage":"Engineering","goals":["weight schedule","certification matrix"]},{"stage":"Proposal","goals":["dockside logistics plan"]},{"stage":"Close","goals":["milestone payment plan"]}]',
   '["Certification paperwork turnaround is the differentiator"]', '["Few competitors hold marine certifications for full galley scope"]', '{"targetWinRate":40,"targetCycleDays":120}', true, 3, 'Amit Verma', '2025-10-19 10:00:00', '2025-10-19 10:00:00'),
  ('dcb0000b-0000-4000-8000-000000000004', :company, 'SMB Restaurant Quick-Close Playbook', 'Short-cycle motion for independent restaurants and small chains.', 'Restaurant', 'SMB', 'Cooking Equipment',
   '[{"stage":"Qualify","goals":["budget confirmed","opening date"]},{"stage":"Quote","goals":["same-week quote","financing options"]},{"stage":"Close","goals":["deposit collected"]}]',
   '["Offer financing early","Bundle install and first-year service"]', '["Online resellers win on price but not on install"]', '{"targetWinRate":35,"targetCycleDays":21}', true, 18, 'Rajesh Kumar', '2025-10-20 11:00:00', '2026-04-10 09:00:00'),
  ('dcb0000b-0000-4000-8000-000000000005', :company, 'Education Tender Playbook', 'Public tender motion for school districts and universities.', 'Education', 'Mid-Market', 'Serving Lines',
   '[{"stage":"Tender Watch","goals":["RFP monitoring"]},{"stage":"Bid","goals":["compliance matrix complete","references attached"]},{"stage":"Award","goals":["summer install window secured"]}]',
   '["Emphasise summer-break installation track record"]', '["Public tenders are price-weighted; keep spec-in strategy upstream"]', '{"targetWinRate":25,"targetCycleDays":150}', true, 4, 'Ajay Pillai', '2025-10-21 09:00:00', '2025-10-21 09:00:00');

-- ============================================================================
-- 15. Sales questionnaires
-- ============================================================================
DELETE FROM cpq_sales_questionnaires WHERE "companyId" = :company;
INSERT INTO cpq_sales_questionnaires
  (id, "companyId", name, description, industry, "productCategory", questions, "scoringRules",
   "outcomeMapping", "isActive", "completionCount", "createdBy", "createdAt", "updatedAt")
VALUES
  ('dcb00006-0000-4000-8000-000000000001', :company, 'Kitchen Needs Assessment', 'General discovery questionnaire for any commercial kitchen opportunity.', NULL, NULL,
   '[{"id":"q1","text":"How many covers per peak service?","type":"number"},{"id":"q2","text":"Gas, electric or mixed utilities?","type":"choice","options":["gas","electric","mixed"]},{"id":"q3","text":"Target installation window?","type":"text"},{"id":"q4","text":"Existing equipment brands on site?","type":"text"}]',
   '{"q1":{"gt":500,"score":30},"q2":{"electric":10}}', '{"scoreGte":30,"recommend":"high-capacity-line"}', true, 24, 'Anita Desai', '2025-10-22 09:00:00', '2025-10-22 09:00:00'),
  ('dcb00006-0000-4000-8000-000000000002', :company, 'Banquet Capacity Profiler', 'Sizes banquet production lines for hotels and convention centers.', 'Hospitality', 'Cooking Equipment',
   '[{"id":"q1","text":"Maximum simultaneous banquet covers?","type":"number"},{"id":"q2","text":"Number of function rooms?","type":"number"},{"id":"q3","text":"Cook-chill capability required?","type":"boolean"}]',
   '{"q1":{"gt":1000,"score":40},"q3":{"true":20}}', '{"scoreGte":40,"recommend":"banquet-production-line"}', true, 9, 'Anita Desai', '2025-10-22 10:00:00', '2025-10-22 10:00:00'),
  ('dcb00006-0000-4000-8000-000000000003', :company, 'Healthcare Meal Service Profiler', 'Captures clinical meal volumes and compliance needs.', 'Healthcare', 'Cook-Chill Systems',
   '[{"id":"q1","text":"Patient meals per day?","type":"number"},{"id":"q2","text":"Tray-line or room service model?","type":"choice","options":["tray-line","room-service","hybrid"]},{"id":"q3","text":"Next HACCP audit date?","type":"date"}]',
   '{"q1":{"gt":1000,"score":35}}', '{"scoreGte":35,"recommend":"cook-chill-line"}', true, 6, 'Ravi Menon', '2025-10-23 11:00:00', '2025-10-23 11:00:00'),
  ('dcb00006-0000-4000-8000-000000000004', :company, 'Marine Galley Scoping', 'Vessel-specific scoping for cruise and ferry galleys.', 'Cruise', 'Galley Systems',
   '[{"id":"q1","text":"Passenger capacity?","type":"number"},{"id":"q2","text":"Classification society?","type":"text"},{"id":"q3","text":"Refit window in days?","type":"number"}]',
   '{"q1":{"gt":2000,"score":50}}', '{"scoreGte":50,"recommend":"full-galley-fitout"}', true, 2, 'Amit Verma', '2025-10-24 09:00:00', '2025-10-24 09:00:00'),
  ('dcb00006-0000-4000-8000-000000000005', :company, 'SMB Opening Checklist', 'Quick qualifier for new restaurant openings.', 'Restaurant', 'Cooking Equipment',
   '[{"id":"q1","text":"Opening date?","type":"date"},{"id":"q2","text":"Equipment budget in USD?","type":"number"},{"id":"q3","text":"Financing required?","type":"boolean"}]',
   '{"q2":{"gt":50000,"score":20}}', '{"scoreGte":20,"recommend":"starter-package-plus"}', true, 15, 'Deepak Joshi', '2025-10-25 10:00:00', '2025-10-25 10:00:00');

-- ============================================================================
-- 16. Questionnaire responses
-- ============================================================================
DELETE FROM cpq_questionnaire_responses WHERE "companyId" = :company;
INSERT INTO cpq_questionnaire_responses
  (id, "companyId", "questionnaireId", "customerId", "quoteId", responses, "totalScore",
   "recommendedProducts", "recommendedBundles", "completedBy", "createdAt")
VALUES
  ('dcb00013-0000-4000-8000-000000000001', :company, 'dcb00006-0000-4000-8000-000000000004', (SELECT id::text FROM crm_leads WHERE company='Fjordline Cruises USA' LIMIT 1),
   (SELECT id::text FROM cpq_quotes WHERE "quoteNumber"='QTE-DEMO-0001' LIMIT 1),
   '{"q1":2400,"q2":"DNV","q3":45}', 50, '["dc9a0000-0000-4000-8000-000000000001","dc9a0000-0000-4000-8000-000000000003"]', '["full-galley-fitout"]', 'Amit Verma', '2025-10-28 14:00:00'),
  ('dcb00013-0000-4000-8000-000000000002', :company, 'dcb00006-0000-4000-8000-000000000002', (SELECT id::text FROM crm_leads WHERE company='Aurelia Grand Hotel' LIMIT 1),
   (SELECT id::text FROM cpq_quotes WHERE "quoteNumber"='QTE-DEMO-0002' LIMIT 1),
   '{"q1":1500,"q2":6,"q3":true}', 60, '["dc9a0000-0000-4000-8000-000000000001","dc9a0000-0000-4000-8000-000000000002"]', '["banquet-production-line"]', 'Kiran Reddy', '2025-11-18 10:30:00'),
  ('dcb00013-0000-4000-8000-000000000003', :company, 'dcb00006-0000-4000-8000-000000000003', (SELECT id::text FROM crm_leads WHERE company='St. Aldric Medical Center' LIMIT 1),
   (SELECT id::text FROM cpq_quotes WHERE "quoteNumber"='QTE-DEMO-0004' LIMIT 1),
   '{"q1":1800,"q2":"tray-line","q3":"2026-06-15"}', 35, '["dc9a0000-0000-4000-8000-000000000002","dc9a0000-0000-4000-8000-000000000004"]', '["cook-chill-line"]', 'Ravi Menon', '2026-02-12 11:00:00'),
  ('dcb00013-0000-4000-8000-000000000004', :company, 'dcb00006-0000-4000-8000-000000000002', (SELECT id::text FROM crm_leads WHERE company='Bayside Convention Center' LIMIT 1),
   (SELECT id::text FROM cpq_quotes WHERE "quoteNumber"='QTE-DEMO-0005' LIMIT 1),
   '{"q1":3000,"q2":11,"q3":true}', 60, '["dc9a0000-0000-4000-8000-000000000001","dc9a0000-0000-4000-8000-000000000005"]', '["banquet-production-line"]', 'Sunita Rao', '2026-08-11 15:00:00'),
  ('dcb00013-0000-4000-8000-000000000005', :company, 'dcb00006-0000-4000-8000-000000000005', (SELECT id::text FROM crm_customers WHERE "customerName"='Riverside Bistro Chain' AND "companyId"=:company LIMIT 1),
   NULL, '{"q1":"2026-11-01","q2":55000,"q3":true}', 20, '["dc9a0000-0000-4000-8000-000000000006"]', '["starter-package-plus"]', 'Deepak Joshi', '2026-09-05 09:40:00'),
  ('dcb00013-0000-4000-8000-000000000006', :company, 'dcb00006-0000-4000-8000-000000000001', (SELECT id::text FROM crm_customers WHERE "customerName"='Lakeside Resort & Spa' AND "companyId"=:company LIMIT 1),
   NULL, '{"q1":350,"q2":"electric","q3":"Q2 2026","q4":"Legacy convection, aging walk-in"}', 10, '["dc9a0000-0000-4000-8000-000000000004"]', NULL, 'Anita Desai', '2026-03-15 13:20:00');

-- ============================================================================
-- 17. Recommendation rules
-- ============================================================================
DELETE FROM cpq_recommendation_rules WHERE "companyId" = :company;
INSERT INTO cpq_recommendation_rules
  (id, "companyId", name, description, "recommendationType", "sourceProductId", "sourceProductCategory",
   "recommendedProducts", conditions, "minConfidenceScore", priority, "isActive", "impressionCount",
   "clickCount", "conversionCount", "createdBy", "createdAt", "updatedAt")
VALUES
  ('dcb00007-0000-4000-8000-000000000001', :company, 'Combi Oven → Blast Chiller', 'Cook-chill pairing: combi oven buyers need rapid chilling.', 'cross_sell', 'dc9a0000-0000-4000-8000-000000000001', 'Cooking Equipment',
   '["dc9a0000-0000-4000-8000-000000000002"]', '{"minQuoteValue":25000}', 60.00, 10, true, 342, 88, 27, 'Anita Desai', '2025-10-26 09:00:00', '2026-06-01 10:00:00'),
  ('dcb00007-0000-4000-8000-000000000002', :company, 'Combi Oven Upgrade Path', 'Suggest the larger 20-grid unit when banquet covers exceed 800.', 'up_sell', 'dc9a0000-0000-4000-8000-000000000001', 'Cooking Equipment',
   '["dc9a0000-0000-4000-8000-000000000003"]', '{"minCovers":800}', 70.00, 20, true, 210, 45, 12, 'Anita Desai', '2025-10-26 09:15:00', '2025-10-26 09:15:00'),
  ('dcb00007-0000-4000-8000-000000000003', :company, 'Warewashing With Any Hot Line', 'Dish systems frequently bought with full cooking lines.', 'frequently_bought', NULL, 'Cooking Equipment',
   '["dc9a0000-0000-4000-8000-000000000005"]', NULL, 50.00, 30, true, 415, 96, 31, 'Rajesh Kumar', '2025-10-27 10:00:00', '2025-10-27 10:00:00'),
  ('dcb00007-0000-4000-8000-000000000004', :company, 'Refrigeration Alternative — Energy Class', 'Offer the high-efficiency walk-in as a similar product to the standard unit.', 'similar_products', 'dc9a0000-0000-4000-8000-000000000004', 'Refrigeration',
   '["dc9a0000-0000-4000-8000-000000000007"]', '{"customerSegment":["Enterprise","Mid-Market"]}', 55.00, 40, true, 128, 22, 6, 'Anita Desai', '2025-11-03 11:00:00', '2025-11-03 11:00:00'),
  ('dcb00007-0000-4000-8000-000000000005', :company, 'Service Contract Attach', 'Attach first-year service contract to every equipment quote above 50k.', 'custom', NULL, NULL,
   '["dc9a0000-0000-4000-8000-000000000008"]', '{"minQuoteValue":50000}', 40.00, 50, true, 505, 140, 58, 'Priya Sharma', '2025-11-04 09:00:00', '2026-03-01 12:00:00'),
  ('dcb00007-0000-4000-8000-000000000006', :company, 'Blast Chiller → Cold Room Cross-sell', 'Cold-chain completion for cook-chill adopters.', 'cross_sell', 'dc9a0000-0000-4000-8000-000000000002', 'Refrigeration',
   '["dc9a0000-0000-4000-8000-000000000004","dc9a0000-0000-4000-8000-000000000007"]', NULL, 45.00, 60, true, 96, 18, 4, 'Anita Desai', '2025-12-02 10:00:00', '2025-12-02 10:00:00');

-- ============================================================================
-- 18. Recommendations (customer-facing suggestion list)
-- ============================================================================
DELETE FROM cpq_recommendations WHERE "companyId" = :company;
INSERT INTO cpq_recommendations
  (id, "companyId", "customerId", "customerName", segment, "productCode", "productName", category,
   "recommendationType", "confidenceScore", "estimatedValue", reason, "basedOn", priority, "aiGenerated",
   "acceptanceRate", "expiresDate", "createdAt", "updatedAt")
VALUES
  ('dcb00014-0000-4000-8000-000000000001', :company, (SELECT id::text FROM crm_customers WHERE "customerName"='Harbour Grill Restaurants' AND "companyId"=:company LIMIT 1), 'Harbour Grill Restaurants', 'Enterprise', 'DEMO-CPQ-P01', '20-Grid Combi Oven', 'Cooking Equipment',
   'upgrade', 82.50, 96000, 'Site 4 and 7 exceed 800 covers per service; larger grid capacity reduces batch count.', 'Order history and covers data', 'high', true, 64.00, '2026-11-30 00:00:00', '2026-06-10 09:00:00', '2026-06-10 09:00:00'),
  ('dcb00014-0000-4000-8000-000000000002', :company, (SELECT id::text FROM crm_customers WHERE "customerName"='Blue Fig Hotels Group' AND "companyId"=:company LIMIT 1), 'Blue Fig Hotels Group', 'Enterprise', 'DEMO-CPQ-P05', 'Rack Conveyor Dishwasher', 'Warewashing',
   'frequently-bought', 74.00, 58000, 'Banquet line customers typically pair with rack conveyor warewashing.', 'Basket analysis of 40 similar deals', 'medium', true, 58.00, '2026-12-31 00:00:00', '2026-07-01 10:00:00', '2026-07-01 10:00:00'),
  ('dcb00014-0000-4000-8000-000000000003', :company, (SELECT id::text FROM crm_customers WHERE "customerName"='Metro Hospital Kitchens' AND "companyId"=:company LIMIT 1), 'Metro Hospital Kitchens', 'Enterprise', 'DEMO-CPQ-P02', 'Roll-In Blast Chiller', 'Refrigeration',
   'best-match', 88.00, 42000, 'Cook-chill volumes from the tray-line profiler indicate a second blast chiller is needed.', 'Questionnaire response 2026-02', 'high', true, 71.00, '2026-10-31 00:00:00', '2026-03-01 11:00:00', '2026-03-01 11:00:00'),
  ('dcb00014-0000-4000-8000-000000000004', :company, (SELECT id::text FROM crm_customers WHERE "customerName"='Summit Catering Services' AND "companyId"=:company LIMIT 1), 'Summit Catering Services', 'Mid-Market', 'DEMO-CPQ-P08', 'Annual Service Contract', 'Services',
   'best-match', 65.00, 12000, 'Fleet of 31 installed units is out of warranty next quarter.', 'Install base warranty expiry', 'medium', false, 52.00, '2026-12-15 00:00:00', '2026-08-01 09:30:00', '2026-08-01 09:30:00'),
  ('dcb00014-0000-4000-8000-000000000005', :company, (SELECT id::text FROM crm_customers WHERE "customerName"='Golden Spoon Franchises' AND "companyId"=:company LIMIT 1), 'Golden Spoon Franchises', 'Enterprise', 'DEMO-CPQ-P06', 'Compact Fry Station', 'Cooking Equipment',
   'trending', 59.00, 84000, 'Franchise segment adoption of the compact fry station is up 40 percent this quarter.', 'Segment trend analysis', 'low', true, 38.00, '2026-11-15 00:00:00', '2026-08-20 14:00:00', '2026-08-20 14:00:00'),
  ('dcb00014-0000-4000-8000-000000000006', :company, (SELECT id::text FROM crm_customers WHERE "customerName"='Lakeside Resort & Spa' AND "companyId"=:company LIMIT 1), 'Lakeside Resort & Spa', 'Mid-Market', 'DEMO-CPQ-P07', 'High-Efficiency Walk-In Cold Room', 'Refrigeration',
   'alternative', 61.50, 27000, 'Energy-class alternative to the standard walk-in quoted for the spa cafe.', 'Rule: refrigeration alternative energy class', 'medium', false, 44.00, '2026-10-15 00:00:00', '2026-04-10 10:00:00', '2026-04-10 10:00:00'),
  ('dcb00014-0000-4000-8000-000000000007', :company, (SELECT id::text FROM crm_customers WHERE "customerName"='Campus Dining Co-op' AND "companyId"=:company LIMIT 1), 'Campus Dining Co-op', 'Mid-Market', 'DEMO-CPQ-P05', 'Rack Conveyor Dishwasher', 'Warewashing',
   'best-match', 79.00, 61000, 'Peak-hour tray volumes exceed current flight-type capacity at two dining halls.', 'Utilisation telemetry', 'high', true, 66.00, '2026-12-01 00:00:00', '2026-09-01 09:00:00', '2026-09-01 09:00:00'),
  ('dcb00014-0000-4000-8000-000000000008', :company, (SELECT id::text FROM crm_customers WHERE "customerName"='Riverside Bistro Chain' AND "companyId"=:company LIMIT 1), 'Riverside Bistro Chain', 'SMB', 'DEMO-CPQ-P08', 'Annual Service Contract', 'Services',
   'frequently-bought', 55.00, 4800, 'SMB buyers attaching first-year service renew at 80 percent.', 'Basket analysis SMB cohort', 'low', false, 49.00, '2026-11-01 00:00:00', '2026-09-06 10:30:00', '2026-09-06 10:30:00');

-- ============================================================================
-- 19. Recommendation events (impression → click → add_to_quote → purchase funnel)
-- ============================================================================
DELETE FROM cpq_recommendation_events WHERE "companyId" = :company;
INSERT INTO cpq_recommendation_events
  (id, "companyId", "recommendationRuleId", "sourceProductId", "recommendedProductId", "recommendationType",
   "eventType", "customerId", "quoteId", "sessionId", "revenueGenerated", "userId", "createdAt")
VALUES
  ('dcb00015-0000-4000-8000-000000000001', :company, 'dcb00007-0000-4000-8000-000000000001', 'dc9a0000-0000-4000-8000-000000000001', 'dc9a0000-0000-4000-8000-000000000002', 'cross_sell', 'impression',
   (SELECT id::text FROM crm_leads WHERE company='Aurelia Grand Hotel' LIMIT 1), (SELECT id::text FROM cpq_quotes WHERE "quoteNumber"='QTE-DEMO-0002' LIMIT 1), 'DEMO-SESS-1001', NULL, 'Kiran Reddy', '2025-11-20 10:12:00'),
  ('dcb00015-0000-4000-8000-000000000002', :company, 'dcb00007-0000-4000-8000-000000000001', 'dc9a0000-0000-4000-8000-000000000001', 'dc9a0000-0000-4000-8000-000000000002', 'cross_sell', 'click',
   (SELECT id::text FROM crm_leads WHERE company='Aurelia Grand Hotel' LIMIT 1), (SELECT id::text FROM cpq_quotes WHERE "quoteNumber"='QTE-DEMO-0002' LIMIT 1), 'DEMO-SESS-1001', NULL, 'Kiran Reddy', '2025-11-20 10:13:30'),
  ('dcb00015-0000-4000-8000-000000000003', :company, 'dcb00007-0000-4000-8000-000000000001', 'dc9a0000-0000-4000-8000-000000000001', 'dc9a0000-0000-4000-8000-000000000002', 'cross_sell', 'add_to_quote',
   (SELECT id::text FROM crm_leads WHERE company='Aurelia Grand Hotel' LIMIT 1), (SELECT id::text FROM cpq_quotes WHERE "quoteNumber"='QTE-DEMO-0002' LIMIT 1), 'DEMO-SESS-1001', NULL, 'Kiran Reddy', '2025-11-20 10:16:00'),
  ('dcb00015-0000-4000-8000-000000000004', :company, 'dcb00007-0000-4000-8000-000000000001', 'dc9a0000-0000-4000-8000-000000000001', 'dc9a0000-0000-4000-8000-000000000002', 'cross_sell', 'purchase',
   (SELECT id::text FROM crm_leads WHERE company='Aurelia Grand Hotel' LIMIT 1), (SELECT id::text FROM cpq_quotes WHERE "quoteNumber"='QTE-DEMO-0002' LIMIT 1), 'DEMO-SESS-1001', 42000, 'Kiran Reddy', '2025-12-17 09:10:00'),
  ('dcb00015-0000-4000-8000-000000000005', :company, 'dcb00007-0000-4000-8000-000000000002', 'dc9a0000-0000-4000-8000-000000000001', 'dc9a0000-0000-4000-8000-000000000003', 'up_sell', 'impression',
   (SELECT id::text FROM crm_leads WHERE company='Bayside Convention Center' LIMIT 1), (SELECT id::text FROM cpq_quotes WHERE "quoteNumber"='QTE-DEMO-0005' LIMIT 1), 'DEMO-SESS-1002', NULL, 'Sunita Rao', '2026-08-12 11:05:00'),
  ('dcb00015-0000-4000-8000-000000000006', :company, 'dcb00007-0000-4000-8000-000000000002', 'dc9a0000-0000-4000-8000-000000000001', 'dc9a0000-0000-4000-8000-000000000003', 'up_sell', 'add_to_quote',
   (SELECT id::text FROM crm_leads WHERE company='Bayside Convention Center' LIMIT 1), (SELECT id::text FROM cpq_quotes WHERE "quoteNumber"='QTE-DEMO-0005' LIMIT 1), 'DEMO-SESS-1002', NULL, 'Sunita Rao', '2026-08-12 11:20:00'),
  ('dcb00015-0000-4000-8000-000000000007', :company, 'dcb00007-0000-4000-8000-000000000006', 'dc9a0000-0000-4000-8000-000000000002', 'dc9a0000-0000-4000-8000-000000000004', 'cross_sell', 'impression',
   (SELECT id::text FROM crm_leads WHERE company='St. Aldric Medical Center' LIMIT 1), (SELECT id::text FROM cpq_quotes WHERE "quoteNumber"='QTE-DEMO-0004' LIMIT 1), 'DEMO-SESS-1003', NULL, 'Ravi Menon', '2026-02-20 14:00:00'),
  ('dcb00015-0000-4000-8000-000000000008', :company, 'dcb00007-0000-4000-8000-000000000006', 'dc9a0000-0000-4000-8000-000000000002', 'dc9a0000-0000-4000-8000-000000000004', 'cross_sell', 'click',
   (SELECT id::text FROM crm_leads WHERE company='St. Aldric Medical Center' LIMIT 1), (SELECT id::text FROM cpq_quotes WHERE "quoteNumber"='QTE-DEMO-0004' LIMIT 1), 'DEMO-SESS-1003', NULL, 'Ravi Menon', '2026-02-20 14:02:00'),
  ('dcb00015-0000-4000-8000-000000000009', :company, 'dcb00007-0000-4000-8000-000000000001', 'dc9a0000-0000-4000-8000-000000000001', 'dc9a0000-0000-4000-8000-000000000002', 'cross_sell', 'impression',
   (SELECT id::text FROM crm_customers WHERE "customerName"='Campus Dining Co-op' AND "companyId"=:company LIMIT 1), (SELECT id::text FROM cpq_quotes WHERE "quoteNumber"='QTE-DEMO-0006' LIMIT 1), 'DEMO-SESS-1004', NULL, 'Ajay Pillai', '2026-09-05 15:30:00'),
  ('dcb00015-0000-4000-8000-00000000000a', :company, 'dcb00007-0000-4000-8000-000000000002', 'dc9a0000-0000-4000-8000-000000000001', 'dc9a0000-0000-4000-8000-000000000003', 'up_sell', 'click',
   (SELECT id::text FROM crm_customers WHERE "customerName"='Campus Dining Co-op' AND "companyId"=:company LIMIT 1), (SELECT id::text FROM cpq_quotes WHERE "quoteNumber"='QTE-DEMO-0006' LIMIT 1), 'DEMO-SESS-1004', NULL, 'Ajay Pillai', '2026-09-05 15:34:00');

-- ============================================================================
-- 20. Integrations
-- ============================================================================
DELETE FROM cpq_integrations WHERE "companyId" = :company;
INSERT INTO cpq_integrations
  (id, "companyId", name, "integrationType", provider, "isActive", configuration, "fieldMappings",
   "lastSyncAt", "lastSyncStatus", "lastSyncError", "createdBy", "createdAt", "updatedAt")
VALUES
  ('dcb00008-0000-4000-8000-000000000001', :company, 'CRM Sync', 'crm', 'B3 CRM Module', true,
   '{"baseUrl":"/api/crm","syncIntervalMinutes":30,"entities":["customers","leads","opportunities"]}',
   '{"customerName":"crm.customerName","accountManager":"crm.accountManager"}', '2026-09-10 06:30:00', 'success', NULL, 'Sanjay Malhotra', '2025-10-15 09:00:00', '2026-09-10 06:30:00'),
  ('dcb00008-0000-4000-8000-000000000002', :company, 'ERP Order Push', 'erp', 'OptiForge Core', true,
   '{"baseUrl":"/api/sales","pushOn":"quote_accepted","entities":["orders","invoices"]}',
   '{"quoteNumber":"erp.sourceQuoteRef","totalValue":"erp.orderValue"}', '2026-09-09 22:00:00', 'success', NULL, 'Sanjay Malhotra', '2025-10-15 09:30:00', '2026-09-09 22:00:00'),
  ('dcb00008-0000-4000-8000-000000000003', :company, 'CAD Layout Import', 'cad', 'KitchenCAD Pro', true,
   '{"importFormats":["dwg","dxf"],"autoBom":true}',
   '{"blockName":"cpq.productCode","quantity":"cpq.quantity"}', '2026-09-08 17:45:00', 'failed', 'Layout revision K-204 contains 3 unmapped equipment blocks.', 'Sanjay Malhotra', '2025-11-01 10:00:00', '2026-09-08 17:45:00'),
  ('dcb00008-0000-4000-8000-000000000004', :company, 'E-Signature Service', 'esignature', 'SignEasy Enterprise', true,
   '{"webhookUrl":"/api/cpq/esign/callback","reminderDays":3}',
   '{"proposalNumber":"envelope.reference","signedBy":"envelope.signerName"}', '2026-09-05 12:10:00', 'success', NULL, 'Sanjay Malhotra', '2025-11-10 11:00:00', '2026-09-05 12:10:00'),
  ('dcb00008-0000-4000-8000-000000000005', :company, 'Dealer Portal Storefront', 'ecommerce', 'B3 Dealer Portal', false,
   '{"catalogSync":true,"priceListId":"DEALER-2026"}',
   '{"productCode":"portal.sku","listPrice":"portal.price"}', NULL, 'never', NULL, 'Sanjay Malhotra', '2026-02-01 09:00:00', '2026-02-01 09:00:00');

-- ============================================================================
-- 22. Integration sync logs
-- ============================================================================
DELETE FROM cpq_integration_sync_logs WHERE "companyId" = :company;
INSERT INTO cpq_integration_sync_logs
  (id, "companyId", system, operation, records, status, duration, message, "createdAt", "updatedAt")
VALUES
  ('dcb00017-0000-4000-8000-000000000001', :company, 'crm', 'Customer sync', 8, 'success', '2.4s', 'Synced 8 customers, 0 conflicts.', '2026-09-10 06:30:00', '2026-09-10 06:30:00'),
  ('dcb00017-0000-4000-8000-000000000002', :company, 'crm', 'Lead sync', 60, 'success', '4.1s', 'Synced 60 leads including 11 closed records.', '2026-09-10 06:31:00', '2026-09-10 06:31:00'),
  ('dcb00017-0000-4000-8000-000000000003', :company, 'erp', 'Order push', 2, 'success', '1.2s', 'Pushed 2 accepted quotes as sales orders.', '2026-09-09 22:00:00', '2026-09-09 22:00:00'),
  ('dcb00017-0000-4000-8000-000000000004', :company, 'erp', 'Inventory feed poll', 1240, 'success', '6.8s', 'Availability refreshed for 1,240 SKUs.', '2026-09-10 05:00:00', '2026-09-10 05:00:00'),
  ('dcb00017-0000-4000-8000-000000000005', :company, 'cad', 'Layout import K-204', 47, 'error', '3.9s', 'Import aborted: 3 unmapped equipment blocks (FRY-STN-9, ICE-220, HOOD-3X).', '2026-09-08 17:45:00', '2026-09-08 17:45:00'),
  ('dcb00017-0000-4000-8000-000000000006', :company, 'cad', 'Layout import K-198', 63, 'success', '5.2s', 'BOM extracted: 63 line items mapped to catalog.', '2026-08-20 14:10:00', '2026-08-20 14:10:00'),
  ('dcb00017-0000-4000-8000-000000000007', :company, 'crm', 'Opportunity sync', 24, 'warning', '3.0s', '2 opportunities skipped: missing account owner.', '2026-09-09 06:30:00', '2026-09-09 06:30:00'),
  ('dcb00017-0000-4000-8000-000000000008', :company, 'erp', 'Order push', 1, 'error', '0.8s', 'Order rejected: credit hold on customer account.', '2026-08-30 22:00:00', '2026-08-30 22:00:00');

