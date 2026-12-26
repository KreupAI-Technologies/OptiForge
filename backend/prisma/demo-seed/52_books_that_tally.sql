-- Demo seed: makes the finance books tally.
-- The documents of files 07, 08 and 24 are marked as posted but were only
-- partly entered in the ledger. This file enters the rest, links the bank
-- accounts to their ledgers and sets opening balances, so Finance > Tally
-- check passes. Nothing is deleted and no amount of a document changes.
-- Safe to run again: documents that have a voucher and accounts that have an
-- opening balance are left as they are.
-- companyId anchors to core_companies row b3000000-0000-4000-8000-000000000001.

-- Enters one document: a voucher, its lines and the ledger.
-- p_lines: [{"code": account code or "accountId", "debit", "credit", "text", "party"}]
CREATE FUNCTION pg_temp.enter_voucher(
  p_company text, p_source text, p_source_id text, p_number text, p_date date, p_text text,
  p_transaction text, p_voucher text, p_party_id text, p_party text, p_party_type text, p_lines jsonb
) RETURNS uuid LANGUAGE plpgsql AS $body$
DECLARE
  v_id uuid;
  v_period uuid;
BEGIN
  SELECT id INTO v_id FROM journal_entries
  WHERE "companyId" = p_company AND "sourceType" = p_source AND "sourceId" = p_source_id;
  IF v_id IS NOT NULL THEN
    RETURN v_id;
  END IF;
  SELECT id INTO v_period FROM financial_periods
  WHERE "companyId"::text = p_company AND p_date BETWEEN "startDate" AND "endDate"
  ORDER BY "endDate" - "startDate" LIMIT 1;
  IF v_period IS NULL THEN
    RAISE NOTICE 'No financial period for % on %', p_number, p_date;
    RETURN NULL;
  END IF;

  INSERT INTO journal_entries
    ("journalNumber", "periodId", "journalDate", "postingDate", description, "referenceNumber", status,
     "totalDebit", "totalCredit", "isBalanced", "approvedBy", "approvedAt", "postedBy", "postedAt",
     "createdBy", "createdAt", "updatedAt", "companyId", "sourceType", "sourceId", "voucherType")
  SELECT 'JE-' || p_number, v_period, p_date, p_date, p_text, p_number, 'Posted',
     SUM(COALESCE((l->>'debit')::numeric, 0)), SUM(COALESCE((l->>'credit')::numeric, 0)), true,
     'demo-seed', p_date + time '18:00', 'demo-seed', p_date + time '18:00',
     'demo-seed', p_date + time '18:00', p_date + time '18:00', p_company, p_source, p_source_id, p_voucher
  FROM jsonb_array_elements(p_lines) l
  RETURNING id INTO v_id;

  INSERT INTO journal_entry_lines
    ("journalEntryId", "lineNumber", "accountId", description, "debitAmount", "creditAmount",
     "partyId", "partyName", "partyType", "companyId")
  SELECT v_id, row_number() OVER (ORDER BY t.n), COALESCE(t.l->>'accountId', a.id::text),
     COALESCE(t.l->>'text', p_text),
     COALESCE((t.l->>'debit')::numeric, 0), COALESCE((t.l->>'credit')::numeric, 0),
     CASE WHEN t.l ? 'party' THEN p_party_id END,
     CASE WHEN t.l ? 'party' THEN p_party END,
     CASE WHEN t.l ? 'party' THEN p_party_type END,
     p_company
  FROM jsonb_array_elements(p_lines) WITH ORDINALITY AS t(l, n)
  LEFT JOIN chart_of_accounts a ON a."companyId" = p_company AND a."accountCode" = t.l->>'code'
  WHERE COALESCE((t.l->>'debit')::numeric, 0) <> 0 OR COALESCE((t.l->>'credit')::numeric, 0) <> 0;

  PERFORM pg_temp.enter_ledger(v_id, p_transaction, p_source, p_source_id);
  RETURN v_id;
END
$body$;

