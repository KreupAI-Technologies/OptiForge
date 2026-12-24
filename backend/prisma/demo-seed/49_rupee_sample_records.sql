-- Demo seed — the sample records of files 04-30 carry USD as their currency,
-- with an exchange rate of 1. The demo company works in rupees, so they are
-- relabelled INR. The amounts stay as they are.
--
-- Only sample records are touched: each table is matched on the document
-- numbers, codes or names that the seed gives them. Left in USD on purpose:
-- the export collections bank account and the per-diem rates for US trips.
--
-- The old currency of every record changed is kept in app_documents
-- (collection 'demo_currency_before_inr', one document per table, record id to
-- currency). undo_49_rupee_sample_records.sql puts it back.
-- Safe to run again: records already in INR are not matched.
DO $body$
DECLARE
  company CONSTANT text := 'b3000000-0000-4000-8000-000000000001';
  x record;
BEGIN
  FOR x IN
    SELECT * FROM (VALUES
      ('sales_quotations', 'currency', 'companyId', $w$"quotationNumber" LIKE 'QT-DEMO-%'$w$),
      ('sales_invoices', 'currency', 'companyId', $w$"invoiceNumber" LIKE 'INV-DEMO-%'$w$),
      ('invoices', 'currency', 'companyId', $w$"invoiceNumber" LIKE 'INV-DEMO-%'$w$),
      ('payments', 'currency', 'companyId', $w$"paymentNumber" LIKE 'PAY-DEMO-%'$w$),
      ('cpq_quotes', 'currency', 'companyId', $w$"quoteNumber" LIKE 'QTE-DEMO-%'$w$),
      ('cpq_products', 'currency', 'companyId', $w$sku LIKE 'DEMO-%'$w$),
      ('cpq_product_bundles', 'currency', 'companyId', $w$"bundleCode" LIKE 'DEMO-BND-%'$w$),
      ('cpq_configurations', 'currency', 'companyId', $w$"configurationNumber" LIKE 'CFG-DEMO-%'$w$),
      ('cpq_contracts', 'currency', 'companyId', $w$"contractNumber" LIKE 'DEMO-CTR-%'$w$),
      ('cpq_proposals', 'currency', 'companyId', $w$"proposalNumber" LIKE 'DEMO-PRP-%'$w$),
      ('cpq_contract_pricing', 'currency', 'companyId', $w$"contractNumber" LIKE 'CNT-DEMO-%'$w$),
      ('cpq_customer_pricing', 'currency', 'companyId', $w$"createdBy" IN ('Sarah Mitchell', 'David Williams')
        AND "customerName" IN ('Golden Spoon Franchises', 'Blue Fig Hotels Group', 'Metro Hospital Kitchens',
          'Campus Dining Co-op', 'Harbour Grill Restaurants', 'Summit Catering Services')$w$),
      ('estimation_cost_estimates', 'currency', 'companyId', $w$"estimateNumber" LIKE 'EST-DEMO-%'$w$),
      ('estimation_boqs', 'currency', 'companyId', $w$"boqNumber" LIKE 'BOQ-DEMO-%'$w$),
      ('estimation_pricing', 'currency', 'companyId', $w$"pricingNumber" LIKE 'PRC-DEMO-%'$w$),
      ('estimation_equipment_rates', 'currency', 'companyId', $w$code LIKE 'EQR-DEMO-%'$w$),
      ('estimation_estimate_templates', 'defaultCurrency', 'companyId', $w$(name, "createdBy") IN (
          ('Kitchen Fitout — Detailed Estimate', 'Arun Gupta'), ('BOQ Take-off Standard', 'Arun Gupta'),
          ('Quick Budget Estimate', 'Meera Nair'), ('Pricing & Margin Worksheet', 'Sanjay Malhotra'),
          ('Turnkey Full Estimate', 'Deepak Joshi'))$w$),
      ('production_planned_orders', 'currency', 'company_id', $w$order_number LIKE 'DEMO-PLO-%'$w$),
      ('production_lines', 'currency', 'company_id', $w$code LIKE 'DEMO-LN-%'$w$),
      ('production_productivity_metrics', 'currency', 'company_id', $w$production_line_id LIKE 'DEMO-LN-%'
        OR (production_line_id IS NULL AND recorded_by = 'Meera Nair' AND created_at = '2026-09-04 22:00:00')$w$),
      ('production_resource_allocations', 'currency', 'company_id', $w$work_order_id LIKE 'WO-DEMO-%'$w$),
      ('customers', 'currency', 'companyId', $w$("customerCode", "customerName") IN (
          ('CUST-001', 'Acme Manufacturing Co.'), ('CUST-002', 'TechParts Industries Ltd.'),
          ('CUST-003', 'Global Steel Works'), ('CUST-005', 'AutoParts Distributors Inc.'),
          ('CUST-007', 'Pacific Manufacturing Solutions'), ('CUST-008', 'Government Defense Supplies'))$w$),
      ('vendors', 'currency', 'companyId', $w$("vendorCode", "vendorName") IN (
          ('VND-001', 'Prime Steel Suppliers'), ('VND-002', 'Industrial Components Ltd.'),
          ('VND-003', 'ElectroTech Supplies'), ('VND-005', 'ProTool Equipment Inc.'),
          ('VND-006', 'PackRight Solutions'), ('VND-007', 'MaintainPro Services'))$w$)
    ) AS v (tab, col, company_col, sample)
  LOOP
    EXECUTE format($q$
      WITH changed AS (
        UPDATE %1$I SET %2$I = 'INR'
        WHERE %2$I = 'USD' AND %3$I::text = %4$L AND (%5$s)
        RETURNING id::text AS id
      )
      INSERT INTO app_documents (collection, "docId", "companyId", data)
      SELECT 'demo_currency_before_inr', %1$L, %4$L, jsonb_object_agg(id, 'USD')
      FROM changed HAVING count(*) > 0
      ON CONFLICT (collection, "docId") DO UPDATE
        SET data = app_documents.data || excluded.data, "updatedAt" = now()
    $q$, x.tab, x.col, x.company_col, company, x.sample);
  END LOOP;
END
$body$;