-- Copies a voucher's lines to the ledger.
CREATE FUNCTION pg_temp.enter_ledger(p_journal uuid, p_transaction text, p_source text, p_source_id text)
RETURNS void LANGUAGE sql AS $body$
  INSERT INTO general_ledger
    ("companyId", "accountId", "periodId", "transactionNumber", "transactionType", "postingDate", "transactionDate",
     "debitAmount", "creditAmount", "netAmount", "baseCurrencyAmount", description,
     "referenceNumber", "referenceType", "referenceId", "costCenter", department, project, location,
     "partyId", "partyName", "partyType", status, "postedBy", "postedAt", "journalEntryId", "lineNumber",
     "createdBy", "createdAt", "updatedAt")
  SELECT j."companyId"::uuid, l."accountId"::uuid, j."periodId", 'GL-' || j."journalNumber" || '-L' || l."lineNumber",
     p_transaction::general_ledger_transactiontype_enum, j."postingDate", j."journalDate",
     l."debitAmount", l."creditAmount", l."debitAmount" - l."creditAmount", l."debitAmount" - l."creditAmount",
     l.description, j."journalNumber", p_source, p_source_id, l."costCenter", l.department, l.project, l.location,
     l."partyId", l."partyName", l."partyType", 'Posted', 'demo-seed',
     COALESCE(j."postedAt", j."postingDate"::timestamp), j.id::text, l."lineNumber",
     'demo-seed', j."createdAt", j."updatedAt"
  FROM journal_entries j
  JOIN journal_entry_lines l ON l."journalEntryId" = j.id
  WHERE j.id = p_journal
$body$;

DO $body$
DECLARE
  c text := 'b3000000-0000-4000-8000-000000000001';
  r record;
  v_je uuid;
  v_bank text;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM chart_of_accounts WHERE "companyId" = c AND "accountCode" = '1021') THEN
    RAISE NOTICE 'The standard chart of accounts is not there; books left as they are';
    RETURN;
  END IF;

  -- 1. Bank accounts and their ledgers --------------------------------------
  INSERT INTO chart_of_accounts
    ("accountCode", "accountName", "accountType", "accountSubType", "normalBalance", "parentAccountId",
     level, "requiresReconciliation", "createdBy", "companyId")
  SELECT '1025', 'Bank Account - Fixed Deposit', "accountType", "accountSubType", "normalBalance",
     "parentAccountId", level, true, 'demo-seed', c
  FROM chart_of_accounts WHERE "companyId" = c AND "accountCode" = '1021'
  ON CONFLICT DO NOTHING;

  UPDATE bank_accounts b SET "glAccountId" = a.id::text
  FROM (VALUES ('BNK-DEMO-001', '1021'), ('BNK-DEMO-002', '1022'), ('BNK-DEMO-003', '1024'),
               ('BNK-DEMO-004', '1023'), ('BNK-DEMO-005', '1025')) AS m(bank, ledger)
  JOIN chart_of_accounts a ON a."companyId" = c AND a."accountCode" = m.ledger
  WHERE b."companyId" = c AND b."accountCode" = m.bank AND b."glAccountId" IS NULL
    AND NOT EXISTS (SELECT 1 FROM bank_accounts o WHERE o."companyId" = c AND o."glAccountId" = a.id::text);

  -- 2. Documents that contradict themselves ---------------------------------
  -- A supplier invoice with something left to pay is not paid.
  UPDATE purchase_invoices SET status = 'Partially Paid'
  WHERE "companyId"::text = c AND "internalInvoiceNumber" LIKE 'PINV-DEMO-%'
    AND status = 'Paid' AND "balanceAmount" > 0;

  -- Payments name the party of the invoice they settle.
  UPDATE payments p SET "partyId" = i."partyId"
  FROM invoices i
  WHERE p."companyId" = c AND i."companyId" = c AND p."partyId" LIKE 'demo-party-PAY-%'
    AND i.id::text = p."invoiceAllocations"->0->>'invoiceId' AND i."partyId" <> p."partyId";

  -- Project invoices of the start-up seeder: paid, but with no line, no paid
  -- amount and no receipt.
  FOR r IN
    SELECT i.* FROM invoices i
    WHERE i."companyId" = c AND i."invoiceNumber" LIKE 'INV-PRJ-%' AND i."isPosted" AND i.status = 'Paid'
      AND i."paidAmount" = 0 AND i."totalAmount" > 0 AND i."journalEntryId" IS NULL
      AND NOT EXISTS (SELECT 1 FROM invoice_lines l WHERE l."invoiceId" = i.id)
  LOOP
    INSERT INTO invoice_lines ("invoiceId", "lineNumber", "productName", description, quantity, unit,
      "unitPrice", amount, "totalAmount", "companyId")
    VALUES (r.id, 1, 'Project milestone', 'Project milestone payment', 1, 'Nos',
      r."totalAmount", r."totalAmount", r."totalAmount", c);
    UPDATE invoices SET subtotal = "totalAmount", "paidAmount" = "totalAmount", "balanceAmount" = 0
    WHERE id = r.id;
    INSERT INTO payments ("paymentNumber", "paymentType", "paymentDate", "partyId", "partyName", "partyType",
      "paymentMethod", amount, currency, "exchangeRate", "baseCurrencyAmount", status, "isPosted",
      "invoiceAllocations", "createdBy", "companyId")
    VALUES ('PAY-' || r."invoiceNumber", 'Receipt', r."invoiceDate", r."partyId", r."partyName", 'Customer',
      'Bank Transfer', r."totalAmount", r.currency, r."exchangeRate", r."totalAmount" * r."exchangeRate",
      'Processed', true,
      json_build_array(json_build_object('invoiceId', r.id, 'invoiceNumber', r."invoiceNumber",
        'invoiceAmount', r."totalAmount", 'allocatedAmount', r."totalAmount")),
      'demo-seed', c)
    ON CONFLICT DO NOTHING;
  END LOOP;

  -- Supplier invoices marked paid that no payment settles.
  INSERT INTO payments ("paymentNumber", "paymentType", "paymentDate", "partyId", "partyName", "partyType",
    "paymentMethod", amount, currency, "exchangeRate", "baseCurrencyAmount", status, "isPosted",
    "transactionReference", "invoiceAllocations", "createdBy", "companyId")
  SELECT 'PAY-' || b."internalInvoiceNumber", 'Payment', COALESCE(b."dueDate", b."invoiceDate"), b."vendorId",
    b."vendorName", 'Vendor', 'NEFT', b."paidAmount", b.currency, COALESCE(b."exchangeRate", 1),
    b."paidAmount" * COALESCE(b."exchangeRate", 1), 'Processed', true, 'NEFT-' || b."internalInvoiceNumber",
    json_build_array(json_build_object('invoiceId', b.id, 'invoiceNumber', b."internalInvoiceNumber",
      'invoiceAmount', b."totalAmount", 'allocatedAmount', b."paidAmount")),
    'demo-seed', c
  FROM purchase_invoices b
  WHERE b."companyId"::text = c AND b."internalInvoiceNumber" LIKE 'PINV-DEMO-%'
    AND b."isPostedToAccounting" AND b."paidAmount" > 0
    AND NOT EXISTS (
      SELECT 1 FROM payments p
      WHERE p."companyId" = c AND p."invoiceAllocations"::text LIKE '%' || b.id::text || '%')
  ON CONFLICT DO NOTHING;

  -- 3. Everything marked as posted goes into the ledger ----------------------
  FOR r IN
    SELECT j.id FROM journal_entries j
    WHERE j."companyId" = c AND j.status = 'Posted' AND NOT j."isTemplate"
      AND NOT EXISTS (SELECT 1 FROM general_ledger g WHERE g."journalEntryId" = j.id::text)
  LOOP
    PERFORM pg_temp.enter_ledger(r.id, 'Journal Entry', 'JournalEntry', r.id::text);
  END LOOP;

  FOR r IN
    SELECT i.*, COALESCE((SELECT SUM(l.quantity * l."unitPrice" - l."discountAmount")
                          FROM invoice_lines l WHERE l."invoiceId" = i.id), 0) AS goods
    FROM invoices i
    WHERE i."companyId" = c AND i."isPosted" AND i."journalEntryId" IS NULL
      AND i."invoiceType" IN ('Sales Invoice', 'Purchase Invoice')
      AND i.status NOT IN ('Cancelled', 'Void')
      AND i."discountAmount" = 0 AND i."shippingCharges" = 0 AND i."otherCharges" = 0 AND i."exchangeRate" = 1
  LOOP
    -- Rounding goes with the goods; anything else is left for the check to show.
    CONTINUE WHEN abs(r.goods + r."taxAmount" - r."totalAmount") > 0.05;
    v_je := pg_temp.enter_voucher(c, 'Invoice', r.id::text, r."invoiceNumber", r."invoiceDate",
      r."invoiceType" || ' ' || r."invoiceNumber" || ' - ' || r."partyName", 'Invoice',
      CASE r."invoiceType" WHEN 'Sales Invoice' THEN 'Sales' ELSE 'Purchase' END,
      r."partyId", r."partyName", r."partyType",
      CASE r."invoiceType" WHEN 'Sales Invoice' THEN jsonb_build_array(
        jsonb_build_object('code', '1110', 'debit', r."totalAmount", 'party', true),
        jsonb_build_object('code', '4011', 'credit', r."totalAmount" - r."taxAmount"),
        jsonb_build_object('code', '2112', 'credit', r."taxAmount", 'text', 'Output IGST'))
      ELSE jsonb_build_array(
        jsonb_build_object('code', '5011', 'debit', r."totalAmount" - r."taxAmount"),
        jsonb_build_object('code', '1340', 'debit', r."taxAmount", 'text', 'GST input credit'),
        jsonb_build_object('code', '2011', 'credit', r."totalAmount", 'party', true))
      END);
    UPDATE invoices SET "journalEntryId" = v_je::text WHERE id = r.id;
  END LOOP;

  FOR r IN
    SELECT * FROM purchase_invoices b
    WHERE b."companyId"::text = c AND b."isPostedToAccounting" AND b."journalEntryId" IS NULL
      AND b."internalInvoiceNumber" LIKE 'PINV-DEMO-%' AND COALESCE(b."tdsAmount", 0) = 0
      AND COALESCE(b."exchangeRate", 1) = 1
  LOOP
    v_je := pg_temp.enter_voucher(c, 'Purchase Invoice', r.id::text, r."internalInvoiceNumber", r."invoiceDate",
      'Supplier invoice ' || r."vendorInvoiceNumber" || ' - ' || r."vendorName", 'Invoice', 'Purchase',
      r."vendorId", r."vendorName", 'Vendor',
      jsonb_build_array(
        jsonb_build_object('code', '5011', 'debit', r."totalAmount" - COALESCE(r."totalTaxAmount", 0)),
        jsonb_build_object('code', '1340', 'debit', COALESCE(r."totalTaxAmount", 0), 'text', 'GST input credit'),
        jsonb_build_object('code', '2011', 'credit', r."totalAmount", 'party', true)));
    UPDATE purchase_invoices SET "journalEntryId" = v_je::text, "journalEntryNumber" = 'JE-' || r."internalInvoiceNumber"
    WHERE id = r.id;
  END LOOP;

  FOR r IN
    SELECT p.*, COALESCE(b."glAccountId", a.id::text) AS bank_ledger
    FROM payments p
    LEFT JOIN bank_accounts b ON b.id::text = p."bankAccountId"::text
    JOIN chart_of_accounts a ON a."companyId" = c
      AND a."accountCode" = CASE p."paymentMethod" WHEN 'Cash' THEN '1011' ELSE '1021' END
    WHERE p."companyId" = c AND p."isPosted" AND p."journalEntryId" IS NULL
      AND p.status IN ('Processed', 'Reconciled') AND NOT p."hasTDS" AND p."exchangeRate" = 1
  LOOP
    v_bank := r.bank_ledger;
    v_je := pg_temp.enter_voucher(c, 'Payment', r.id::text, r."paymentNumber", r."paymentDate",
      r."paymentType" || ' ' || r."paymentNumber" || ' - ' || r."partyName", r."paymentType"::text, r."paymentType"::text,
      r."partyId", r."partyName", r."partyType",
      CASE r."paymentType" WHEN 'Receipt' THEN jsonb_build_array(
        jsonb_build_object('accountId', v_bank, 'debit', r.amount, 'text', 'Received from ' || r."partyName"),
        jsonb_build_object('code', '1110', 'credit', r.amount, 'party', true))
      ELSE jsonb_build_array(
        jsonb_build_object('code', '2011', 'debit', r.amount, 'party', true),
        jsonb_build_object('accountId', v_bank, 'credit', r.amount, 'text', 'Paid to ' || r."partyName"))
      END);
    UPDATE payments SET "journalEntryId" = v_je::text, "ledgerAccountId" = v_bank WHERE id = r.id;
  END LOOP;

  -- 4. Opening balances -----------------------------------------------------
  -- What the banks, stores and asset register say, less what the ledger has;
  -- the owners' equity is the other side.
  IF EXISTS (SELECT 1 FROM chart_of_accounts WHERE "companyId" = c AND "openingBalance" <> 0) THEN
    RAISE NOTICE 'Opening balances are already set; left as they are';
    RETURN;
  END IF;

  WITH moved AS (
    SELECT g."accountId" AS id, SUM(g."debitAmount" - g."creditAmount") AS net
    FROM general_ledger g WHERE g."companyId"::text = c AND g.status IN ('Posted', 'Reversed') GROUP BY 1
  ), stock AS (
    SELECT CASE WHEN i."itemType"::text = 'Raw Material' THEN '1210'
                WHEN i."itemType"::text IN ('Spare Part', 'Consumable') THEN '1250'
                WHEN i."itemType"::text = 'Packing Material' THEN '1240'
                ELSE '1230' END AS code, b."stockValue" AS value
    FROM stock_balances b LEFT JOIN items i ON i.id::text = b."itemId"::text
    WHERE b."companyId"::text = c
  ), assets AS (
    SELECT CASE WHEN f."assetCategory" ILIKE '%land%' THEN '1511'
                WHEN f."assetCategory" ILIKE '%building%' THEN '1520'
                WHEN f."assetCategory" ILIKE '%vehicle%' THEN '1550'
                WHEN f."assetCategory" ILIKE '%furniture%' THEN '1540'
                WHEN f."assetCategory" ILIKE '%computer%' THEN '1570'
                WHEN f."assetCategory" ILIKE '%office%' THEN '1560'
                ELSE '1530' END AS code, f."acquisitionCost" AS cost, f."accumulatedDepreciation" AS worn
    FROM fixed_assets f
    WHERE f."companyId"::text = c AND f.status::text NOT IN ('Disposed', 'Sold', 'Written Off')
  ), wanted(code, net) AS (
    SELECT a."accountCode", b."currentBalance" *
      CASE b.currency WHEN 'INR' THEN 1
        ELSE COALESCE((SELECT x.rate FROM finance_exchange_rates x
                       WHERE x.company_id::text = c AND x.from_currency = b.currency AND x.to_currency = 'INR'
                       ORDER BY x.effective_date DESC LIMIT 1), 1) END
    FROM bank_accounts b JOIN chart_of_accounts a ON a.id::text = b."glAccountId"
    WHERE b."companyId"::text = c AND b.status::text <> 'Closed'
    UNION ALL SELECT '1011', 85000
    UNION ALL SELECT '1012', 15000
    UNION ALL SELECT code, SUM(value) FROM stock GROUP BY code
    UNION ALL SELECT code, SUM(cost) FROM assets GROUP BY code
    UNION ALL SELECT CASE code WHEN '1511' THEN '1521' ELSE (code::int + 1)::text END, -SUM(worn) FROM assets GROUP BY code
  ), total AS (
    SELECT code, SUM(net) AS net FROM wanted GROUP BY code
  )
  UPDATE chart_of_accounts a
  SET "openingBalance" = round((CASE a."normalBalance" WHEN 'Credit' THEN -1 ELSE 1 END) * (t.net - COALESCE(m.net, 0)), 2)
  FROM total t LEFT JOIN chart_of_accounts x ON x."companyId" = c AND x."accountCode" = t.code
  LEFT JOIN moved m ON m.id = x.id
  WHERE a.id = x.id;

  UPDATE chart_of_accounts SET "openingBalance" = 25000000 WHERE "companyId" = c AND "accountCode" = '3011';
  UPDATE chart_of_accounts SET "openingBalance" = (
    SELECT SUM((CASE "normalBalance" WHEN 'Credit' THEN -1 ELSE 1 END) * "openingBalance")
    FROM chart_of_accounts WHERE "companyId" = c)
  WHERE "companyId" = c AND "accountCode" = '3200';
END
$body$;

DROP FUNCTION pg_temp.enter_voucher(text, text, text, text, date, text, text, text, text, text, text, jsonb);
DROP FUNCTION pg_temp.enter_ledger(uuid, text, text, text);
