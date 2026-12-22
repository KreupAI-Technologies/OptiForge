-- Demo seed — sample records for the screens the other files leave empty.
-- Covers 212 tables: masters, CRM, HR, payroll, sales, finance, logistics,
-- packaging, projects, procurement, after-sales, support and reports.
-- companyId anchors to core_companies row b3000000-0000-4000-8000-000000000001.
-- Safe to run again: ids are fixed and existing rows are left as they are, so
-- records people edited on the demo keep their changes.
-- Dates are relative to the day the file runs. People, customers, suppliers, phone numbers
-- and addresses are invented.
\set company '''b3000000-0000-4000-8000-000000000001'''

-- ============================================================================
-- COMMON MASTERS
-- ============================================================================

INSERT INTO "core_branches"
  ("id", "companyId", "name", "address", "cityId", "updatedAt")
VALUES
  ('5505fda7-3306-48be-8be4-af249adf3b37', :company, 'Coimbatore Works', 'SF 214 Avinashi Road, Peelamedu', (SELECT id FROM "core_cities" ORDER BY "createdAt", id OFFSET 0 LIMIT 1)::text, now()),
  ('fbdb9851-cf62-47d0-87d7-869dda62e628', :company, 'Bengaluru Sales Office', '18 Peenya Industrial Area Phase 2', (SELECT id FROM "core_cities" ORDER BY "createdAt", id OFFSET 1 LIMIT 1)::text, now()),
  ('585acee1-7a0e-4230-89fa-b67eed0948e8', :company, 'Kochi Service Centre', 'NH 66 Bypass, Edappally', (SELECT id FROM "core_cities" ORDER BY "createdAt", id OFFSET 2 LIMIT 1)::text, now()),
  ('304f0d93-c646-4104-8a6c-5586c47657df', :company, 'Pune Warehouse', 'Gat 412 Chakan Industrial Belt', (SELECT id FROM "core_cities" ORDER BY "createdAt", id OFFSET 3 LIMIT 1)::text, now())
ON CONFLICT DO NOTHING;

INSERT INTO "core_departments"
  ("id", "companyId", "name", "branchId", "updatedAt")
VALUES
  ('99c27f21-372a-471c-8469-9916b56835eb', :company, 'Fabrication', '5505fda7-3306-48be-8be4-af249adf3b37', now()),
  ('ffbab1b9-1b16-47ba-8a5d-a9f4ec2cbb5d', :company, 'Assembly and Testing', '5505fda7-3306-48be-8be4-af249adf3b37', now()),
  ('5552b797-59db-4c02-812b-cc6e9475f26d', :company, 'Kitchen Design Studio', 'fbdb9851-cf62-47d0-87d7-869dda62e628', now()),
  ('ce4f7747-e4a0-4119-8bf1-eb4c40af77ac', :company, 'Field Service', '585acee1-7a0e-4230-89fa-b67eed0948e8', now()),
  ('0bd1ed15-8a85-475d-8234-f5c0173a99a9', :company, 'Central Stores', '304f0d93-c646-4104-8a6c-5586c47657df', now())
ON CONFLICT DO NOTHING;

INSERT INTO "core_designations"
  ("id", "companyId", "code", "name", "level", "grade", "updatedAt")
VALUES
  ('45062685-7b10-4b94-8cdc-b65985b264d3', :company, 'DM-PLANT-MGR', 'Plant Manager', 2, 'M2', now()),
  ('1d89dc8a-1c93-4909-8536-69e963282f0e', :company, 'DM-SR-ENG', 'Senior Production Engineer', 4, 'E3', now()),
  ('8fd2cd69-b816-4051-845e-3e14f7458f5e', :company, 'DM-WELD', 'TIG Welder', 6, 'T2', now()),
  ('fd98382d-6d6f-489a-84dc-499ae45b93ac', :company, 'DM-SRV-ENG', 'Field Service Engineer', 5, 'E2', now()),
  ('8acec4d6-07ec-4edd-8185-a6c20d074770', :company, 'DM-KDES', 'Kitchen Designer', 5, 'E2', now())
ON CONFLICT DO NOTHING;

INSERT INTO "core_cost_centers"
  ("id", "companyId", "code", "name", "updatedAt")
VALUES
  ('232985e3-c9b6-4bdf-8b64-b1a1ec835f9e', :company, 'DM-CC-100', 'Sheet Metal Fabrication', now()),
  ('dfedb567-31d7-4de8-8271-b230900512aa', :company, 'DM-CC-200', 'Oven Assembly', now()),
  ('120db0a8-b25d-49ad-8f07-c08b913b219b', :company, 'DM-CC-300', 'Refrigeration Line', now()),
  ('169ed487-2ca9-4fc4-8e0e-16cdcde244a2', :company, 'DM-CC-400', 'Installation and Commissioning', now()),
  ('c80b0d93-221c-4ec1-8bd7-01fedc4655e0', :company, 'DM-CC-500', 'After-sales Service', now())
ON CONFLICT DO NOTHING;

INSERT INTO "core_plants"
  ("id", "companyId", "code", "name", "branchId", "updatedAt")
VALUES
  ('0d99bfda-40eb-4e8c-82b0-b2720c6cb00d', :company, 'DM-PL-01', 'Coimbatore Fabrication Plant', '5505fda7-3306-48be-8be4-af249adf3b37', now()),
  ('0dc9edc8-33d2-4c10-85bf-4ab7ef76fe98', :company, 'DM-PL-02', 'Coimbatore Assembly Plant', '5505fda7-3306-48be-8be4-af249adf3b37', now()),
  ('08dc0f1e-db84-4740-8839-3628fedc01cf', :company, 'DM-PL-03', 'Pune Refrigeration Plant', '304f0d93-c646-4104-8a6c-5586c47657df', now())
ON CONFLICT DO NOTHING;

INSERT INTO "core_currencies"
  ("id", "code", "name", "symbol", "symbolNative", "decimalDigits", "rounding", "updatedAt")
VALUES
  ('3ad91e8d-ce7a-4bf3-8486-791824d46304', 'INR', 'Indian Rupee', '₹', '₹', 2, 0, now()),
  ('5bd45d9b-1ff2-48e5-8a33-c6dcc8dfacd4', 'USD', 'US Dollar', '$', '$', 2, 0, now()),
  ('fa54e636-37dd-4e73-8ff2-c99be0c28dd9', 'EUR', 'Euro', '€', '€', 2, 0, now()),
  ('729b3256-ac53-4a05-8890-8caaeead686f', 'AED', 'UAE Dirham', 'AED', 'د.إ', 2, 0, now()),
  ('91110cff-5deb-4db7-8292-9211bf8e5798', 'GBP', 'Pound Sterling', '£', '£', 2, 0, now())
ON CONFLICT DO NOTHING;

-- The currencies may already exist under other ids, so look them up by code.
INSERT INTO "core_exchange_rates"
  ("id", "companyId", "fromCurrencyId", "toCurrencyId", "rate", "effectiveDate", "updatedAt")
VALUES
  ('08299ef7-003a-4c6c-85af-4d9913171ae6', :company, (SELECT "id" FROM "core_currencies" WHERE "code" = 'USD'), (SELECT "id" FROM "core_currencies" WHERE "code" = 'INR'), 84.35, CURRENT_DATE - 7 + TIME '10:00', now()),
  ('2780855e-1044-43ce-8666-c5db0aa06d93', :company, (SELECT "id" FROM "core_currencies" WHERE "code" = 'EUR'), (SELECT "id" FROM "core_currencies" WHERE "code" = 'INR'), 91.2, CURRENT_DATE - 7 + TIME '10:00', now()),
  ('b8933d4a-edc6-4b14-8d8d-d5c356483c95', :company, (SELECT "id" FROM "core_currencies" WHERE "code" = 'AED'), (SELECT "id" FROM "core_currencies" WHERE "code" = 'INR'), 22.97, CURRENT_DATE - 7 + TIME '10:00', now()),
  ('34b26df9-e5b3-4705-882d-f426cd21234f', :company, (SELECT "id" FROM "core_currencies" WHERE "code" = 'GBP'), (SELECT "id" FROM "core_currencies" WHERE "code" = 'INR'), 107.4, CURRENT_DATE - 7 + TIME '10:00', now())
ON CONFLICT DO NOTHING;

INSERT INTO "core_uoms"
  ("id", "companyId", "code", "name", "updatedAt")
VALUES
  ('e739478a-499f-4c6d-8582-a746d136bfdc', :company, 'NOS', 'Numbers', now()),
  ('19a43306-190a-4976-81ce-0f3f938a26af', :company, 'KG', 'Kilogram', now()),
  ('d2157fa0-48d6-4e51-830d-f84f006544b4', :company, 'GM', 'Gram', now()),
  ('9cbdb171-17b1-4b74-83d8-e3196f8b7370', :company, 'MTR', 'Metre', now()),
  ('fa4f2b5e-7c50-46ea-87e3-3804d71cfeb6', :company, 'MM', 'Millimetre', now()),
  ('64a33489-1f05-4bf6-8be9-6d05c3aada93', :company, 'BOX', 'Box', now())
ON CONFLICT DO NOTHING;

INSERT INTO "core_uom_conversions"
  ("id", "companyId", "fromUomId", "toUomId", "factor", "updatedAt")
VALUES
  ('7b6486be-eb72-490c-83bd-f1a27af07c23', :company, '19a43306-190a-4976-81ce-0f3f938a26af', 'd2157fa0-48d6-4e51-830d-f84f006544b4', 1000, now()),
  ('0d4c525e-1f3b-4e99-863c-e4ec28af2e66', :company, '9cbdb171-17b1-4b74-83d8-e3196f8b7370', 'fa4f2b5e-7c50-46ea-87e3-3804d71cfeb6', 1000, now()),
  ('1db98d15-aa62-4f37-8511-e4ef7f751a93', :company, '64a33489-1f05-4bf6-8be9-6d05c3aada93', 'e739478a-499f-4c6d-8582-a746d136bfdc', 12, now())
ON CONFLICT DO NOTHING;

INSERT INTO "core_brands"
  ("id", "companyId", "name", "updatedAt")
VALUES
  ('a063b7b7-1c70-4222-842a-2633422aa4a9', :company, 'KitchenCraft Pro', now()),
  ('5f6ac8f3-12db-42a7-83ed-9985a8224859', :company, 'FrostLine', now()),
  ('93c57c2d-f0d9-4735-8041-762764a6f013', :company, 'FlameMaster', now()),
  ('02a9ded7-cedf-47cf-8f75-bcbcb8c2f135', :company, 'AquaRinse', now()),
  ('c814da60-86a7-4193-84f7-d3279aff538b', :company, 'VentAir', now())
ON CONFLICT DO NOTHING;

INSERT INTO "core_hsn_sac"
  ("id", "companyId", "code", "description", "gstPercentage", "updatedAt")
VALUES
  ('8213a04c-17c6-4358-8404-4c7f19b635cd', :company, '8419', 'Machinery for treatment of materials by heating: ovens, steamers', 18, now()),
  ('abe763a9-7578-45cc-8cb1-6f5c78d7e9de', :company, '8418', 'Refrigerators, freezers and blast chillers', 18, now()),
  ('ffc20a19-1d1e-48ff-89f9-3d08837224f2', :company, '8422', 'Dish washing machines', 18, now()),
  ('122d9d3f-01e4-4ee5-8d2a-aa8db21f4927', :company, '7321', 'Stoves, ranges and cooking appliances of steel', 18, now()),
  ('75f8ed99-c007-488d-8ebb-8c6d260dbdb3', :company, '9954', 'Installation and construction services', 18, now())
ON CONFLICT DO NOTHING;

INSERT INTO "core_items"
  ("id", "companyId", "code", "name", "description", "itemType", "uomId", "brandId", "hsnSacId", "sku", "purchasePrice", "sellingPrice", "costPrice", "minStockLevel", "maxStockLevel", "reorderLevel", "reorderQuantity", "categoryId", "groupId", "updatedAt")
VALUES
  ('d36c0d8c-dcc7-4560-8732-0272dce9a739', :company, 'DM-ITM-001', 'Combi Oven 10 Tray', 'Electric combi oven with 10 GN 1/1 trays', 'FINISHED_GOOD', 'e739478a-499f-4c6d-8582-a746d136bfdc', 'a063b7b7-1c70-4222-842a-2633422aa4a9', '8213a04c-17c6-4358-8404-4c7f19b635cd', 'CO-10E', 0, 485000, 312000, 2, 12, 3, 4, (SELECT id FROM "core_item_categories" WHERE "companyId" = :company ORDER BY "createdAt", id OFFSET 0 LIMIT 1)::text, (SELECT id FROM "core_item_groups" WHERE "companyId" = :company ORDER BY "createdAt", id OFFSET 0 LIMIT 1)::text, now()),
  ('b733db19-95d2-4b98-8c30-39425617bfd5', :company, 'DM-ITM-002', 'Four Burner Gas Range', 'Open burner range with oven base', 'FINISHED_GOOD', 'e739478a-499f-4c6d-8582-a746d136bfdc', '93c57c2d-f0d9-4735-8041-762764a6f013', '122d9d3f-01e4-4ee5-8d2a-aa8db21f4927', 'GR-4B', 0, 96000, 61500, 4, 25, 6, 8, (SELECT id FROM "core_item_categories" WHERE "companyId" = :company ORDER BY "createdAt", id OFFSET 1 LIMIT 1)::text, (SELECT id FROM "core_item_groups" WHERE "companyId" = :company ORDER BY "createdAt", id OFFSET 1 LIMIT 1)::text, now()),
  ('49cc2ecb-8299-4e5b-8249-d53336b612de', :company, 'DM-ITM-003', 'Undercounter Chiller 250 L', 'Two door undercounter chiller', 'FINISHED_GOOD', 'e739478a-499f-4c6d-8582-a746d136bfdc', '5f6ac8f3-12db-42a7-83ed-9985a8224859', 'abe763a9-7578-45cc-8cb1-6f5c78d7e9de', 'UC-250', 0, 78500, 49800, 4, 20, 6, 6, (SELECT id FROM "core_item_categories" WHERE "companyId" = :company ORDER BY "createdAt", id OFFSET 2 LIMIT 1)::text, (SELECT id FROM "core_item_groups" WHERE "companyId" = :company ORDER BY "createdAt", id OFFSET 2 LIMIT 1)::text, now()),
  ('fac58488-d507-4a43-8412-287cacb7d694', :company, 'DM-ITM-004', 'SS 304 Sheet 1.2 mm', 'Cold rolled stainless sheet, 2B finish', 'RAW_MATERIAL', '19a43306-190a-4976-81ce-0f3f938a26af', '02a9ded7-cedf-47cf-8f75-bcbcb8c2f135', '122d9d3f-01e4-4ee5-8d2a-aa8db21f4927', 'SS304-12', 228, 0, 228, 500, 4000, 900, 1500, (SELECT id FROM "core_item_categories" WHERE "companyId" = :company ORDER BY "createdAt", id OFFSET 3 LIMIT 1)::text, (SELECT id FROM "core_item_groups" WHERE "companyId" = :company ORDER BY "createdAt", id OFFSET 3 LIMIT 1)::text, now()),
  ('ff637a58-8c85-4864-8401-2bff67a35774', :company, 'DM-ITM-005', 'Hood Type Dishwasher', '60 racks an hour hood dishwasher', 'FINISHED_GOOD', 'e739478a-499f-4c6d-8582-a746d136bfdc', '02a9ded7-cedf-47cf-8f75-bcbcb8c2f135', 'ffc20a19-1d1e-48ff-89f9-3d08837224f2', 'DW-60H', 0, 268000, 171000, 2, 8, 2, 3, (SELECT id FROM "core_item_categories" WHERE "companyId" = :company ORDER BY "createdAt", id OFFSET 0 LIMIT 1)::text, (SELECT id FROM "core_item_groups" WHERE "companyId" = :company ORDER BY "createdAt", id OFFSET 0 LIMIT 1)::text, now())
ON CONFLICT DO NOTHING;

INSERT INTO "core_barcodes"
  ("id", "companyId", "code", "barcodeType", "description", "itemId", "updatedAt")
VALUES
  ('e715b9ab-9034-431f-8fab-06422bc60a39', :company, '8901234500011', 'EAN13', 'Combi oven carton label', 'd36c0d8c-dcc7-4560-8732-0272dce9a739', now()),
  ('8351cbe0-113c-44fb-8a6f-473ab51ca472', :company, '8901234500028', 'EAN13', 'Gas range carton label', 'b733db19-95d2-4b98-8c30-39425617bfd5', now()),
  ('ea8787d7-aa08-4267-8978-8ad45132674a', :company, '8901234500035', 'EAN13', 'Chiller carton label', '49cc2ecb-8299-4e5b-8249-d53336b612de', now()),
  ('836061e5-1cf3-47f1-8a9b-45e0bfe5921a', :company, 'DM-ITM-004-L1', 'CODE128', 'Steel sheet bundle label', 'fac58488-d507-4a43-8412-287cacb7d694', now())
ON CONFLICT DO NOTHING;

INSERT INTO "crm_customer_categories"
  ("id", "companyId", "code", "name", "description", "color", "classification", "updatedAt")
VALUES
  ('944667a8-6dad-4189-89ed-a0d245315fbf', :company, 'DM-HOTEL', 'Hotels and Resorts', 'Star hotels, resorts and serviced apartments', '#2563EB', 'Hospitality', now()),
  ('86b3c086-d205-4e0c-86e3-8672105623ba', :company, 'DM-QSR', 'Quick Service Restaurants', 'Chains with standard kitchen layouts', '#F97316', 'Food Service', now()),
  ('b43d114c-ebe0-4a5f-8542-e5edfba8be5a', :company, 'DM-HEALTH', 'Hospitals', 'Hospital kitchens with hygiene compliance needs', '#10B981', 'Institutional', now()),
  ('cf602313-9dab-4f48-87a7-b126819dba8b', :company, 'DM-CAMPUS', 'Schools and Campuses', 'High volume cafeteria kitchens', '#8B5CF6', 'Institutional', now())
ON CONFLICT DO NOTHING;

INSERT INTO "proc_vendor_categories"
  ("id", "companyId", "name", "description", "updatedAt")
VALUES
  ('901b7c03-47af-4b04-85e1-686dbe5beac2', :company, 'Stainless Steel Mills', 'Sheets, coils and tubes in 304 and 316 grades', now()),
  ('7c2cf3dc-4544-4c39-8cd2-5c57e775b06b', :company, 'Refrigeration Components', 'Compressors, condensers and controls', now()),
  ('6ec8ab13-2062-4f0a-83ab-7c8b62826445', :company, 'Electricals and Controls', 'Panels, sensors and heating elements', now()),
  ('d271cda9-2b9a-4e9e-80cb-eb24f4c5fbac', :company, 'Logistics Partners', 'Transport and warehousing suppliers', now())
ON CONFLICT DO NOTHING;

INSERT INTO "proc_vendors"
  ("id", "companyId", "vendorCode", "vendorName", "categoryId", "contactPerson", "email", "phone", "website", "updatedAt")
VALUES
  ('df58dfb1-ea2e-4eaf-8323-58ee1e2f60bd', :company, 'DM-VND-01', 'Kaveri Steel Traders', '901b7c03-47af-4b04-85e1-686dbe5beac2', 'Ganesh Babu', 'sales@kaveristeel.example', '+91-422-555-0101', 'https://kaveristeel.example', now()),
  ('fd69b289-1922-4120-8006-555b5f693d5e', :company, 'DM-VND-02', 'Polar Compressors India', '7c2cf3dc-4544-4c39-8cd2-5c57e775b06b', 'Shalini Rao', 'orders@polarcomp.example', '+91-80-5550-0144', 'https://polarcomp.example', now()),
  ('0f2de68d-1a8a-4e04-8e82-e443fdba63f0', :company, 'DM-VND-03', 'Brightline Controls', '6ec8ab13-2062-4f0a-83ab-7c8b62826445', 'Mathew George', 'care@brightline.example', '+91-484-555-0172', 'https://brightline.example', now()),
  ('00a608a1-413b-433a-8a76-b8aaf19f950b', :company, 'DM-VND-04', 'Westghat Carriers', 'd271cda9-2b9a-4e9e-80cb-eb24f4c5fbac', 'Rohit Patil', 'dispatch@westghat.example', '+91-20-5550-0190', 'https://westghat.example', now())
ON CONFLICT DO NOTHING;

INSERT INTO "fin_accounts"
  ("id", "companyId", "accountCode", "accountName", "level", "accountType", "accountSubType", "description", "isControlAccount", "allowPosting", "parentId", "currency", "updatedAt")
VALUES
  ('0bdea902-a189-4f0c-8588-5b19b30b1ea8', :company, 'DM-1000', 'Current Assets', 1, 'asset', 'current_asset', 'Cash, receivables and stock', false, false, (SELECT id FROM "fin_accounts" WHERE "companyId" = :company ORDER BY "createdAt", id OFFSET 0 LIMIT 1)::text, 'INR', now()),
  ('92ce981f-40c0-4c91-8182-9776f1f9f1b5', :company, 'DM-1100', 'Trade Receivables', 2, 'asset', 'receivable', 'Amounts due from customers', true, true, '0bdea902-a189-4f0c-8588-5b19b30b1ea8', 'INR', now()),
  ('bb4bebe7-e72d-44e4-8762-5b0f1b56c165', :company, 'DM-1200', 'Finished Goods Stock', 2, 'asset', 'inventory', 'Ovens, ranges and chillers ready for sale', false, true, '0bdea902-a189-4f0c-8588-5b19b30b1ea8', 'INR', now()),
  ('46a44f2f-9e57-4114-8a65-0b3669e52345', :company, 'DM-4000', 'Kitchen Equipment Sales', 1, 'revenue', 'operating_revenue', 'Sales of manufactured equipment', false, true, (SELECT id FROM "fin_accounts" WHERE "companyId" = :company ORDER BY "createdAt", id OFFSET 3 LIMIT 1)::text, 'INR', now()),
  ('3336622b-db23-4da9-8997-e61dcf405d1e', :company, 'DM-5000', 'Cost of Goods Sold', 1, 'expense', 'direct_cost', 'Material, labour and overhead of goods sold', false, true, (SELECT id FROM "fin_accounts" WHERE "companyId" = :company ORDER BY "createdAt", id OFFSET 0 LIMIT 1)::text, 'INR', now())
ON CONFLICT DO NOTHING;

INSERT INTO "fin_bank_accounts"
  ("id", "companyId", "bankName", "branchName", "accountNumber", "accountType", "ifscCode", "accountHolderName", "isPrimary", "currency", "updatedAt")
VALUES
  ('71707e1f-9740-491c-866d-0210706e2ceb', :company, 'HDFC Bank', 'Peelamedu', '50200011122233', 'current', 'HDFC0000445', 'Demo Kitchen Equipment Ltd', true, 'INR', now()),
  ('e6e84761-7da6-4215-89d7-2a50ff548fd4', :company, 'State Bank of India', 'Coimbatore Main', '38800112233', 'current', 'SBIN0000827', 'Demo Kitchen Equipment Ltd', false, 'INR', now()),
  ('c7820c8d-b351-4404-8dd0-2386e41d49a8', :company, 'ICICI Bank', 'Peenya', '002405009911', 'cash_credit', 'ICIC0000024', 'Demo Kitchen Equipment Ltd', false, 'INR', now())
ON CONFLICT DO NOTHING;

INSERT INTO "fin_taxes"
  ("id", "companyId", "taxCode", "taxName", "taxType", "description", "rate", "updatedAt")
VALUES
  ('a7307a64-ef7a-49b2-8a68-eb544c0dd113', :company, 'DM-GST18', 'GST 18 percent', 'GST', 'Standard rate for kitchen equipment', 18, now()),
  ('5e1fbeb6-5bba-4684-8c44-0f675d7ca792', :company, 'DM-GST12', 'GST 12 percent', 'GST', 'Reduced rate for selected parts', 12, now()),
  ('b0546d0e-62d9-47b5-894d-dca505787f98', :company, 'DM-GST5', 'GST 5 percent', 'GST', 'Transport services', 5, now()),
  ('9236e3f1-96c1-41ba-8e15-7f361e485313', :company, 'DM-TDS194C', 'TDS 194C Contractors', 'TDS', 'Deduction on contractor payments', 2, now())
ON CONFLICT DO NOTHING;

INSERT INTO "fin_payment_terms"
  ("id", "companyId", "termCode", "termName", "description", "paymentType", "dueDays", "applicableTo", "isDefault", "updatedAt")
VALUES
  ('92918ed3-969c-440a-8902-8d09083904f7', :company, 'DM-NET30', 'Net 30 days', 'Full payment within 30 days of invoice', 'credit', 30, 'both', true, now()),
  ('30397826-cb96-4380-8c24-845c8a552df8', :company, 'DM-NET45', 'Net 45 days', 'For key accounts with approved limit', 'credit', 45, 'customer', false, now()),
  ('0f91dd4f-1fc8-4145-88e9-ae76e1da6d6a', :company, 'DM-ADV50', '50 percent advance', 'Half with the order, balance before dispatch', 'advance', 0, 'customer', false, now()),
  ('74a65bf9-d694-4c8b-8e99-c136f733c8d5', :company, 'DM-COD', 'Cash on delivery', 'Payment when goods are handed over', 'immediate', 0, 'both', false, now())
ON CONFLICT DO NOTHING;

INSERT INTO "fin_price_lists"
  ("id", "companyId", "priceListCode", "priceListName", "description", "effectiveFrom", "effectiveTo", "customerCategory", "applicableFor", "pricingMethod", "markupPercentage", "includeTax", "isDefault", "currency", "updatedAt")
VALUES
  ('0473d82e-3370-454b-8896-349817b9f829', :company, 'DM-PL-STD', 'Standard Price List', 'List prices for walk-in and small orders', CURRENT_DATE - 120 + TIME '10:00', CURRENT_DATE + 245 + TIME '10:00', 'all', 'sales', 'fixed', 0, false, true, 'INR', now()),
  ('3c16c852-4c78-4742-86a5-508b47aeb730', :company, 'DM-PL-DLR', 'Dealer Price List', 'Prices for appointed dealers', CURRENT_DATE - 120 + TIME '10:00', CURRENT_DATE + 245 + TIME '10:00', 'dealer', 'sales', 'markup', 12, false, false, 'INR', now()),
  ('251df1bd-a1d0-4145-8fd8-92ffeb8d6ada', :company, 'DM-PL-EXP', 'Export Price List', 'Ex-works prices for exports', CURRENT_DATE - 60 + TIME '10:00', CURRENT_DATE + 305 + TIME '10:00', 'export', 'sales', 'markup', 22, false, false, 'INR', now())
ON CONFLICT DO NOTHING;

INSERT INTO "mfg_work_centers"
  ("id", "companyId", "code", "name", "type", "departmentId", "location", "dailyCapacity", "uomId", "efficiency", "updatedAt")
VALUES
  ('97c58c53-c114-4562-8fbf-6fdf9b4fe0bc', :company, 'DM-WC-LASER', 'Laser Cutting Cell', 'Cutting', '99c27f21-372a-471c-8469-9916b56835eb', 'Bay 1', 180, 'e739478a-499f-4c6d-8582-a746d136bfdc', 91, now()),
  ('c1a1b4d5-3915-481a-870e-d10cef104da1', :company, 'DM-WC-BEND', 'CNC Bending Cell', 'Forming', '99c27f21-372a-471c-8469-9916b56835eb', 'Bay 2', 150, 'e739478a-499f-4c6d-8582-a746d136bfdc', 87, now()),
  ('374e0cd0-d25c-488a-8ef2-c3ff7bc5023f', :company, 'DM-WC-WELD', 'TIG Welding Bay', 'Welding', '99c27f21-372a-471c-8469-9916b56835eb', 'Bay 3', 64, 'e739478a-499f-4c6d-8582-a746d136bfdc', 82, now()),
  ('5ca38acd-278f-46a1-87fe-4f9a8c927ea0', :company, 'DM-WC-ASSY', 'Oven Assembly Line', 'Assembly', 'ffbab1b9-1b16-47ba-8a5d-a9f4ec2cbb5d', 'Bay 5', 12, 'e739478a-499f-4c6d-8582-a746d136bfdc', 88, now()),
  ('78666edb-5732-4e3a-843f-8c5936420475', :company, 'DM-WC-TEST', 'Final Test Bench', 'Testing', 'ffbab1b9-1b16-47ba-8a5d-a9f4ec2cbb5d', 'Bay 6', 16, 'e739478a-499f-4c6d-8582-a746d136bfdc', 94, now())
ON CONFLICT DO NOTHING;

INSERT INTO "mfg_machines"
  ("id", "companyId", "machineCode", "machineName", "description", "category", "manufacturer", "model", "serialNumber", "capacity", "power", "plantId", "workCenterId", "purchaseDate", "purchaseCost", "warrantyExpiry", "efficiency", "utilizationRate", "updatedAt")
VALUES
  ('876e9ca6-7a05-47a5-8931-59049b37ce78', :company, 'DM-MC-01', 'Fibre Laser 3 kW', 'Cuts stainless sheet up to 8 mm', 'Cutting', 'LaserWorks', 'LW-3015', 'LW3015-2207', '180 parts a day', '3 kW', '0d99bfda-40eb-4e8c-82b0-b2720c6cb00d', '97c58c53-c114-4562-8fbf-6fdf9b4fe0bc', CURRENT_DATE - 820 + TIME '10:00', 6800000, CURRENT_DATE + 275 + TIME '10:00', 91, 78, now()),
  ('c7114fae-9b36-4e23-8df5-3b255d6269ec', :company, 'DM-MC-02', 'CNC Press Brake 110 T', 'Panel bending for bodies and doors', 'Forming', 'BendTech', 'PB-110', 'PB110-1184', '150 bends an hour', '11 kW', '0d99bfda-40eb-4e8c-82b0-b2720c6cb00d', 'c1a1b4d5-3915-481a-870e-d10cef104da1', CURRENT_DATE - 1100 + TIME '10:00', 3250000, CURRENT_DATE - 5 + TIME '10:00', 87, 71, now()),
  ('793b19fd-aeb5-45ba-8c96-f28dd31852ce', :company, 'DM-MC-03', 'TIG Welding Set 300 A', 'Food grade weld joints', 'Welding', 'ArcLine', 'TIG-300', 'TIG300-5521', '32 joints a shift', '9 kW', '0d99bfda-40eb-4e8c-82b0-b2720c6cb00d', '374e0cd0-d25c-488a-8ef2-c3ff7bc5023f', CURRENT_DATE - 640 + TIME '10:00', 285000, CURRENT_DATE + 90 + TIME '10:00', 82, 66, now()),
  ('6fa0af6b-7b74-40d4-88a8-a8d22aa50660', :company, 'DM-MC-04', 'Refrigerant Charging Unit', 'Charges and leak tests chillers', 'Testing', 'CoolServe', 'RC-20', 'RC20-0416', '20 units a shift', '2 kW', '08dc0f1e-db84-4740-8839-3628fedc01cf', '78666edb-5732-4e3a-843f-8c5936420475', CURRENT_DATE - 410 + TIME '10:00', 540000, CURRENT_DATE + 320 + TIME '10:00', 94, 59, now())
ON CONFLICT DO NOTHING;

INSERT INTO "mfg_operations"
  ("id", "companyId", "code", "name", "description", "workCenterId", "setupTime", "runTime", "updatedAt")
VALUES
  ('43ec6747-7958-432b-8ded-974c95e3a56e', :company, 'DM-OP-10', 'Laser cut panels', 'Cut body and door blanks', '97c58c53-c114-4562-8fbf-6fdf9b4fe0bc', 15, 4, now()),
  ('4df86124-ec9f-4195-8c64-4120e143abf0', :company, 'DM-OP-20', 'Bend panels', 'Bend per drawing with 0.5 mm tolerance', 'c1a1b4d5-3915-481a-870e-d10cef104da1', 20, 6, now()),
  ('91798c7f-3244-4883-83f7-622cd5cc7d4c', :company, 'DM-OP-30', 'Weld body', 'TIG weld and passivate', '374e0cd0-d25c-488a-8ef2-c3ff7bc5023f', 10, 35, now()),
  ('8e1cd36f-4703-4475-8215-f61f03a80a49', :company, 'DM-OP-40', 'Assemble oven', 'Fit heating, fan and controls', '5ca38acd-278f-46a1-87fe-4f9a8c927ea0', 25, 95, now()),
  ('1048caaa-8732-4de8-8f9e-2671d1fa290a', :company, 'DM-OP-50', 'Final test', 'Heat, steam and safety test', '78666edb-5732-4e3a-843f-8c5936420475', 10, 40, now())
ON CONFLICT DO NOTHING;

INSERT INTO "mfg_routings"
  ("id", "companyId", "code", "name", "itemId", "isDefault", "updatedAt")
VALUES
  ('eec84539-89bb-42ca-8359-ee3df15f78d4', :company, 'DM-RT-CO10', 'Combi Oven 10 Tray routing', 'd36c0d8c-dcc7-4560-8732-0272dce9a739', true, now()),
  ('fc1afb5a-11d7-4ee9-8e20-529188f451f5', :company, 'DM-RT-GR4', 'Gas Range routing', 'b733db19-95d2-4b98-8c30-39425617bfd5', true, now()),
  ('fe952f6b-f626-49c8-827d-984f6a2cc275', :company, 'DM-RT-UC250', 'Undercounter Chiller routing', '49cc2ecb-8299-4e5b-8249-d53336b612de', true, now())
ON CONFLICT DO NOTHING;

INSERT INTO "mfg_tools"
  ("id", "companyId", "code", "name", "description", "category", "lastSharpened", "nextService", "updatedAt")
VALUES
  ('b30cadf4-1141-4d5e-8e81-1132f978f0f1', :company, 'DM-TL-01', 'V-die 16 mm', 'Lower die for 1.2 to 2 mm sheet', 'Press Tool', CURRENT_DATE - 40 + TIME '10:00', CURRENT_DATE + 50 + TIME '10:00', now()),
  ('2979243f-a93e-4c73-8ad0-d87f95a56bf8', :company, 'DM-TL-02', 'Punch 88 degree', 'Upper punch for door panels', 'Press Tool', CURRENT_DATE - 32 + TIME '10:00', CURRENT_DATE + 58 + TIME '10:00', now()),
  ('9ad6969b-94bc-4aaa-87ac-19a62df4a392', :company, 'DM-TL-03', 'Hole saw 63 mm', 'Cable gland holes', 'Cutting', CURRENT_DATE - 12 + TIME '10:00', CURRENT_DATE + 18 + TIME '10:00', now()),
  ('2a0b7702-bab6-4627-864e-36c7dbc4db24', :company, 'DM-TL-04', 'Torque wrench 40 Nm', 'Burner and gas fittings', 'Hand Tool', CURRENT_DATE - 90 + TIME '10:00', CURRENT_DATE + 5 + TIME '10:00', now())
ON CONFLICT DO NOTHING;

INSERT INTO "mfg_quality_parameters"
  ("id", "companyId", "code", "name", "description", "unit", "minValue", "maxValue", "targetValue", "updatedAt")
VALUES
  ('cef9ab93-de58-4bbc-87d5-192b6c990b4c', :company, 'DM-QP-01', 'Cavity temperature', 'Oven at 180 degrees after 20 minutes', '°C', 175, 185, 180, now()),
  ('58634e39-a4de-4a4f-87b5-e901d93fadc6', :company, 'DM-QP-02', 'Weld undercut', 'Largest undercut on food side joints', 'mm', 0, 0.3, 0, now()),
  ('99227f81-3f13-44ad-8240-7ecbd70c788c', :company, 'DM-QP-03', 'Gas leak rate', 'Leak at 1.5 times working pressure', 'ml/min', 0, 2, 0, now()),
  ('ba8f2454-2fa7-4668-86e7-73ba319e92ba', :company, 'DM-QP-04', 'Surface roughness', 'Food contact surfaces', 'µm', 0.2, 0.8, 0.5, now())
ON CONFLICT DO NOTHING;

INSERT INTO "mfg_skills"
  ("id", "companyId", "name", "description", "category", "updatedAt")
VALUES
  ('faa440ff-4877-41d5-8bda-b928d1892e56', :company, 'TIG Welding', 'Stainless welding to food grade finish', 'Fabrication', now()),
  ('b20c4277-4554-45ea-884d-3bcdbd70e4db', :company, 'Gas Fitting', 'Certified for commercial gas appliances', 'Assembly', now()),
  ('73d27523-af7a-44ee-873a-6188b8f7a9ae', :company, 'Refrigeration Charging', 'Handling of R290 and R134a', 'Refrigeration', now()),
  ('33b7128c-c291-437f-8e9d-b294e62c8ca5', :company, 'Control Panel Wiring', 'Wiring to IEC 60204', 'Electrical', now())
ON CONFLICT DO NOTHING;

INSERT INTO "mfg_batches"
  ("id", "companyId", "batchNumber", "itemId", "manufacturingDate", "quantity", "updatedAt")
VALUES
  ('dc7f53ac-50cb-4f6e-8374-68ef3720ae0b', :company, 'DM-BT-2601', 'd36c0d8c-dcc7-4560-8732-0272dce9a739', CURRENT_DATE - 18 + TIME '10:00', 6, now()),
  ('a4054b92-a5d7-4053-88e7-8780295ead87', :company, 'DM-BT-2602', 'b733db19-95d2-4b98-8c30-39425617bfd5', CURRENT_DATE - 11 + TIME '10:00', 20, now()),
  ('e9e1430a-cb49-4e1c-8fba-6aabf68e54e0', :company, 'DM-BT-2603', '49cc2ecb-8299-4e5b-8249-d53336b612de', CURRENT_DATE - 4 + TIME '10:00', 15, now())
ON CONFLICT DO NOTHING;

-- ============================================================================
-- KITCHEN MASTERS
-- ============================================================================

INSERT INTO "mfg_kitchen_cabinet_types"
  ("id", "companyId", "code", "name", "category", "subcategory", "widthOptions", "depth", "height", "unit", "doors", "drawers", "shelves", "features", "materials", "finishOptions", "hardwareIncluded", "basePrice", "installationType", "weightCapacity", "updatedAt")
VALUES
  ('06db628e-4671-43dc-8ba8-34750b4df015', :company, 'DM-CAB-B2', 'Two Door Base Cabinet', 'Base', 'Standard', '600, 800, 900', 560, 720, 'mm', 2, 0, 1, ARRAY['Soft close', 'Adjustable legs']::text[], ARRAY['SS 304', 'Marine Ply']::text[], ARRAY['Matt', 'Brushed']::text[], ARRAY['Hinges', 'Handles']::text[], 14500, 'Floor', 80, now()),
  ('f3d5c831-e815-4c20-83fc-2383ff22e40b', :company, 'DM-CAB-D3', 'Three Drawer Base', 'Base', 'Drawer', '600, 900', 560, 720, 'mm', 0, 3, 0, ARRAY['Full extension', 'Soft close']::text[], ARRAY['SS 304']::text[], ARRAY['Brushed']::text[], ARRAY['Runners', 'Handles']::text[], 21800, 'Floor', 60, now()),
  ('38fdc205-9e36-4994-85d3-0c7accf6eae1', :company, 'DM-CAB-W2', 'Wall Cabinet', 'Wall', 'Lift-up', '600, 900', 320, 600, 'mm', 1, 0, 2, ARRAY['Lift-up door']::text[], ARRAY['Marine Ply']::text[], ARRAY['Gloss', 'Matt']::text[], ARRAY['Gas lift']::text[], 11200, 'Wall', 35, now()),
  ('ef326672-00c8-4b15-8904-bb95d282de1c', :company, 'DM-CAB-T1', 'Tall Pantry Unit', 'Tall', 'Pantry', '600', 560, 2100, 'mm', 2, 0, 6, ARRAY['Pull-out baskets']::text[], ARRAY['Marine Ply']::text[], ARRAY['Laminate']::text[], ARRAY['Baskets', 'Hinges']::text[], 38900, 'Floor', 150, now())
ON CONFLICT DO NOTHING;

INSERT INTO "mfg_kitchen_hardware"
  ("id", "companyId", "code", "name", "category", "subcategory", "brand", "priceMin", "priceMax", "warranty", "installationType", "features", "stock", "reorderLevel", "updatedAt")
VALUES
  ('2234070d-3b5f-43bd-82ce-8edd972746ae', :company, 'DM-HW-H110', 'Soft Close Hinge 110', 'Hinges', 'Concealed', 'KitchenCraft Pro', 85, 140, '5 years', 'Screw-on', ARRAY['Soft close', 'Clip-on']::text[], 640, 200, now()),
  ('a5cf340b-1363-453f-86a0-d06fd2e0a934', :company, 'DM-HW-R500', 'Tandem Drawer Runner 500', 'Runners', 'Full extension', 'KitchenCraft Pro', 980, 1450, '10 years', 'Undermount', ARRAY['40 kg load', 'Soft close']::text[], 120, 40, now()),
  ('3ef16eaa-aa65-4803-81c9-f7d537739312', :company, 'DM-HW-B450', 'Pull-out Bottle Rack', 'Baskets', 'Pull-out', 'KitchenCraft Pro', 2600, 3400, '2 years', 'Side mount', ARRAY['SS 304 wire']::text[], 28, 10, now())
ON CONFLICT DO NOTHING;

INSERT INTO "mfg_kitchen_finishes"
  ("id", "companyId", "code", "name", "category", "subcategory", "colors", "applicationMethod", "suitableFor", "coverageValue", "coverageUnit", "pricePerUnit", "maintenance", "warranty", "updatedAt")
VALUES
  ('04452b5e-27ae-42e3-8d63-335aaf671c15', :company, 'DM-FN-BR', 'Brushed Stainless No. 4', 'Metal', 'Brushed', ARRAY['Silver']::text[], ARRAY['Abrasive belt']::text[], ARRAY['Worktops', 'Doors']::text[], 1, 'sq m', 320, 'Wipe along the grain', 'Life of product', now()),
  ('c0a036b1-3a43-4323-81f9-c7d2edf6ebc0', :company, 'DM-FN-PC', 'Powder Coat Matt', 'Coating', 'Powder', ARRAY['White', 'Graphite', 'Sage']::text[], ARRAY['Electrostatic spray']::text[], ARRAY['Panels', 'Frames']::text[], 8, 'sq m/kg', 410, 'Mild detergent', '5 years', now()),
  ('344ccca3-5f1d-4bb6-89cf-faf572a8436b', :company, 'DM-FN-LM', 'High Pressure Laminate', 'Laminate', 'Textured', ARRAY['Oak', 'Walnut']::text[], ARRAY['Press bonding']::text[], ARRAY['Cabinet doors']::text[], 2.9, 'sq m/sheet', 1850, 'Damp cloth', '7 years', now())
ON CONFLICT DO NOTHING;

INSERT INTO "mfg_kitchen_material_grades"
  ("id", "companyId", "code", "name", "category", "grade", "qualityStandards", "applications", "features", "pricePerUnit", "unit", "minOrderQuantity", "supplierRating", "leadTime", "warranty", "updatedAt")
VALUES
  ('84c0463a-7027-4e8c-8da2-001a7624bb42', :company, 'DM-MG-304', 'Stainless Steel 304', 'Metal', '304', ARRAY['ASTM A240']::text[], ARRAY['Worktops', 'Sinks']::text[], ARRAY['Corrosion resistant', 'Food safe']::text[], 228, 'kg', 200, 4.6, '7 days', '10 years', now()),
  ('d732ef66-18a4-479f-808c-626294622889', :company, 'DM-MG-316', 'Stainless Steel 316', 'Metal', '316', ARRAY['ASTM A240']::text[], ARRAY['Coastal kitchens', 'Hospitals']::text[], ARRAY['Chloride resistant']::text[], 342, 'kg', 200, 4.5, '12 days', '15 years', now()),
  ('c987b643-ae89-4e68-8e32-745d68f67ac5', :company, 'DM-MG-BWP', 'Marine Plywood', 'Wood', 'BWP', ARRAY['IS 710']::text[], ARRAY['Cabinet carcass']::text[], ARRAY['Boiling water proof']::text[], 118, 'sq ft', 64, 4.2, '4 days', '7 years', now())
ON CONFLICT DO NOTHING;

INSERT INTO "mfg_kitchen_layouts"
  ("id", "companyId", "code", "name", "layoutType", "style", "features", "appliances", "estimatedCost", "popularity", "updatedAt")
VALUES
  ('da831872-01b9-4736-8476-ba6d15049b3f', :company, 'DM-LY-L', 'Compact L-shape', 'L-Shape', 'Modern', ARRAY['Corner carousel', 'Tall unit']::text[], ARRAY['Hob', 'Hood', 'Oven']::text[], 425000, 88, now()),
  ('045edfdf-da59-40a2-87c3-620b2d699733', :company, 'DM-LY-ISL', 'Island Show Kitchen', 'Island', 'Contemporary', ARRAY['Island counter', 'Pendant lighting']::text[], ARRAY['Induction hob', 'Wine chiller']::text[], 1250000, 74, now()),
  ('faa33a3c-cf10-4b1a-87fb-4d4d3dfec7f7', :company, 'DM-LY-PAR', 'Parallel Commercial Line', 'Parallel', 'Industrial', ARRAY['Hot line', 'Cold line', 'Pass']::text[], ARRAY['Combi oven', 'Range', 'Fryer']::text[], 2850000, 91, now())
ON CONFLICT DO NOTHING;

INSERT INTO "mfg_kitchen_installation_types"
  ("id", "companyId", "code", "name", "category", "complexity", "prerequisites", "steps", "materials", "suitableFor", "costMin", "costMax", "durationValue", "durationUnit", "warranty", "safetyRequirements", "updatedAt")
VALUES
  ('4dabb24b-42a4-4018-8a16-c2ff98881a0d', :company, 'DM-IN-STD', 'Standard Modular Installation', 'Residential', 'Medium', ARRAY['Finished floor', 'Power points ready']::text[], ARRAY['Mark levels', 'Fix carcass', 'Fit doors', 'Align']::text[], ARRAY['Anchors', 'Silicone']::text[], ARRAY['L-Shape', 'Parallel']::text[], 35000, 70000, 3, 'days', '1 year', ARRAY['Gloves', 'Goggles']::text[], now()),
  ('e48c41a7-1444-4ac9-8932-ef7237526220', :company, 'DM-IN-COM', 'Commercial Kitchen Commissioning', 'Commercial', 'High', ARRAY['Gas line certified', 'Exhaust ducting done']::text[], ARRAY['Position equipment', 'Connect services', 'Test', 'Train staff']::text[], ARRAY['Flexible gas hose', 'Drain kit']::text[], ARRAY['Hotel', 'Hospital']::text[], 150000, 600000, 10, 'days', '1 year', ARRAY['Gas detector', 'Lockout kit']::text[], now())
ON CONFLICT DO NOTHING;

INSERT INTO "mfg_kitchen_appliances"
  ("id", "companyId", "code", "name", "category", "subcategory", "brand", "model", "energyRating", "color", "warranty", "price", "installationRequired", "installationCost", "availability", "leadTime", "rating", "reviews", "updatedAt")
VALUES
  ('c6b15c64-eb4f-4b49-8fcc-f5bf1f98a503', :company, 'DM-AP-HOB', 'Induction Hob 4 Zone', 'Cooking', 'Hob', 'FlameMaster', 'IH-460', '5 star', ARRAY['Black']::text[], '2 years', 48500, true, 2500, 'In Stock', '3 days', 4.6, 128, now()),
  ('b27db3cf-0196-48b3-8805-2debfd30e9e3', :company, 'DM-AP-HD', 'Chimney Hood 90 cm', 'Ventilation', 'Hood', 'VentAir', 'VH-90', '4 star', ARRAY['Silver']::text[], '5 years', 26900, true, 1800, 'In Stock', '3 days', 4.4, 96, now()),
  ('d6f8e3f0-bee7-42cd-8b87-0e21c2bb9e98', :company, 'DM-AP-DW', 'Built-in Dishwasher', 'Cleaning', 'Dishwasher', 'AquaRinse', 'AR-14', '5 star', ARRAY['Silver']::text[], '2 years', 58900, true, 2200, 'Made to Order', '14 days', 4.5, 61, now())
ON CONFLICT DO NOTHING;

INSERT INTO "mfg_counter_materials"
  ("id", "companyId", "code", "name", "materialType", "category", "thickness", "colors", "finishes", "durability", "heatResistance", "stainResistance", "scratchResistance", "pricePerSqFt", "minimumOrderSqFt", "leadTimeDays", "careInstructions", "warranty", "supplier", "origin", "updatedAt")
VALUES
  ('18440843-ccdc-48b3-8cd7-4bd5bcceb9ef', :company, 'DM-CM-SS', 'Stainless Worktop 1.5 mm', 'Stainless Steel', 'Metal', ARRAY['1.5 mm', '2 mm']::text[], ARRAY['Silver']::text[], ARRAY['Brushed']::text[], 'High', 'High', 'High', 'Medium', 780, 20, 6, 'Wipe along the grain', '10 years', 'Kaveri Steel Traders', 'India', now()),
  ('426aa95a-33ff-4a16-8aa1-c344567361c6', :company, 'DM-CM-QZ', 'Engineered Quartz', 'Quartz', 'Stone', ARRAY['15 mm', '20 mm']::text[], ARRAY['White', 'Grey', 'Black']::text[], ARRAY['Polished', 'Honed']::text[], 'High', 'Medium', 'High', 'High', 620, 30, 10, 'Neutral cleaner only', '10 years', 'Deccan Stoneworks', 'India', now()),
  ('29726363-8170-4d3f-8226-8c0cabde0576', :company, 'DM-CM-GR', 'Black Granite', 'Granite', 'Stone', ARRAY['18 mm']::text[], ARRAY['Black']::text[], ARRAY['Polished', 'Leather']::text[], 'High', 'High', 'Medium', 'High', 310, 30, 5, 'Seal once a year', '5 years', 'Deccan Stoneworks', 'India', now())
ON CONFLICT DO NOTHING;

-- ============================================================================
-- CRM
-- ============================================================================

INSERT INTO "crm_contacts"
  ("id", "companyId", "firstName", "lastName", "email", "phone", "position", "department", "city", "state", "country", "value", "lastContactDate", "notes", "tags", "customerId", "customerName", "updatedAt")
VALUES
  ('a13b433c-2588-4c27-8c00-f8bafeee02c9', :company, 'Amelia', 'Torres', 'amelia@bluefighotels.com', '+1-212-555-0132', 'Procurement Director', 'Purchasing', 'New York', 'NY', 'USA', 185000, CURRENT_DATE - 6 + TIME '10:00', 'Wants the Chelsea property fitted before spring', ARRAY['decision-maker', 'hotel']::text[], (SELECT id FROM "crm_customers" WHERE "companyId" = :company AND "customerName" = 'Blue Fig Hotels Group' LIMIT 1)::text, 'Blue Fig Hotels Group', now()),
  ('f1e47001-26d1-417d-8e29-ef289d4fbb28', :company, 'Raj', 'Patel', 'raj@campusdining.edu', '+1-617-555-0155', 'Operations Manager', 'Dining Services', 'Boston', 'MA', 'USA', 92000, CURRENT_DATE - 13 + TIME '10:00', 'Prefers calls after 2 pm', ARRAY['campus']::text[], (SELECT id FROM "crm_customers" WHERE "companyId" = :company AND "customerName" = 'Campus Dining Co-op' LIMIT 1)::text, 'Campus Dining Co-op', now()),
  ('3018abb8-ec24-45bc-853f-9cfed4b4380c', :company, 'Priya', 'Shah', 'priya@goldenspoon.com', '+1-480-555-0214', 'Franchise Head', 'Expansion', 'Phoenix', 'AZ', 'USA', 240000, CURRENT_DATE - 3 + TIME '10:00', 'Rolling out 12 outlets next year', ARRAY['key-account', 'franchise']::text[], (SELECT id FROM "crm_customers" WHERE "companyId" = :company AND "customerName" = 'Golden Spoon Franchises' LIMIT 1)::text, 'Golden Spoon Franchises', now()),
  ('70bafe26-c076-43f6-86d1-ab4a3eff0f6d', :company, 'Marcus', 'Lee', 'marcus@harbourgrill.com', '+1-415-555-0110', 'Executive Chef', 'Kitchen', 'San Francisco', 'CA', 'USA', 75000, CURRENT_DATE - 21 + TIME '10:00', 'Asked for a combi oven demonstration', ARRAY['chef']::text[], (SELECT id FROM "crm_customers" WHERE "companyId" = :company AND "customerName" = 'Harbour Grill Restaurants' LIMIT 1)::text, 'Harbour Grill Restaurants', now()),
  ('aebcbeb0-3958-4656-8ee6-6cec9e48394f', :company, 'Henrik', 'Olsen', 'henrik@lakesideresort.com', '+1-305-555-0227', 'General Manager', 'Management', 'Miami', 'FL', 'USA', 130000, CURRENT_DATE - 9 + TIME '10:00', 'Needs marine grade steel', ARRAY['resort']::text[], (SELECT id FROM "crm_customers" WHERE "companyId" = :company AND "customerName" = 'Lakeside Resort & Spa' LIMIT 1)::text, 'Lakeside Resort & Spa', now())
ON CONFLICT DO NOTHING;

INSERT INTO "crm_opportunities"
  ("id", "companyId", "opportunityNumber", "name", "description", "contactId", "stage", "probability", "amount", "expectedCloseDate", "leadSource", "notes", "tags", "customerId", "customerName", "currency", "campaignId", "ownerId", "ownerName", "updatedAt")
VALUES
  ('e51a8671-9dac-4259-89d1-07006a68baeb', :company, 'OPP-DEMO-1001', 'Chelsea hotel kitchen refit', 'Full hot line and dishwash area for a 180 room hotel', 'a13b433c-2588-4c27-8c00-f8bafeee02c9', 'proposal', 60, 14500000, CURRENT_DATE + 35 + TIME '10:00', 'referral', 'Budget approved by the board', ARRAY['hotel']::text[], (SELECT id FROM "crm_customers" WHERE "companyId" = :company AND "customerName" = 'Blue Fig Hotels Group' LIMIT 1)::text, 'Blue Fig Hotels Group', 'INR', (SELECT id FROM "crm_campaigns" WHERE "companyId" = :company ORDER BY "createdAt", id OFFSET 0 LIMIT 1), (SELECT id FROM "hr_employees" WHERE "companyId" = :company AND "employeeCode" = 'EMP0002' LIMIT 1)::text, 'Priya Sharma', now()),
  ('3b72b80e-ff48-413d-837d-aa46b9ef61f0', :company, 'OPP-DEMO-1002', 'Campus dining hall upgrade', 'Two dining halls, 3,000 covers a day', 'f1e47001-26d1-417d-8e29-ef289d4fbb28', 'qualification', 30, 7200000, CURRENT_DATE + 70 + TIME '10:00', 'website', 'Tender expected next month', ARRAY['campus']::text[], (SELECT id FROM "crm_customers" WHERE "companyId" = :company AND "customerName" = 'Campus Dining Co-op' LIMIT 1)::text, 'Campus Dining Co-op', 'INR', (SELECT id FROM "crm_campaigns" WHERE "companyId" = :company ORDER BY "createdAt", id OFFSET 1 LIMIT 1), (SELECT id FROM "hr_employees" WHERE "companyId" = :company AND "employeeCode" = 'EMP0003' LIMIT 1)::text, 'Anita Desai', now()),
  ('03e3b079-bbc0-47e7-8452-c9f20dce5eec', :company, 'OPP-DEMO-1003', 'Franchise standard kitchen, 12 outlets', 'Repeat layout with yearly rate contract', '3018abb8-ec24-45bc-853f-9cfed4b4380c', 'negotiation', 75, 21600000, CURRENT_DATE + 20 + TIME '10:00', 'existing_customer', 'Asking for net 45 terms', ARRAY['franchise']::text[], (SELECT id FROM "crm_customers" WHERE "companyId" = :company AND "customerName" = 'Golden Spoon Franchises' LIMIT 1)::text, 'Golden Spoon Franchises', 'INR', (SELECT id FROM "crm_campaigns" WHERE "companyId" = :company ORDER BY "createdAt", id OFFSET 2 LIMIT 1), (SELECT id FROM "hr_employees" WHERE "companyId" = :company AND "employeeCode" = 'EMP0004' LIMIT 1)::text, 'Vikram Singh', now()),
  ('db5f2907-a5be-4118-8732-dd2a0be8cddf', :company, 'OPP-DEMO-1004', 'Combi oven replacement', 'Three ovens with old unit buy-back', '70bafe26-c076-43f6-86d1-ab4a3eff0f6d', 'prospecting', 15, 1455000, CURRENT_DATE + 50 + TIME '10:00', 'trade_show', 'Demo booked', ARRAY['oven']::text[], (SELECT id FROM "crm_customers" WHERE "companyId" = :company AND "customerName" = 'Harbour Grill Restaurants' LIMIT 1)::text, 'Harbour Grill Restaurants', 'INR', (SELECT id FROM "crm_campaigns" WHERE "companyId" = :company ORDER BY "createdAt", id OFFSET 3 LIMIT 1), (SELECT id FROM "hr_employees" WHERE "companyId" = :company AND "employeeCode" = 'EMP0005' LIMIT 1)::text, 'Suresh Patel', now()),
  ('7bcf87db-d923-4824-89b8-00176bf88bee', :company, 'OPP-DEMO-1005', 'Beach restaurant kitchen', 'SS 316 worktops and chillers', 'aebcbeb0-3958-4656-8ee6-6cec9e48394f', 'closed_won', 100, 5350000, CURRENT_DATE - 8 + TIME '10:00', 'referral', 'Order signed', ARRAY['resort']::text[], (SELECT id FROM "crm_customers" WHERE "companyId" = :company AND "customerName" = 'Lakeside Resort & Spa' LIMIT 1)::text, 'Lakeside Resort & Spa', 'INR', (SELECT id FROM "crm_campaigns" WHERE "companyId" = :company ORDER BY "createdAt", id OFFSET 0 LIMIT 1), (SELECT id FROM "hr_employees" WHERE "companyId" = :company AND "employeeCode" = 'EMP0006' LIMIT 1)::text, 'Meera Nair', now())
ON CONFLICT DO NOTHING;

INSERT INTO "crm_contracts"
  ("id", "companyId", "contractNumber", "title", "description", "type", "status", "contactName", "contactEmail", "opportunityId", "startDate", "endDate", "signedDate", "contractValue", "billingCycle", "renewalNoticeDays", "terms", "customerId", "customerName", "quoteId", "currency", "ownerId", "ownerName", "updatedAt")
VALUES
  ('ab6d3736-ae9d-44e3-8435-de77a78b85ee', :company, 'CTR-DEMO-1001', 'Annual maintenance, Blue Fig Hotels', 'Four preventive visits a year', 'maintenance', 'active', 'Amelia Torres', 'amelia@bluefighotels.com', 'e51a8671-9dac-4259-89d1-07006a68baeb', CURRENT_DATE - 90 + TIME '10:00', CURRENT_DATE + 275 + TIME '10:00', CURRENT_DATE - 94 + TIME '10:00', 1260000, 'quarterly', 60, 'Net 30 days', (SELECT id FROM "crm_customers" WHERE "companyId" = :company AND "customerName" = 'Blue Fig Hotels Group' LIMIT 1)::text, 'Blue Fig Hotels Group', (SELECT id FROM "crm_quotes" WHERE "companyId" = :company ORDER BY "createdAt", id OFFSET 0 LIMIT 1)::text, 'INR', (SELECT id FROM "hr_employees" WHERE "companyId" = :company AND "employeeCode" = 'EMP0002' LIMIT 1)::text, 'Priya Sharma', now()),
  ('69360ec5-fc7f-48a3-8533-98874bced5c1', :company, 'CTR-DEMO-1002', 'Campus supply agreement', 'Rate contract for replacement equipment', 'standard', 'active', 'Raj Patel', 'raj@campusdining.edu', '3b72b80e-ff48-413d-837d-aa46b9ef61f0', CURRENT_DATE - 200 + TIME '10:00', CURRENT_DATE + 165 + TIME '10:00', CURRENT_DATE - 205 + TIME '10:00', 2400000, 'monthly', 45, 'Net 45 days', (SELECT id FROM "crm_customers" WHERE "companyId" = :company AND "customerName" = 'Campus Dining Co-op' LIMIT 1)::text, 'Campus Dining Co-op', (SELECT id FROM "crm_quotes" WHERE "companyId" = :company ORDER BY "createdAt", id OFFSET 1 LIMIT 1)::text, 'INR', (SELECT id FROM "hr_employees" WHERE "companyId" = :company AND "employeeCode" = 'EMP0003' LIMIT 1)::text, 'Anita Desai', now()),
  ('28d65290-b717-4058-8199-1be725bbe681', :company, 'CTR-DEMO-1003', 'Franchise kitchen rate contract', 'Fixed prices for 12 outlets', 'standard', 'draft', 'Priya Shah', 'priya@goldenspoon.com', '03e3b079-bbc0-47e7-8452-c9f20dce5eec', CURRENT_DATE + 15 + TIME '10:00', CURRENT_DATE + 380 + TIME '10:00', DEFAULT, 21600000, 'milestone', 90, '40 percent advance', (SELECT id FROM "crm_customers" WHERE "companyId" = :company AND "customerName" = 'Golden Spoon Franchises' LIMIT 1)::text, 'Golden Spoon Franchises', (SELECT id FROM "crm_quotes" WHERE "companyId" = :company ORDER BY "createdAt", id OFFSET 2 LIMIT 1)::text, 'INR', (SELECT id FROM "hr_employees" WHERE "companyId" = :company AND "employeeCode" = 'EMP0004' LIMIT 1)::text, 'Vikram Singh', now())
ON CONFLICT DO NOTHING;

INSERT INTO "crm_slas"
  ("id", "companyId", "slaCode", "name", "description", "responseTimeHours", "resolutionTimeHours", "businessHoursStart", "businessHoursEnd", "isDefault", "updatedAt")
VALUES
  ('e0fd7ea2-f80b-474a-8f74-39a7fa6774f6', :company, 'SLA-DEMO-GOLD', 'Gold response', 'Hotels and hospitals with a contract', 2, 12, '00:00', '23:59', false, now()),
  ('989d4d63-05b6-4753-8ca5-16a17371182c', :company, 'SLA-DEMO-STD', 'Standard response', 'All customers in warranty', 8, 48, '09:00', '18:00', true, now()),
  ('24d85297-1763-4785-859d-333ec917a7f0', :company, 'SLA-DEMO-BASIC', 'Basic response', 'Paid calls outside warranty', 24, 120, '09:00', '18:00', false, now())
ON CONFLICT DO NOTHING;

INSERT INTO "crm_support_tickets"
  ("id", "companyId", "ticketNumber", "subject", "description", "status", "priority", "contactName", "contactEmail", "contactPhone", "category", "assignedToName", "slaId", "source", "customerId", "customerName", "updatedAt")
VALUES
  ('19667ba0-f816-4596-8d88-2e3c892f247e', :company, 'CST-DEMO-1001', 'Combi oven shows E12', 'Steam generator error after descaling', 'open', 'high', 'Amelia Torres', 'amelia@bluefighotels.com', '+1-212-555-0132', 'Combi Ovens', 'Vikram Singh', 'e0fd7ea2-f80b-474a-8f74-39a7fa6774f6', 'phone', (SELECT id FROM "crm_customers" WHERE "companyId" = :company AND "customerName" = 'Blue Fig Hotels Group' LIMIT 1)::text, 'Blue Fig Hotels Group', now()),
  ('a3b4a94e-0a07-4e90-882c-567f35ec6319', :company, 'CST-DEMO-1002', 'Need spare door gasket', 'Chiller door gasket torn', 'in_progress', 'medium', 'Raj Patel', 'raj@campusdining.edu', '+1-617-555-0155', 'Spare Parts', 'Meera Nair', '989d4d63-05b6-4753-8ca5-16a17371182c', 'email', (SELECT id FROM "crm_customers" WHERE "companyId" = :company AND "customerName" = 'Campus Dining Co-op' LIMIT 1)::text, 'Campus Dining Co-op', now()),
  ('a57573a5-da62-4168-8eeb-f3afe9534a62', :company, 'CST-DEMO-1003', 'Invoice copy request', 'Copy of invoice for the audit', 'resolved', 'low', 'Priya Shah', 'priya@goldenspoon.com', '+1-480-555-0214', 'Billing', 'Anita Desai', '24d85297-1763-4785-859d-333ec917a7f0', 'web', (SELECT id FROM "crm_customers" WHERE "companyId" = :company AND "customerName" = 'Golden Spoon Franchises' LIMIT 1)::text, 'Golden Spoon Franchises', now())
ON CONFLICT DO NOTHING;

INSERT INTO "crm_pipeline_stages"
  ("id", "companyId", "code", "name", "description", "stageType", "probability", "sortOrder", "isWonStage", "isLostStage", "color", "updatedAt")
VALUES
  ('39787e10-bdb1-441c-87f8-65327563a335', :company, 'PROSPECT', 'Prospecting', 'First contact made', 'opportunity', 10, 1, false, false, '#94A3B8', now()),
  ('d0c3d2fc-442f-4fba-89e8-476e65230663', :company, 'QUALIFY', 'Qualification', 'Need, budget and date confirmed', 'opportunity', 30, 2, false, false, '#3B82F6', now()),
  ('ae610068-ee32-4936-8b9a-f8a24153581c', :company, 'PROPOSAL', 'Proposal', 'Quote and layout shared', 'opportunity', 60, 3, false, false, '#6366F1', now()),
  ('1da5ad8e-1b46-4853-8dc3-6f90b8ff941c', :company, 'NEGOTIATE', 'Negotiation', 'Price and terms under discussion', 'opportunity', 75, 4, false, false, '#F59E0B', now()),
  ('a9d54bcb-1fe3-40f9-8abc-087924010a31', :company, 'WON', 'Closed Won', 'Order received', 'opportunity', 100, 5, true, false, '#10B981', now()),
  ('e7e9c0bc-0c77-4ffd-805f-79eb5992a087', :company, 'LOST', 'Closed Lost', 'Lost or dropped', 'opportunity', 0, 6, false, true, '#EF4444', now())
ON CONFLICT DO NOTHING;

INSERT INTO "crm_interactions"
  ("id", "companyId", "type", "subject", "description", "contactId", "contactPerson", "dateTime", "duration", "outcome", "performedByName", "location", "customerId", "updatedAt")
VALUES
  ('81a25242-b1f1-4376-8553-db2669103c48', :company, 'call', 'Site readiness call', 'Checked drain and power points for the Chelsea kitchen', 'a13b433c-2588-4c27-8c00-f8bafeee02c9', 'Amelia Torres', CURRENT_DATE - 5 + TIME '11:00', 25, 'Positive, visit fixed', 'Vikram Singh', 'Phone', (SELECT id FROM "crm_customers" WHERE "companyId" = :company AND "customerName" = 'Blue Fig Hotels Group' LIMIT 1)::text, now()),
  ('613cf186-7413-4591-8d1f-f9e9ac0abb42', :company, 'meeting', 'Layout review', 'Walked through the parallel line layout', '3018abb8-ec24-45bc-853f-9cfed4b4380c', 'Priya Shah', CURRENT_DATE - 3 + TIME '15:00', 60, 'Two changes requested', 'Priya Sharma', 'Phoenix office', (SELECT id FROM "crm_customers" WHERE "companyId" = :company AND "customerName" = 'Campus Dining Co-op' LIMIT 1)::text, now()),
  ('3d7723c4-ccfa-4908-8f78-db7e082f46fa', :company, 'email', 'Quote follow-up', 'Sent the revised quote with net 45 option', 'f1e47001-26d1-417d-8e29-ef289d4fbb28', 'Raj Patel', CURRENT_DATE - 12 + TIME '10:00', 5, 'Awaiting reply', 'Vikram Singh', 'Email', (SELECT id FROM "crm_customers" WHERE "companyId" = :company AND "customerName" = 'Golden Spoon Franchises' LIMIT 1)::text, now()),
  ('7a508cdb-1169-486f-81d6-28f821262363', :company, 'demo', 'Combi oven demonstration', 'Cooked three menu items in the demo kitchen', '70bafe26-c076-43f6-86d1-ab4a3eff0f6d', 'Marcus Lee', CURRENT_DATE - 20 + TIME '14:00', 90, 'Very interested', 'Meera Nair', 'Demo kitchen', (SELECT id FROM "crm_customers" WHERE "companyId" = :company AND "customerName" = 'Harbour Grill Restaurants' LIMIT 1)::text, now())
ON CONFLICT DO NOTHING;

INSERT INTO "crm_knowledge_articles"
  ("id", "companyId", "articleNumber", "title", "content", "summary", "category", "status", "publishedDate", "isPublic", "authorName", "viewCount", "helpfulCount", "notHelpfulCount", "tags", "updatedAt")
VALUES
  ('ea1b8e6b-48db-41de-8ba6-991e3f8c3684', :company, 'KB-DEMO-1001', 'How to descale a combi oven', '1. Cool the cavity below 60 degrees. 2. Select Descale in the service menu. 3. Add the descaling powder and close the door. 4. Rinse twice before cooking.', 'Monthly descaling steps', 'Maintenance', 'published', CURRENT_DATE - 60 + TIME '10:00', true, 'Suresh Patel', 214, 61, 4, ARRAY['oven', 'descale']::text[], now()),
  ('30afd891-f5cf-4ae0-8ff9-6237e57c2139', :company, 'KB-DEMO-1002', 'Setting the chiller temperature', 'Hold Set for three seconds, choose the value with the arrows and press Set again. Keep fresh food between 1 and 4 degrees.', 'Changing the set point', 'How-to', 'published', CURRENT_DATE - 45 + TIME '10:00', true, 'Meera Nair', 156, 48, 2, ARRAY['chiller']::text[], now()),
  ('3cc2e0c7-4f96-4e58-8e49-ca6a62d5c36e', :company, 'KB-DEMO-1003', 'Burner flame is yellow', 'Clean the burner ports with a brass brush and check the air shutter opening. Call service if the flame stays yellow.', 'Cleaning and air adjustment', 'Troubleshooting', 'published', CURRENT_DATE - 22 + TIME '10:00', true, 'Vikram Singh', 98, 33, 5, ARRAY['range', 'gas']::text[], now())
ON CONFLICT DO NOTHING;

INSERT INTO "crm_information_requests"
  ("id", "companyId", "requestNumber", "subject", "description", "requestType", "channel", "priority", "status", "contactName", "contactEmail", "assignedTo", "dueDate", "history", "customerId", "customerName", "contactPhone")
VALUES
  ('793e8eec-2d16-459a-80ea-cd717059b417', :company, 'IR-DEMO-1001', 'Energy use of the 10 tray oven', 'Needs kWh a day for the load sheet', 'product_info', 'email', 'medium', 'new', 'Amelia Torres', 'amelia@bluefighotels.com', 'Vikram Singh', CURRENT_DATE + 3, '[]', (SELECT id FROM "crm_customers" WHERE "companyId" = :company AND "customerName" = 'Blue Fig Hotels Group' LIMIT 1)::text, 'Blue Fig Hotels Group', '+1-212-555-0132'),
  ('043b71a1-e033-4f7c-82e2-838af92870d1', :company, 'IR-DEMO-1002', 'Drawings for the hood type dishwasher', 'Needs DWG files for the architect', 'technical', 'phone', 'high', 'in_progress', 'Raj Patel', 'raj@campusdining.edu', 'Priya Sharma', CURRENT_DATE + 1, '[]', (SELECT id FROM "crm_customers" WHERE "companyId" = :company AND "customerName" = 'Campus Dining Co-op' LIMIT 1)::text, 'Campus Dining Co-op', '+1-617-555-0155'),
  ('072b59cf-bc84-40ad-880e-ea6bdcefb24e', :company, 'IR-DEMO-1003', 'Warranty terms for resorts', 'Coastal use of SS 304 against 316', 'product_info', 'email', 'low', 'new', 'Henrik Olsen', 'henrik@lakesideresort.com', 'Meera Nair', CURRENT_DATE + 6, '[]', (SELECT id FROM "crm_customers" WHERE "companyId" = :company AND "customerName" = 'Golden Spoon Franchises' LIMIT 1)::text, 'Golden Spoon Franchises', '+1-480-555-0214')
ON CONFLICT DO NOTHING;

INSERT INTO "crm_sales_team_members"
  ("id", "companyId", "name", "email", "phone", "role", "location", "hireDate", "quota", "manager", "specializations", "certifications")
VALUES
  ('3849cfa7-7d34-46b9-8646-c52bcdd31ad6', :company, 'Vikram Singh', 'vikram.singh@manufacturingos.com', '+91-98450-31001', 'sales_manager', 'Bengaluru', CURRENT_DATE - 1400, 60000000, 'Rajesh Kumar', '["Hotels","Hospitals"]', '["Kitchen planning"]'),
  ('b403a119-7ff5-4fa6-819c-948510196ffe', :company, 'Nandini Kulkarni', 'nandini.k@example.com', '+91-98450-31002', 'sales_rep', 'Pune', CURRENT_DATE - 760, 32000000, 'Vikram Singh', '["Quick service"]', '[]'),
  ('73c7a6be-bfb4-4953-8911-9fd67e8a28d6', :company, 'Farhan Ali', 'farhan.ali@example.com', '+91-98450-31003', 'sales_rep', 'Chennai', CURRENT_DATE - 420, 28000000, 'Vikram Singh', '["Institutions"]', '["Gas safety"]'),
  ('a5814255-d4fc-4fc4-8aca-b2d99543b349', :company, 'Teresa Paul', 'teresa.p@example.com', '+91-98450-31004', 'sales_rep', 'Kochi', CURRENT_DATE - 210, 24000000, 'Vikram Singh', '["Resorts"]', '[]')
ON CONFLICT DO NOTHING;

INSERT INTO "crm_contact_list_members"
  ("id", "companyId", "contactId", "contactListId")
VALUES
  ('51a245f1-67b9-43b8-84b7-ea393e934fef', :company, 'a13b433c-2588-4c27-8c00-f8bafeee02c9', (SELECT id FROM "crm_contact_lists" WHERE "companyId" = :company AND "name" = 'Hospitality Decision Makers' LIMIT 1)),
  ('e17ebc4f-c25e-44b7-8a75-cc661f9e9838', :company, 'f1e47001-26d1-417d-8e29-ef289d4fbb28', (SELECT id FROM "crm_contact_lists" WHERE "companyId" = :company AND "name" = 'Hospitality Decision Makers' LIMIT 1)),
  ('29506eae-bbc1-4fd0-85b6-e40b9220b727', :company, '3018abb8-ec24-45bc-853f-9cfed4b4380c', (SELECT id FROM "crm_contact_lists" WHERE "companyId" = :company AND "name" = 'Hospitality Decision Makers' LIMIT 1)),
  ('ba18945e-90e2-446f-8810-a0d4cca9d9ac', :company, '70bafe26-c076-43f6-86d1-ab4a3eff0f6d', (SELECT id FROM "crm_contact_lists" WHERE "companyId" = :company AND "name" = 'Hospitality Decision Makers' LIMIT 1))
ON CONFLICT DO NOTHING;

-- ============================================================================
-- HR: RECRUITMENT AND ONBOARDING
-- ============================================================================

INSERT INTO "hr_job_requisitions"
  ("id", "companyId", "requisitionNumber", "title", "departmentName", "designationName", "employmentType", "location", "openings", "filled", "minSalary", "maxSalary", "minExperienceYears", "description", "requirements", "priority", "targetDate", "hiringManager", "status", "requestedBy", "departmentId")
VALUES
  ('59edbc75-bf92-4f24-8a27-6c4da4e83530', :company, 'JR-DEMO-1001', 'TIG Welder', 'Production', 'Welder', 'Full Time', 'Coimbatore', 4, 1, 264000, 360000, 3, 'Food grade welding of oven bodies and worktops', 'ITI welding, stainless experience', 'High', CURRENT_DATE + 25, 'Suresh Patel', 'Approved', 'Suresh Patel', (SELECT id FROM "hr_departments" WHERE "companyId" = :company AND "name" = 'Management' LIMIT 1)::text),
  ('0c84d9f3-009f-447e-8117-7f337b6b6dc6', :company, 'JR-DEMO-1002', 'Refrigeration Technician', 'Production', 'Technician', 'Full Time', 'Pune', 2, 0, 300000, 420000, 4, 'Charging and testing of chillers', 'Diploma, R290 handling', 'Medium', CURRENT_DATE + 40, 'Meera Nair', 'Approved', 'Meera Nair', (SELECT id FROM "hr_departments" WHERE "companyId" = :company AND "name" = 'Finance & Accounts' LIMIT 1)::text),
  ('57b7d0cd-7803-43b2-8cc3-7ed2136f1992', :company, 'JR-DEMO-1003', 'Kitchen Designer', 'Sales & Marketing', 'Designer', 'Full Time', 'Bengaluru', 1, 0, 480000, 720000, 3, 'Commercial kitchen layouts and bills of quantities', 'AutoCAD, kitchen planning', 'Medium', CURRENT_DATE + 55, 'Vikram Singh', 'Draft', 'Vikram Singh', (SELECT id FROM "hr_departments" WHERE "companyId" = :company AND "name" = 'Finance & Accounts' LIMIT 1)::text)
ON CONFLICT DO NOTHING;

INSERT INTO "hr_job_candidates"
  ("id", "companyId", "candidateNumber", "requisitionId", "firstName", "lastName", "email", "phone", "source", "currentCompany", "currentDesignation", "experienceYears", "currentSalary", "expectedSalary", "noticePeriodDays", "location", "skills", "stage", "rating", "notes", "employeeId", "employeeCode")
VALUES
  ('9024e3de-fdc1-4cd4-83b2-da877a1bb421', :company, 'CAN-DEMO-1001', '59edbc75-bf92-4f24-8a27-6c4da4e83530', 'Selvakumar', 'Raman', 'selva.r@example.com', '+91-98940-41001', 'Referral', 'Southern Fabricators', 'Welder', 5, 290000, 340000, 30, 'Coimbatore', 'TIG, stainless, drawing reading', 'Interview', 4, 'Good trade test', (SELECT id FROM "hr_employees" WHERE "companyId" = :company AND "employeeCode" = 'EMP0002' LIMIT 1)::text, 'EMP0002'),
  ('f4ef2522-609d-4d1a-8b78-5385aaee564f', :company, 'CAN-DEMO-1002', '59edbc75-bf92-4f24-8a27-6c4da4e83530', 'Jinesh', 'Kurian', 'jinesh.k@example.com', '+91-98940-41002', 'Job Portal', 'Metro Tanks', 'Welder', 3, 250000, 310000, 15, 'Kochi', 'TIG, MIG', 'Screening', 3, 'Trade test next week', (SELECT id FROM "hr_employees" WHERE "companyId" = :company AND "employeeCode" = 'EMP0003' LIMIT 1)::text, 'EMP0003'),
  ('9fbf645a-be65-4748-8177-15073271e265', :company, 'CAN-DEMO-1003', '0c84d9f3-009f-447e-8117-7f337b6b6dc6', 'Snehal', 'Jadhav', 'snehal.j@example.com', '+91-98940-41003', 'Direct', 'Polar Cold Rooms', 'Service Technician', 6, 360000, 410000, 60, 'Pune', 'Brazing, R290, vacuum', 'Offer', 5, 'Best of the round', (SELECT id FROM "hr_employees" WHERE "companyId" = :company AND "employeeCode" = 'EMP0004' LIMIT 1)::text, 'EMP0004'),
  ('226feece-a21d-49fd-84ee-828c399fb8ca', :company, 'CAN-DEMO-1004', '57b7d0cd-7803-43b2-8cc3-7ed2136f1992', 'Aditi', 'Bhat', 'aditi.b@example.com', '+91-98940-41004', 'Job Portal', 'Studio Culina', 'Junior Designer', 3, 420000, 560000, 30, 'Bengaluru', 'AutoCAD, SketchUp', 'Applied', 3, 'Portfolio received', (SELECT id FROM "hr_employees" WHERE "companyId" = :company AND "employeeCode" = 'EMP0005' LIMIT 1)::text, 'EMP0005')
ON CONFLICT DO NOTHING;

INSERT INTO "hr_candidate_interviews"
  ("id", "companyId", "candidateId", "requisitionId", "round", "interviewType", "scheduledAt", "durationMinutes", "mode", "location", "interviewer", "status", "rating", "recommendation", "feedback", "completedAt")
VALUES
  ('193a2500-4d18-4706-8275-12667a5edc27', :company, '9024e3de-fdc1-4cd4-83b2-da877a1bb421', '59edbc75-bf92-4f24-8a27-6c4da4e83530', 1, 'Technical', CURRENT_DATE - 4 + TIME '10:00', 60, 'In Person', 'Coimbatore works', 'Suresh Patel', 'Completed', 4, 'Proceed', 'Clean root passes, reads drawings well', CURRENT_DATE - 4 + TIME '11:00'),
  ('194ad524-f9fb-490e-80f3-600d91dde6d7', :company, '9fbf645a-be65-4748-8177-15073271e265', '0c84d9f3-009f-447e-8117-7f337b6b6dc6', 2, 'HR', CURRENT_DATE - 7 + TIME '15:00', 45, 'Video', 'Online', 'Meera Nair', 'Completed', 5, 'Hire', 'Clear on safety rules, ready to relocate', CURRENT_DATE - 7 + TIME '16:00'),
  ('382933a3-d142-480d-8e58-539c6c484056', :company, 'f4ef2522-609d-4d1a-8b78-5385aaee564f', '59edbc75-bf92-4f24-8a27-6c4da4e83530', 1, 'Technical', CURRENT_DATE + 5 + TIME '11:00', 60, 'In Person', 'Coimbatore works', 'Suresh Patel', 'Scheduled', DEFAULT, DEFAULT, DEFAULT, DEFAULT)
ON CONFLICT DO NOTHING;

INSERT INTO "hr_job_offers"
  ("id", "companyId", "offerNumber", "candidateId", "requisitionId", "positionTitle", "employmentType", "annualCtc", "joiningBonus", "joiningDate", "expiryDate", "probationMonths", "workLocation", "terms", "status", "sentAt", "departmentId")
VALUES
  ('11980e6b-8f3c-424a-8fe5-8cfd6c0454af', :company, 'OFR-DEMO-1001', '9fbf645a-be65-4748-8177-15073271e265', '0c84d9f3-009f-447e-8117-7f337b6b6dc6', 'Refrigeration Technician', 'Full Time', 400000, 15000, CURRENT_DATE + 45, CURRENT_DATE + 10, 6, 'Pune', 'Standard terms, 60 days notice', 'Sent', CURRENT_DATE - 2 + TIME '10:00', (SELECT id FROM "hr_departments" WHERE "companyId" = :company AND "name" = 'Management' LIMIT 1)::text),
  ('d1b5bbb1-6651-4187-8156-8682be57f507', :company, 'OFR-DEMO-1002', '9024e3de-fdc1-4cd4-83b2-da877a1bb421', '59edbc75-bf92-4f24-8a27-6c4da4e83530', 'TIG Welder', 'Full Time', 336000, 0, CURRENT_DATE + 30, CURRENT_DATE + 14, 6, 'Coimbatore', 'Standard terms, 30 days notice', 'Draft', DEFAULT, (SELECT id FROM "hr_departments" WHERE "companyId" = :company AND "name" = 'Finance & Accounts' LIMIT 1)::text)
ON CONFLICT DO NOTHING;

INSERT INTO "hr_onboarding_processes"
  ("id", "companyId", "onboardingNumber", "candidateName", "candidateEmail", "candidatePhone", "expectedJoiningDate", "actualJoiningDate", "status", "currentStage", "offerAccepted", "documentsCollected", "bgvCompleted", "firstDayCompleted", "completionPercentage", "notes", "employeeId", "departmentId", "reportingManagerId", "updatedAt")
VALUES
  ('fa2e6944-9a1f-46ef-879e-af1aaa5e7f85', :company, 'ONB-DEMO-1001', 'Rajan Pillai', 'rajan.p@example.com', '+91-98940-42001', CURRENT_DATE - 10 + TIME '10:00', CURRENT_DATE - 10 + TIME '10:00', 'in_progress', 'first_day', true, true, true, true, 65, 'Safety shoes issued', (SELECT id FROM "hr_employees" WHERE "companyId" = :company AND "employeeCode" = 'EMP0002' LIMIT 1)::text, (SELECT id FROM "hr_departments" WHERE "companyId" = :company AND "name" = 'Management' LIMIT 1)::text, (SELECT id FROM "hr_employees" WHERE "companyId" = :company AND "employeeCode" = 'EMP0004' LIMIT 1)::text, now()),
  ('4b299866-6e7f-4f1e-8c31-96ac123623cd', :company, 'ONB-DEMO-1002', 'Divya Suresh', 'divya.s@example.com', '+91-98940-42002', CURRENT_DATE + 12 + TIME '10:00', DEFAULT, 'in_progress', 'documentation', true, false, false, false, 25, 'Waiting for the relieving letter', (SELECT id FROM "hr_employees" WHERE "companyId" = :company AND "employeeCode" = 'EMP0003' LIMIT 1)::text, (SELECT id FROM "hr_departments" WHERE "companyId" = :company AND "name" = 'Finance & Accounts' LIMIT 1)::text, (SELECT id FROM "hr_employees" WHERE "companyId" = :company AND "employeeCode" = 'EMP0005' LIMIT 1)::text, now()),
  ('900f915e-06df-42e6-839b-3eeb1caf5a4c', :company, 'ONB-DEMO-1003', 'Harish Gowda', 'harish.g@example.com', '+91-98940-42003', CURRENT_DATE + 28 + TIME '10:00', DEFAULT, 'pending', 'pre_joining', true, false, false, false, 10, 'Offer accepted last week', (SELECT id FROM "hr_employees" WHERE "companyId" = :company AND "employeeCode" = 'EMP0004' LIMIT 1)::text, (SELECT id FROM "hr_departments" WHERE "companyId" = :company AND "name" = 'Finance & Accounts' LIMIT 1)::text, (SELECT id FROM "hr_employees" WHERE "companyId" = :company AND "employeeCode" = 'EMP0006' LIMIT 1)::text, now())
ON CONFLICT DO NOTHING;

INSERT INTO "hr_document_collection"
  ("id", "companyId", "onboardingId", "documentType", "documentName", "description", "isMandatory", "status", "submittedAt", "updatedAt")
VALUES
  ('baf4e5a5-2d06-4cd0-8d82-3e6a97f4831f', :company, 'fa2e6944-9a1f-46ef-879e-af1aaa5e7f85', 'identity', 'Aadhaar Card', 'Identity and address proof', true, 'verified', CURRENT_DATE - 12 + TIME '10:00', now()),
  ('412b577a-9426-4044-8afc-91dc67935a19', :company, 'fa2e6944-9a1f-46ef-879e-af1aaa5e7f85', 'education', 'ITI Certificate', 'Trade certificate', true, 'verified', CURRENT_DATE - 12 + TIME '10:00', now()),
  ('d1739389-bb24-437f-8596-2828c34d86b7', :company, '4b299866-6e7f-4f1e-8c31-96ac123623cd', 'identity', 'PAN Card', 'Needed for payroll', true, 'submitted', CURRENT_DATE - 2 + TIME '10:00', now()),
  ('40951d80-a8aa-4b0b-8da5-c7b3b79cc04c', :company, '4b299866-6e7f-4f1e-8c31-96ac123623cd', 'employment', 'Relieving Letter', 'From the last employer', true, 'pending', DEFAULT, now()),
  ('db3b442a-aca9-4f52-88c7-c8fcd08860e5', :company, '900f915e-06df-42e6-839b-3eeb1caf5a4c', 'identity', 'Aadhaar Card', 'Identity and address proof', true, 'pending', DEFAULT, now())
ON CONFLICT DO NOTHING;

INSERT INTO "hr_onboarding_checklist_items"
  ("id", "companyId", "onboardingId", "category", "itemName", "description", "assignedToName", "dueDate", "status", "completedAt", "sortOrder", "updatedAt")
VALUES
  ('41d83163-f4d9-4d9e-86f0-21bb835df1cf', :company, 'fa2e6944-9a1f-46ef-879e-af1aaa5e7f85', 'IT', 'Create email account', 'Mailbox and ERP login', 'Kiran Reddy', CURRENT_DATE - 10 + TIME '10:00', 'completed', CURRENT_DATE - 10 + TIME '10:00', 1, now()),
  ('9b7bdde0-5368-4dbf-8037-6870c8a28942', :company, 'fa2e6944-9a1f-46ef-879e-af1aaa5e7f85', 'Safety', 'Issue safety kit', 'Shoes, gloves, goggles', 'Suresh Patel', CURRENT_DATE - 9 + TIME '10:00', 'completed', CURRENT_DATE - 9 + TIME '10:00', 2, now()),
  ('3fda1925-f6fe-43d0-80e8-16b2dcc3a6a9', :company, 'fa2e6944-9a1f-46ef-879e-af1aaa5e7f85', 'HR', 'Policy briefing', 'Leave, conduct and POSH', 'Meera Nair', CURRENT_DATE + 3 + TIME '10:00', 'pending', DEFAULT, 3, now()),
  ('22cb00ec-ecce-4f1c-88b0-5c04319c8ea2', :company, '4b299866-6e7f-4f1e-8c31-96ac123623cd', 'HR', 'Collect documents', 'Identity, education, relieving letter', 'Meera Nair', CURRENT_DATE + 8 + TIME '10:00', 'pending', DEFAULT, 1, now()),
  ('f0151e89-5cc8-4ef9-8b72-09db74135aad', :company, '900f915e-06df-42e6-839b-3eeb1caf5a4c', 'Admin', 'Prepare ID card', 'Photo and access card', 'Anita Desai', CURRENT_DATE + 26 + TIME '10:00', 'pending', DEFAULT, 1, now())
ON CONFLICT DO NOTHING;

INSERT INTO "hr_probation_periods"
  ("id", "companyId", "probationNumber", "joiningDate", "probationStartDate", "probationEndDate", "duration", "status", "performanceRating", "attendanceRating", "overallRating", "recommendation", "employeeId", "employeeName", "employeeCode", "departmentId", "reportingManagerId", "updatedAt")
VALUES
  ('013f7ab8-a469-40fa-88f8-19bd18194362', :company, 'PRB-DEMO-1001', CURRENT_DATE - 150 + TIME '10:00', CURRENT_DATE - 150 + TIME '10:00', CURRENT_DATE + 30 + TIME '10:00', 6, 'active', 4, 5, 4.5, 'Confirm on time', (SELECT id FROM "hr_employees" WHERE "companyId" = :company AND "employeeCode" = 'EMP0002' LIMIT 1)::text, 'Priya Sharma', 'EMP0002', (SELECT id FROM "hr_departments" WHERE "companyId" = :company AND "name" = 'Management' LIMIT 1)::text, (SELECT id FROM "hr_employees" WHERE "companyId" = :company AND "employeeCode" = 'EMP0004' LIMIT 1)::text, now()),
  ('53f00ccc-9d3f-4464-8260-55f6e69b5706', :company, 'PRB-DEMO-1002', CURRENT_DATE - 175 + TIME '10:00', CURRENT_DATE - 175 + TIME '10:00', CURRENT_DATE + 5 + TIME '10:00', 6, 'active', 3, 4, 3.5, 'Review with the manager', (SELECT id FROM "hr_employees" WHERE "companyId" = :company AND "employeeCode" = 'EMP0003' LIMIT 1)::text, 'Anita Desai', 'EMP0003', (SELECT id FROM "hr_departments" WHERE "companyId" = :company AND "name" = 'Finance & Accounts' LIMIT 1)::text, (SELECT id FROM "hr_employees" WHERE "companyId" = :company AND "employeeCode" = 'EMP0005' LIMIT 1)::text, now()),
  ('980f4818-fdfc-469f-8730-5335f865a168', :company, 'PRB-DEMO-1003', CURRENT_DATE - 60 + TIME '10:00', CURRENT_DATE - 60 + TIME '10:00', CURRENT_DATE + 120 + TIME '10:00', 6, 'active', DEFAULT, DEFAULT, DEFAULT, DEFAULT, (SELECT id FROM "hr_employees" WHERE "companyId" = :company AND "employeeCode" = 'EMP0004' LIMIT 1)::text, 'Vikram Singh', 'EMP0004', (SELECT id FROM "hr_departments" WHERE "companyId" = :company AND "name" = 'Finance & Accounts' LIMIT 1)::text, (SELECT id FROM "hr_employees" WHERE "companyId" = :company AND "employeeCode" = 'EMP0006' LIMIT 1)::text, now())
ON CONFLICT DO NOTHING;

INSERT INTO "hr_probation_feedbacks"
  ("id", "companyId", "probationId", "feedbackType", "feedbackFromName", "feedbackDate", "technicalSkills", "communication", "teamwork", "initiative", "punctuality", "qualityOfWork", "positives", "improvements", "overallComments", "overallRating", "updatedAt")
VALUES
  ('1d675d5a-d58b-4cac-8713-c64fd962a135', :company, '013f7ab8-a469-40fa-88f8-19bd18194362', 'mid_term', 'Vikram Singh', CURRENT_DATE - 60 + TIME '10:00', 4, 4, 5, 4, 5, 4, 'Learns fast and keeps the bay tidy', 'Should record scrap daily', 'On track for confirmation', 4.3, now()),
  ('fa720b41-32c3-4d68-8b2e-da600c3409d4', :company, '53f00ccc-9d3f-4464-8260-55f6e69b5706', 'mid_term', 'Suresh Patel', CURRENT_DATE - 80 + TIME '10:00', 3, 4, 4, 3, 4, 3, 'Good with the team', 'Needs practice on thin sheet welding', 'Extra training planned', 3.5, now())
ON CONFLICT DO NOTHING;

-- ============================================================================
-- HR: SEPARATION
-- ============================================================================

INSERT INTO "hr_resignation_requests"
  ("id", "companyId", "resignationNumber", "resignationDate", "requestedLastDay", "noticePeriodDays", "resignationReason", "reasonDetails", "status", "employeeId", "employeeName", "employeeCode", "departmentId", "reportingManagerId", "updatedAt", "approvedLastDay", "managerApprovalDate", "managerComments")
VALUES
  ('283fa94e-98d9-4c4f-827e-6fb65cb2a89a', :company, 'RES-DEMO-1001', CURRENT_DATE - 6 + TIME '10:00', CURRENT_DATE + 54 + TIME '10:00', 60, 'Higher studies', 'Joining a full time course', 'submitted', (SELECT id FROM "hr_employees" WHERE "companyId" = :company AND "employeeCode" = 'EMP0002' LIMIT 1)::text, 'Priya Sharma', 'EMP0002', (SELECT id FROM "hr_departments" WHERE "companyId" = :company AND "name" = 'Management' LIMIT 1)::text, (SELECT id FROM "hr_employees" WHERE "companyId" = :company AND "employeeCode" = 'EMP0004' LIMIT 1)::text, now(), DEFAULT, DEFAULT, DEFAULT),
  ('775433aa-78b7-4acf-808a-0e1ab2ffdfa9', :company, 'RES-DEMO-1002', CURRENT_DATE - 40 + TIME '10:00', CURRENT_DATE + 20 + TIME '10:00', 60, 'Relocation', 'Family is moving to Pune', 'approved', (SELECT id FROM "hr_employees" WHERE "companyId" = :company AND "employeeCode" = 'EMP0003' LIMIT 1)::text, 'Anita Desai', 'EMP0003', (SELECT id FROM "hr_departments" WHERE "companyId" = :company AND "name" = 'Finance & Accounts' LIMIT 1)::text, (SELECT id FROM "hr_employees" WHERE "companyId" = :company AND "employeeCode" = 'EMP0005' LIMIT 1)::text, now(), CURRENT_DATE + 20 + TIME '10:00', CURRENT_DATE - 37 + TIME '10:00', 'Handover planned with the team'),
  ('c5117ae8-190a-44b3-8bb1-3c6a903c3211', :company, 'RES-DEMO-1003', CURRENT_DATE - 70 + TIME '10:00', CURRENT_DATE - 10 + TIME '10:00', 60, 'Better opportunity', 'Accepted a role elsewhere', 'approved', (SELECT id FROM "hr_employees" WHERE "companyId" = :company AND "employeeCode" = 'EMP0004' LIMIT 1)::text, 'Vikram Singh', 'EMP0004', (SELECT id FROM "hr_departments" WHERE "companyId" = :company AND "name" = 'Finance & Accounts' LIMIT 1)::text, (SELECT id FROM "hr_employees" WHERE "companyId" = :company AND "employeeCode" = 'EMP0006' LIMIT 1)::text, now(), CURRENT_DATE - 10 + TIME '10:00', CURRENT_DATE - 68 + TIME '10:00', 'Exit formalities in progress')
ON CONFLICT DO NOTHING;

INSERT INTO "hr_exit_clearances"
  ("id", "companyId", "clearanceNumber", "resignationId", "lastWorkingDay", "status", "itClearance", "hrClearance", "financeClearance", "adminClearance", "managerClearance", "employeeId", "employeeName", "updatedAt")
VALUES
  ('d3ec6124-ade8-4338-891b-1e6fadef9e77', :company, 'CLR-DEMO-1001', '775433aa-78b7-4acf-808a-0e1ab2ffdfa9', CURRENT_DATE + 20 + TIME '10:00', 'pending', false, false, false, false, true, (SELECT id FROM "hr_employees" WHERE "companyId" = :company AND "employeeCode" = 'EMP0002' LIMIT 1)::text, 'Priya Sharma', now()),
  ('9e3bf17b-eeef-4b4d-85a6-c9bd493fd2eb', :company, 'CLR-DEMO-1002', 'c5117ae8-190a-44b3-8bb1-3c6a903c3211', CURRENT_DATE - 10 + TIME '10:00', 'in_progress', true, true, false, true, true, (SELECT id FROM "hr_employees" WHERE "companyId" = :company AND "employeeCode" = 'EMP0003' LIMIT 1)::text, 'Anita Desai', now())
ON CONFLICT DO NOTHING;

INSERT INTO "hr_clearance_items"
  ("id", "companyId", "clearanceId", "department", "itemName", "description", "status", "assignedToName", "sortOrder", "updatedAt", "completedAt")
VALUES
  ('7acf67f0-f4a1-4447-8c26-ad6ce55a63f4', :company, 'd3ec6124-ade8-4338-891b-1e6fadef9e77', 'IT', 'Return laptop', 'Laptop, charger and bag', 'pending', 'Kiran Reddy', 1, now(), DEFAULT),
  ('6c8f8766-0e6c-4565-8c34-f8e60708eb0b', :company, 'd3ec6124-ade8-4338-891b-1e6fadef9e77', 'Admin', 'Return ID and access card', 'Hand over at the gate office', 'pending', 'Anita Desai', 2, now(), DEFAULT),
  ('b3097959-ded9-44f8-8cec-ce30e50a72e4', :company, '9e3bf17b-eeef-4b4d-85a6-c9bd493fd2eb', 'IT', 'Close accounts', 'ERP, email and VPN', 'completed', 'Kiran Reddy', 1, now(), CURRENT_DATE - 10 + TIME '10:00'),
  ('9a3afd05-03f5-4cda-8707-4791235a8a1d', :company, '9e3bf17b-eeef-4b4d-85a6-c9bd493fd2eb', 'Finance', 'Settle advances', 'Travel advance of September', 'pending', 'Anita Desai', 2, now(), DEFAULT)
ON CONFLICT DO NOTHING;

INSERT INTO "hr_exit_interviews"
  ("id", "companyId", "interviewNumber", "resignationId", "scheduledDate", "interviewerName", "status", "reasonForLeaving", "employeeId", "employeeName", "updatedAt", "actualDate", "jobSatisfaction", "managementRating", "workEnvironment", "careerGrowth", "compensation", "workLifeBalance", "likedMost", "likedLeast", "suggestions", "wouldRecommend", "overallExperience")
VALUES
  ('cf81b6ab-5ac9-4a4c-8727-9a5a29865aec', :company, 'EXI-DEMO-1001', '775433aa-78b7-4acf-808a-0e1ab2ffdfa9', CURRENT_DATE + 15 + TIME '10:00', 'Meera Nair', 'scheduled', 'Relocation', (SELECT id FROM "hr_employees" WHERE "companyId" = :company AND "employeeCode" = 'EMP0002' LIMIT 1)::text, 'Priya Sharma', now(), DEFAULT, DEFAULT, DEFAULT, DEFAULT, DEFAULT, DEFAULT, DEFAULT, DEFAULT, DEFAULT, DEFAULT, DEFAULT, DEFAULT),
  ('0c5073fb-9cdf-48e0-8092-fa933f76ba3f', :company, 'EXI-DEMO-1002', 'c5117ae8-190a-44b3-8bb1-3c6a903c3211', CURRENT_DATE - 12 + TIME '10:00', 'Meera Nair', 'completed', 'Better opportunity', (SELECT id FROM "hr_employees" WHERE "companyId" = :company AND "employeeCode" = 'EMP0003' LIMIT 1)::text, 'Anita Desai', now(), CURRENT_DATE - 12 + TIME '10:00', 4, 4, 5, 3, 3, 4, 'Helpful team and clean shop floor', 'Few growth steps for technicians', 'Add a senior technician grade', true, 4)
ON CONFLICT DO NOTHING;

INSERT INTO "hr_full_final_settlements"
  ("id", "companyId", "settlementNumber", "resignationId", "lastWorkingDay", "status", "salaryDue", "leaveEncashment", "leaveBalance", "leaveEncashDays", "bonus", "gratuity", "gratuityYears", "totalEarnings", "taxDeduction", "advanceRecovery", "totalDeductions", "netPayable", "remarks", "employeeId", "employeeName", "employeeCode", "updatedAt")
VALUES
  ('228a5339-fe5d-4768-84bd-d753317ba345', :company, 'FNF-DEMO-1001', 'c5117ae8-190a-44b3-8bb1-3c6a903c3211', CURRENT_DATE - 10 + TIME '10:00', 'pending', 32000, 14000, 7, 7, 8000, 0, 2, 54000, 2700, 5000, 7700, 46300, 'Waiting for finance clearance', (SELECT id FROM "hr_employees" WHERE "companyId" = :company AND "employeeCode" = 'EMP0002' LIMIT 1)::text, 'Priya Sharma', 'EMP0002', now())
ON CONFLICT DO NOTHING;

INSERT INTO "hr_exit_documents"
  ("id", "companyId", "documentNumber", "resignationId", "documentType", "documentName", "status", "employeeId", "employeeName", "updatedAt", "generatedAt")
VALUES
  ('3fa230a1-ff98-4cd1-8ba5-5001024bfdac', :company, 'EXD-DEMO-1001', 'c5117ae8-190a-44b3-8bb1-3c6a903c3211', 'relieving_letter', 'Relieving Letter', 'pending', (SELECT id FROM "hr_employees" WHERE "companyId" = :company AND "employeeCode" = 'EMP0002' LIMIT 1)::text, 'Priya Sharma', now(), DEFAULT),
  ('887ff040-40e0-4297-8351-5f54633c1067', :company, 'EXD-DEMO-1002', 'c5117ae8-190a-44b3-8bb1-3c6a903c3211', 'experience_certificate', 'Experience Certificate', 'generated', (SELECT id FROM "hr_employees" WHERE "companyId" = :company AND "employeeCode" = 'EMP0003' LIMIT 1)::text, 'Anita Desai', now(), CURRENT_DATE - 8 + TIME '10:00')
ON CONFLICT DO NOTHING;

-- ============================================================================
-- HR: ASSETS
-- ============================================================================

INSERT INTO "hr_asset_categories"
  ("id", "companyId", "categoryCode", "categoryName", "categoryType", "description", "depreciationMethod", "depreciationRate", "usefulLifeYears", "parentCategoryId", "updatedAt")
VALUES
  ('ad0854e5-8360-4594-81f9-9705e5707087', :company, 'DM-AC-LAP', 'Laptops', 'it_asset', 'Laptops for office and design staff', 'straight_line', 33.33, 3, (SELECT id FROM "hr_asset_categories" WHERE "companyId" = :company ORDER BY "createdAt", id OFFSET 0 LIMIT 1)::text, now()),
  ('39a2638d-789d-4c8a-86e5-4b62667f7be0', :company, 'DM-AC-MOB', 'Mobile Phones', 'it_asset', 'Phones for service engineers', 'straight_line', 50, 2, (SELECT id FROM "hr_asset_categories" WHERE "companyId" = :company ORDER BY "createdAt", id OFFSET 1 LIMIT 1)::text, now()),
  ('b98affff-ecd1-4f2f-8b84-ab9ba733b3b1', :company, 'DM-AC-VEH', 'Company Vehicles', 'vehicle', 'Cars and vans for sales and service', 'written_down', 15, 8, (SELECT id FROM "hr_asset_categories" WHERE "companyId" = :company ORDER BY "createdAt", id OFFSET 2 LIMIT 1)::text, now()),
  ('72b420fc-fdb4-40dd-8eee-29c3cfe39185', :company, 'DM-AC-PPE', 'Safety Equipment', 'ppe', 'Welding helmets and harnesses', 'straight_line', 50, 2, (SELECT id FROM "hr_asset_categories" WHERE "companyId" = :company ORDER BY "createdAt", id OFFSET 3 LIMIT 1)::text, now())
ON CONFLICT DO NOTHING;

INSERT INTO "hr_assets"
  ("id", "companyId", "assetCode", "assetName", "assetTag", "serialNumber", "categoryId", "brand", "model", "description", "purchaseDate", "purchasePrice", "warrantyEndDate", "currentValue", "status", "condition", "location", "currentEmployeeName", "currentDepartment", "allocatedDate", "vendorId", "vendorName", "updatedAt")
VALUES
  ('a60a85c2-e2ac-424e-8cbf-4c383d544400', :company, 'DM-AST-01', 'Design Laptop 16 inch', 'TAG-2101', 'LP16-88213', 'ad0854e5-8360-4594-81f9-9705e5707087', 'TechNova', 'N16 Pro', 'For the kitchen design studio', CURRENT_DATE - 300 + TIME '10:00', 128000, CURRENT_DATE + 795 + TIME '10:00', 92600, 'allocated', 'good', 'Bengaluru', 'Priya Sharma', 'Management', CURRENT_DATE - 290 + TIME '10:00', (SELECT id FROM "vendors" WHERE "companyId" = :company AND "vendorCode" = 'VND-001' LIMIT 1)::text, 'Prime Steel Suppliers', now()),
  ('1ac09b93-75d4-4c75-8abc-5967278f1ece', :company, 'DM-AST-02', 'Service Phone', 'TAG-2102', 'PH-55210', '39a2638d-789d-4c8a-86e5-4b62667f7be0', 'Orbit', 'O7', 'Runs the field service app', CURRENT_DATE - 180 + TIME '10:00', 18500, CURRENT_DATE + 185 + TIME '10:00', 13900, 'allocated', 'good', 'Kochi', 'Meera Nair', 'Human Resources', CURRENT_DATE - 175 + TIME '10:00', (SELECT id FROM "vendors" WHERE "companyId" = :company AND "vendorCode" = 'VND-002' LIMIT 1)::text, 'Industrial Components Ltd.', now()),
  ('439deab6-368d-4a06-8a4a-108366c96a01', :company, 'DM-AST-03', 'Service Van', 'TAG-2103', 'VN-00891', 'b98affff-ecd1-4f2f-8b84-ab9ba733b3b1', 'Tata', 'Winger', 'Carries tools and spare parts', CURRENT_DATE - 700 + TIME '10:00', 1450000, CURRENT_DATE + 395 + TIME '10:00', 1040000, 'available', 'good', 'Coimbatore', DEFAULT, DEFAULT, DEFAULT, (SELECT id FROM "vendors" WHERE "companyId" = :company AND "vendorCode" = 'VND-003' LIMIT 1)::text, 'ElectroTech Supplies', now()),
  ('a0bb0af1-ca4f-490e-8916-2188bc1838b7', :company, 'DM-AST-04', 'Auto-darkening Helmet', 'TAG-2104', 'WH-7712', '72b420fc-fdb4-40dd-8eee-29c3cfe39185', 'ArcLine', 'AD-9', 'Welding bay 3', CURRENT_DATE - 90 + TIME '10:00', 6200, CURRENT_DATE + 275 + TIME '10:00', 4700, 'under_maintenance', 'fair', 'Coimbatore', DEFAULT, DEFAULT, DEFAULT, (SELECT id FROM "vendors" WHERE "companyId" = :company AND "vendorCode" = 'VND-005' LIMIT 1)::text, 'ProTool Equipment Inc.', now())
ON CONFLICT DO NOTHING;

INSERT INTO "hr_asset_stock"
  ("id", "companyId", "stockCode", "assetCategoryId", "assetType", "location", "totalQuantity", "allocatedQuantity", "availableQuantity", "damagedQuantity", "minStockLevel", "maxStockLevel", "reorderLevel", "reorderQuantity", "lastStockInDate", "updatedAt")
VALUES
  ('064289fd-bc44-4a09-8697-ba2a6610829b', :company, 'DM-STK-01', 'ad0854e5-8360-4594-81f9-9705e5707087', 'Laptop', 'Coimbatore', 24, 20, 3, 1, 2, 30, 4, 6, CURRENT_DATE - 35 + TIME '10:00', now()),
  ('8580deb2-079d-4a94-83ed-af7b505a2e33', :company, 'DM-STK-02', '39a2638d-789d-4c8a-86e5-4b62667f7be0', 'Phone', 'Kochi', 18, 15, 3, 0, 2, 25, 4, 5, CURRENT_DATE - 50 + TIME '10:00', now()),
  ('3b551637-5809-4c09-8bed-ed63b1f9c2a6', :company, 'DM-STK-03', '72b420fc-fdb4-40dd-8eee-29c3cfe39185', 'Welding Helmet', 'Coimbatore', 40, 32, 6, 2, 5, 50, 8, 10, CURRENT_DATE - 20 + TIME '10:00', now())
ON CONFLICT DO NOTHING;

INSERT INTO "hr_maintenance_requests"
  ("id", "companyId", "requestNumber", "assetId", "requestType", "priority", "issueDescription", "issueCategory", "reportedBy", "reportedByName", "reportedDate", "assignedToName", "status", "laborCost", "partsCost", "totalCost", "vendorId", "vendorName", "updatedAt")
VALUES
  ('29e7431b-afeb-4b88-8dda-149b5e91becc', :company, 'HMR-DEMO-01', 'a0bb0af1-ca4f-490e-8916-2188bc1838b7', 'repair', 'high', 'Lens stays dark after the arc stops', 'Electrical', 'EMP0004', 'Vikram Singh', CURRENT_DATE - 5 + TIME '10:00', 'Kiran Reddy', 'in_progress', 400, 900, 1300, (SELECT id FROM "vendors" WHERE "companyId" = :company AND "vendorCode" = 'VND-001' LIMIT 1)::text, 'Prime Steel Suppliers', now()),
  ('a5ed1eb3-8f72-47c3-8eef-83d78de3f893', :company, 'HMR-DEMO-02', 'a60a85c2-e2ac-424e-8cbf-4c383d544400', 'repair', 'normal', 'Fan is noisy under load', 'Hardware', 'EMP0002', 'Priya Sharma', CURRENT_DATE - 2 + TIME '10:00', DEFAULT, 'open', DEFAULT, DEFAULT, DEFAULT, (SELECT id FROM "vendors" WHERE "companyId" = :company AND "vendorCode" = 'VND-002' LIMIT 1)::text, 'Industrial Components Ltd.', now()),
  ('6e20b754-dc80-4bee-8bd6-e8794173c6d1', :company, 'HMR-DEMO-03', '439deab6-368d-4a06-8a4a-108366c96a01', 'preventive', 'normal', '30,000 km service due', 'Service', 'EMP0006', 'Meera Nair', CURRENT_DATE - 30 + TIME '10:00', 'MaintainPro Services', 'completed', 3500, 8200, 11700, (SELECT id FROM "vendors" WHERE "companyId" = :company AND "vendorCode" = 'VND-003' LIMIT 1)::text, 'ElectroTech Supplies', now())
ON CONFLICT DO NOTHING;

INSERT INTO "hr_asset_stock_movements"
  ("id", "companyId", "movementNumber", "stockId", "movementType", "movementDate", "quantity", "reason", "toLocation", "performedBy", "performedByName", "assetId", "updatedAt", "fromLocation")
VALUES
  ('33dca8d5-4952-42f0-8ea3-9e134e571e01', :company, 'HSM-DEMO-01', '064289fd-bc44-4a09-8697-ba2a6610829b', 'stock_in', CURRENT_DATE - 35 + TIME '10:00', 6, 'New purchase', 'Coimbatore', 'EMP0006', 'Meera Nair', 'a60a85c2-e2ac-424e-8cbf-4c383d544400', now(), DEFAULT),
  ('e4afcb63-59da-4b5e-8ea7-864814950923', :company, 'HSM-DEMO-02', '3b551637-5809-4c09-8bed-ed63b1f9c2a6', 'stock_out', CURRENT_DATE - 9 + TIME '10:00', 4, 'Issued to new welders', 'Bay 3', 'EMP0006', 'Meera Nair', '1ac09b93-75d4-4c75-8abc-5967278f1ece', now(), 'Coimbatore'),
  ('57e001d7-7685-4b10-8239-af0ab5e9f7f3', :company, 'HSM-DEMO-03', '8580deb2-079d-4a94-83ed-af7b505a2e33', 'transfer', CURRENT_DATE - 3 + TIME '10:00', 1, 'Moved with the engineer', 'Kochi', 'EMP0005', 'Suresh Patel', '1ac09b93-75d4-4c75-8abc-5967278f1ece', now(), 'Coimbatore')
ON CONFLICT DO NOTHING;

INSERT INTO "hr_stock_requests"
  ("id", "companyId", "requestNumber", "stockId", "requestedQuantity", "purpose", "requiredByDate", "status", "employeeId", "employeeName", "department", "updatedAt")
VALUES
  ('a8765512-fc5a-4623-8d9d-f381f464d448', :company, 'HSR-DEMO-01', '3b551637-5809-4c09-8bed-ed63b1f9c2a6', 4, 'New welding batch', CURRENT_DATE + 4 + TIME '10:00', 'pending', (SELECT id FROM "hr_employees" WHERE "companyId" = :company AND "employeeCode" = 'EMP0002' LIMIT 1)::text, 'Priya Sharma', 'Management', now()),
  ('db831eeb-750e-44ff-8641-db6cfef94966', :company, 'HSR-DEMO-02', '064289fd-bc44-4a09-8697-ba2a6610829b', 1, 'New kitchen designer', CURRENT_DATE + 10 + TIME '10:00', 'approved', (SELECT id FROM "hr_employees" WHERE "companyId" = :company AND "employeeCode" = 'EMP0003' LIMIT 1)::text, 'Anita Desai', 'Finance & Accounts', now()),
  ('2bb9e37d-c2ab-4d05-8b87-b955a10f051b', :company, 'HSR-DEMO-03', '8580deb2-079d-4a94-83ed-af7b505a2e33', 2, 'Two field engineers in Kochi', CURRENT_DATE + 2 + TIME '10:00', 'pending', (SELECT id FROM "hr_employees" WHERE "companyId" = :company AND "employeeCode" = 'EMP0004' LIMIT 1)::text, 'Vikram Singh', 'Finance & Accounts', now())
ON CONFLICT DO NOTHING;

INSERT INTO "hr_stock_audits"
  ("id", "companyId", "auditNumber", "auditName", "auditType", "auditDate", "startDate", "endDate", "locationsCovered", "status", "auditLeadName", "totalItems", "itemsAudited", "matchedItems", "discrepancies", "remarks", "updatedAt")
VALUES
  ('d57eb400-11f4-42e2-8820-467ee80952f5', :company, 'HSA-DEMO-01', 'Half-yearly asset count', 'full', CURRENT_DATE - 25 + TIME '10:00', CURRENT_DATE - 25 + TIME '10:00', CURRENT_DATE - 23 + TIME '10:00', ARRAY['Coimbatore', 'Pune']::text[], 'completed', 'Anita Desai', 82, 82, 79, 3, 'Three phones without tags', now()),
  ('f2c3c0a3-5909-43e3-8878-20ca7b850af2', :company, 'HSA-DEMO-02', 'Kochi spot check', 'partial', CURRENT_DATE + 14 + TIME '10:00', CURRENT_DATE + 14 + TIME '10:00', CURRENT_DATE + 14 + TIME '10:00', ARRAY['Kochi']::text[], 'planned', 'Meera Nair', 18, 0, 0, 0, DEFAULT, now())
ON CONFLICT DO NOTHING;

-- ============================================================================
-- HR: PERFORMANCE
-- ============================================================================

INSERT INTO "hr_goals"
  ("id", "companyId", "goalCode", "title", "description", "goalType", "category", "measurementType", "targetValue", "currentValue", "weightage", "startDate", "dueDate", "status", "progress", "priority", "ownerId", "ownerName", "ownerDepartment", "departmentId", "parentGoalId", "updatedAt")
VALUES
  ('e77f17f5-196b-472e-8192-9b923ddbf731', :company, 'GOL-DEMO-01', 'Raise on-time delivery to 95 percent', 'Ship every order by the promised date', 'organizational', 'Operations', 'percentage', 95, 89, 30, CURRENT_DATE - 80 + TIME '10:00', CURRENT_DATE + 100 + TIME '10:00', 'in_progress', 62, 'high', (SELECT id FROM "hr_employees" WHERE "companyId" = :company AND "employeeCode" = 'EMP0002' LIMIT 1)::text, 'Priya Sharma', 'Management', (SELECT id FROM "hr_departments" WHERE "companyId" = :company AND "name" = 'Management' LIMIT 1)::text, (SELECT id FROM "hr_goals" WHERE "companyId" = :company ORDER BY "createdAt", id OFFSET 0 LIMIT 1)::text, now()),
  ('75bdc7c9-743f-4715-820a-2b4fc44fbeaa', :company, 'GOL-DEMO-02', 'Cut weld rework to 2 percent', 'Weekly review of rework causes', 'departmental', 'Quality', 'percentage', 2, 3.4, 25, CURRENT_DATE - 80 + TIME '10:00', CURRENT_DATE + 100 + TIME '10:00', 'in_progress', 45, 'high', (SELECT id FROM "hr_employees" WHERE "companyId" = :company AND "employeeCode" = 'EMP0003' LIMIT 1)::text, 'Anita Desai', 'Finance & Accounts', (SELECT id FROM "hr_departments" WHERE "companyId" = :company AND "name" = 'Finance & Accounts' LIMIT 1)::text, (SELECT id FROM "hr_goals" WHERE "companyId" = :company ORDER BY "createdAt", id OFFSET 1 LIMIT 1)::text, now()),
  ('8268cd9f-6715-4135-8ee9-09e511f88e9d', :company, 'GOL-DEMO-03', 'Close books in 5 working days', 'Shorten the month end close', 'departmental', 'Finance', 'days', 5, 7, 20, CURRENT_DATE - 80 + TIME '10:00', CURRENT_DATE + 40 + TIME '10:00', 'in_progress', 55, 'medium', (SELECT id FROM "hr_employees" WHERE "companyId" = :company AND "employeeCode" = 'EMP0004' LIMIT 1)::text, 'Vikram Singh', 'Finance & Accounts', (SELECT id FROM "hr_departments" WHERE "companyId" = :company AND "name" = 'Finance & Accounts' LIMIT 1)::text, (SELECT id FROM "hr_goals" WHERE "companyId" = :company ORDER BY "createdAt", id OFFSET 2 LIMIT 1)::text, now()),
  ('b0dd5b69-3b5a-4be5-880f-8fab71ce05b2', :company, 'GOL-DEMO-04', 'Train 20 technicians on R290', 'Two batches with a certificate', 'individual', 'Training', 'number', 20, 0, 15, CURRENT_DATE + 10 + TIME '10:00', CURRENT_DATE + 150 + TIME '10:00', 'not_started', 0, 'medium', (SELECT id FROM "hr_employees" WHERE "companyId" = :company AND "employeeCode" = 'EMP0005' LIMIT 1)::text, 'Suresh Patel', 'Human Resources', (SELECT id FROM "hr_departments" WHERE "companyId" = :company AND "name" = 'Human Resources' LIMIT 1)::text, (SELECT id FROM "hr_goals" WHERE "companyId" = :company ORDER BY "createdAt", id OFFSET 3 LIMIT 1)::text, now())
ON CONFLICT DO NOTHING;

INSERT INTO "hr_goal_alignments"
  ("id", "companyId", "sourceGoalId", "targetGoalId", "alignmentType", "weightage", "createdBy", "updatedAt")
VALUES
  ('60094b36-014b-471c-86ea-03d83d6a5d3b', :company, '75bdc7c9-743f-4715-820a-2b4fc44fbeaa', 'e77f17f5-196b-472e-8192-9b923ddbf731', 'supports', 60, 'EMP0004', now()),
  ('e52c9b61-4f9b-455d-8ff8-86d93c4aab21', :company, 'b0dd5b69-3b5a-4be5-880f-8fab71ce05b2', '75bdc7c9-743f-4715-820a-2b4fc44fbeaa', 'contributes', 40, 'EMP0005', now())
ON CONFLICT DO NOTHING;

INSERT INTO "hr_kpi_tracking"
  ("id", "companyId", "trackingCode", "trackingDate", "periodStart", "periodEnd", "targetValue", "actualValue", "previousValue", "variance", "variancePercent", "achievementPercent", "trend", "comments", "enteredBy", "enteredAt", "assignmentId", "updatedAt")
VALUES
  ('38e024b7-a176-46f7-8e02-83705a5789f4', :company, 'KPT-DEMO-01', CURRENT_DATE - 20 + TIME '10:00', CURRENT_DATE - 50 + TIME '10:00', CURRENT_DATE - 21 + TIME '10:00', 95, 91, 88, -4, -4.2, 95.8, 'up', 'Better planning at the paint shop', 'EMP0004', CURRENT_DATE - 20 + TIME '10:00', (SELECT id FROM "hr_kpi_assignments" WHERE "companyId" = :company ORDER BY "createdAt", id OFFSET 0 LIMIT 1), now()),
  ('69f1171c-42bb-4873-8edd-5ced14ee4868', :company, 'KPT-DEMO-02', CURRENT_DATE - 20 + TIME '10:00', CURRENT_DATE - 50 + TIME '10:00', CURRENT_DATE - 21 + TIME '10:00', 10, 9.2, 10.4, -0.8, -8, 92, 'up', 'Fewer exits this month', 'EMP0006', CURRENT_DATE - 20 + TIME '10:00', (SELECT id FROM "hr_kpi_assignments" WHERE "companyId" = :company ORDER BY "createdAt", id OFFSET 1 LIMIT 1), now()),
  ('3f6fafe5-4ea9-4a3c-8925-c2f37092fdd6', :company, 'KPT-DEMO-03', CURRENT_DATE - 19 + TIME '10:00', CURRENT_DATE - 50 + TIME '10:00', CURRENT_DATE - 21 + TIME '10:00', 40, 43, 38, 3, 7.5, 107.5, 'up', 'Extra Saturday shift', 'EMP0005', CURRENT_DATE - 19 + TIME '10:00', (SELECT id FROM "hr_kpi_assignments" WHERE "companyId" = :company ORDER BY "createdAt", id OFFSET 2 LIMIT 1), now())
ON CONFLICT DO NOTHING;

INSERT INTO "hr_continuous_feedback"
  ("id", "companyId", "feedbackCode", "feedbackType", "direction", "fromEmployeeId", "fromEmployeeName", "toEmployeeId", "toEmployeeName", "subject", "feedback", "category", "feedbackDate", "updatedAt")
VALUES
  ('56fe737d-f02c-4d23-87b6-d47c032d41a6', :company, 'FBK-DEMO-01', 'appreciation', 'manager_to_employee', 'EMP0004', 'Vikram Singh', 'EMP0006', 'Meera Nair', 'Quick hiring for the welding bay', 'Closed three positions in four weeks. Thank you.', 'Delivery', CURRENT_DATE - 9 + TIME '10:00', now()),
  ('bfb9dd70-e93d-4227-8228-3304759e1667', :company, 'FBK-DEMO-02', 'constructive', 'peer_to_peer', 'EMP0003', 'Anita Desai', 'EMP0005', 'Suresh Patel', 'Expense bills', 'Please attach bills on the same day so that month end is smooth.', 'Process', CURRENT_DATE - 15 + TIME '10:00', now()),
  ('ad83661d-f087-4f1c-8cbc-3f8c9325025e', :company, 'FBK-DEMO-03', 'appreciation', 'employee_to_manager', 'EMP0006', 'Meera Nair', 'EMP0002', 'Priya Sharma', 'Clear priorities', 'The weekly plan helped the team a lot.', 'Leadership', CURRENT_DATE - 4 + TIME '10:00', now())
ON CONFLICT DO NOTHING;

INSERT INTO "hr_feedback_requests"
  ("id", "companyId", "requestCode", "requesterId", "requesterName", "requestType", "subject", "description", "reviewers", "requestDate", "dueDate", "status", "completedCount", "totalReviewers", "updatedAt")
VALUES
  ('ce13a86f-f915-48bf-86ab-a8f40b96b4ab', :company, 'FRQ-DEMO-01', 'EMP0005', 'Suresh Patel', '360', 'Half-year feedback', 'Feedback on planning and teamwork', '[{"employeeId":"EMP0004","name":"Vikram Singh","status":"completed"},{"employeeId":"EMP0006","name":"Meera Nair","status":"pending"}]', CURRENT_DATE - 8 + TIME '10:00', CURRENT_DATE + 6 + TIME '10:00', 'pending', 1, 2, now()),
  ('895f45f1-ad9a-4dc0-8fce-8c99fa8d9ecb', :company, 'FRQ-DEMO-02', 'EMP0006', 'Meera Nair', 'peer', 'Induction programme', 'How can the first week be improved?', '[{"employeeId":"EMP0003","name":"Anita Desai","status":"pending"}]', CURRENT_DATE - 3 + TIME '10:00', CURRENT_DATE + 11 + TIME '10:00', 'pending', 0, 1, now())
ON CONFLICT DO NOTHING;

INSERT INTO "hr_performance_improvement_plans"
  ("id", "companyId", "pipCode", "reason", "performanceGap", "expectedOutcome", "startDate", "endDate", "improvementAreas", "status", "hrRepName", "employeeId", "employeeName", "employeeCode", "department", "managerId", "managerName", "updatedAt")
VALUES
  ('fae64f9c-cfb6-4c80-81b7-61f51fd74b77', :company, 'PIP-DEMO-01', 'Repeated weld rework', 'Rework at 6 percent against a limit of 2 percent', 'Rework below 2 percent for four weeks', CURRENT_DATE - 21 + TIME '10:00', CURRENT_DATE + 39 + TIME '10:00', '[{"area":"Thin sheet welding","target":"Rework below 2 percent"},{"area":"Drawing checks","target":"Checklist signed for each job"}]', 'active', 'Meera Nair', (SELECT id FROM "hr_employees" WHERE "companyId" = :company AND "employeeCode" = 'EMP0002' LIMIT 1)::text, 'Priya Sharma', 'EMP0002', 'Management', (SELECT id FROM "hr_employees" WHERE "companyId" = :company AND "employeeCode" = 'EMP0004' LIMIT 1)::text, 'Vikram Singh', now()),
  ('b5ef7e28-2fb2-4cd4-8eda-5eecc5a51e69', :company, 'PIP-DEMO-02', 'Late monthly reports', 'Reports late in three of four months', 'Reports by the 3rd working day', CURRENT_DATE + 5 + TIME '10:00', CURRENT_DATE + 65 + TIME '10:00', '[{"area":"Time planning","target":"Draft by day 2"}]', 'draft', 'Meera Nair', (SELECT id FROM "hr_employees" WHERE "companyId" = :company AND "employeeCode" = 'EMP0003' LIMIT 1)::text, 'Anita Desai', 'EMP0003', 'Finance & Accounts', (SELECT id FROM "hr_employees" WHERE "companyId" = :company AND "employeeCode" = 'EMP0005' LIMIT 1)::text, 'Suresh Patel', now())
ON CONFLICT DO NOTHING;

INSERT INTO "hr_pip_reviews"
  ("id", "companyId", "reviewCode", "pipId", "reviewNumber", "reviewDate", "reviewType", "overallProgress", "progressPercent", "managerComments", "nextReviewDate", "reviewedBy", "reviewedAt", "updatedAt")
VALUES
  ('2aa73b93-dd3f-48e6-8737-3c86cdeea691', :company, 'PPR-DEMO-01', 'fae64f9c-cfb6-4c80-81b7-61f51fd74b77', 1, CURRENT_DATE - 14 + TIME '10:00', 'weekly', 'on_track', 30, 'Rework down to 4 percent', CURRENT_DATE - 7 + TIME '10:00', 'EMP0004', CURRENT_DATE - 14 + TIME '10:00', now()),
  ('a56555f1-629b-4cca-8bf2-40cd9b2356db', :company, 'PPR-DEMO-02', 'fae64f9c-cfb6-4c80-81b7-61f51fd74b77', 2, CURRENT_DATE - 7 + TIME '10:00', 'weekly', 'on_track', 50, 'Rework at 3 percent, checklist in use', CURRENT_DATE + TIME '10:00', 'EMP0004', CURRENT_DATE - 7 + TIME '10:00', now())
ON CONFLICT DO NOTHING;

INSERT INTO "hr_training_costs"
  ("id", "companyId", "costCode", "costType", "description", "programName", "amount", "taxAmount", "totalAmount", "vendorName", "invoiceNumber", "invoiceDate", "paymentStatus", "costDate", "budgetId", "employeeId", "employeeName", "departmentId", "departmentName", "currency", "vendorId", "fiscalYear", "updatedAt")
VALUES
  ('ae2ecb0d-a5e0-4759-84fc-f83ebf52c135', :company, 'TRC-DEMO-01', 'trainer_fee', 'Trainer for the TIG welding course', 'TIG Welding Level 2', 45000, 8100, 53100, 'MaintainPro Services', 'MPS/26/118', CURRENT_DATE - 28 + TIME '10:00', 'paid', CURRENT_DATE - 28 + TIME '10:00', (SELECT id FROM "hr_training_budgets" WHERE "companyId" = :company ORDER BY "createdAt", id OFFSET 0 LIMIT 1), (SELECT id FROM "hr_employees" WHERE "companyId" = :company AND "employeeCode" = 'EMP0002' LIMIT 1)::text, 'Priya Sharma', (SELECT id FROM "hr_departments" WHERE "companyId" = :company AND "name" = 'Management' LIMIT 1)::text, 'Management', 'INR', (SELECT id FROM "vendors" WHERE "companyId" = :company AND "vendorCode" = 'VND-001' LIMIT 1)::text, '2026-27', now()),
  ('751d9c84-c6fe-46eb-84e9-e58c88b9e835', :company, 'TRC-DEMO-02', 'material', 'Practice sheets and filler rods', 'TIG Welding Level 2', 18500, 3330, 21830, 'Prime Steel Suppliers', 'PSS/26/902', CURRENT_DATE - 26 + TIME '10:00', 'pending', CURRENT_DATE - 26 + TIME '10:00', (SELECT id FROM "hr_training_budgets" WHERE "companyId" = :company ORDER BY "createdAt", id OFFSET 1 LIMIT 1), (SELECT id FROM "hr_employees" WHERE "companyId" = :company AND "employeeCode" = 'EMP0003' LIMIT 1)::text, 'Anita Desai', (SELECT id FROM "hr_departments" WHERE "companyId" = :company AND "name" = 'Finance & Accounts' LIMIT 1)::text, 'Finance & Accounts', 'INR', (SELECT id FROM "vendors" WHERE "companyId" = :company AND "vendorCode" = 'VND-002' LIMIT 1)::text, '2026-27', now()),
  ('e170ea17-db37-4e8a-8961-c23baebb583d', :company, 'TRC-DEMO-03', 'venue', 'Hall for the POSH session', 'POSH Awareness', 6000, 1080, 7080, 'MaintainPro Services', DEFAULT, DEFAULT, 'pending', CURRENT_DATE - 12 + TIME '10:00', (SELECT id FROM "hr_training_budgets" WHERE "companyId" = :company ORDER BY "createdAt", id OFFSET 2 LIMIT 1), (SELECT id FROM "hr_employees" WHERE "companyId" = :company AND "employeeCode" = 'EMP0004' LIMIT 1)::text, 'Vikram Singh', (SELECT id FROM "hr_departments" WHERE "companyId" = :company AND "name" = 'Finance & Accounts' LIMIT 1)::text, 'Finance & Accounts', 'INR', (SELECT id FROM "vendors" WHERE "companyId" = :company AND "vendorCode" = 'VND-003' LIMIT 1)::text, '2026-27', now())
ON CONFLICT DO NOTHING;

-- ============================================================================
-- HR: DOCUMENTS AND COMPLIANCE
-- ============================================================================

INSERT INTO "hr_employee_documents"
  ("id", "companyId", "documentNumber", "documentCategory", "documentType", "documentName", "issueDate", "expiryDate", "issuingAuthority", "status", "isMandatory", "renewalRequired", "employeeId", "employeeName", "employeeCode", "updatedAt")
VALUES
  ('16560f87-39b6-46e9-820d-35d740c20cbc', :company, 'EDC-DEMO-01', 'identity', 'passport', 'Passport', CURRENT_DATE - 1800 + TIME '10:00', CURRENT_DATE + 1850 + TIME '10:00', 'Regional Passport Office', 'verified', false, true, (SELECT id FROM "hr_employees" WHERE "companyId" = :company AND "employeeCode" = 'EMP0002' LIMIT 1)::text, 'Priya Sharma', 'EMP0002', now()),
  ('927e4777-596d-42d4-8b76-8b76fc11c6c6', :company, 'EDC-DEMO-02', 'identity', 'driving_license', 'Driving Licence', CURRENT_DATE - 2200 + TIME '10:00', CURRENT_DATE + 24 + TIME '10:00', 'RTO Coimbatore', 'verified', false, true, (SELECT id FROM "hr_employees" WHERE "companyId" = :company AND "employeeCode" = 'EMP0003' LIMIT 1)::text, 'Anita Desai', 'EMP0003', now()),
  ('558207d5-e78e-430e-8743-fd6141c9fe63', :company, 'EDC-DEMO-03', 'education', 'degree', 'Degree Certificate', CURRENT_DATE - 4300 + TIME '10:00', DEFAULT, 'Anna University', 'verified', true, false, (SELECT id FROM "hr_employees" WHERE "companyId" = :company AND "employeeCode" = 'EMP0004' LIMIT 1)::text, 'Vikram Singh', 'EMP0004', now()),
  ('06bb2567-b283-4d1e-84b7-333fe7d2e32e', :company, 'EDC-DEMO-04', 'employment', 'contract', 'Employment Contract', CURRENT_DATE - 300 + TIME '10:00', DEFAULT, DEFAULT, 'pending', true, false, (SELECT id FROM "hr_employees" WHERE "companyId" = :company AND "employeeCode" = 'EMP0005' LIMIT 1)::text, 'Suresh Patel', 'EMP0005', now())
ON CONFLICT DO NOTHING;

INSERT INTO "hr_compliance_documents"
  ("id", "companyId", "documentCode", "documentName", "documentCategory", "formType", "effectiveDate", "status", "submittedAt", "employeeId", "employeeName", "employeeCode", "financialYear", "updatedAt")
VALUES
  ('5280bfe7-5a2e-4d13-8c20-c95ec788fea0', :company, 'CDC-DEMO-01', 'PF Nomination', 'statutory', 'Form 2', CURRENT_DATE - 200 + TIME '10:00', 'submitted', CURRENT_DATE - 198 + TIME '10:00', (SELECT id FROM "hr_employees" WHERE "companyId" = :company AND "employeeCode" = 'EMP0002' LIMIT 1)::text, 'Priya Sharma', 'EMP0002', '2026-27', now()),
  ('e8f533e7-614f-4de2-85e0-f004c0162a28', :company, 'CDC-DEMO-02', 'Gratuity Nomination', 'statutory', 'Form F', CURRENT_DATE - 200 + TIME '10:00', 'pending', DEFAULT, (SELECT id FROM "hr_employees" WHERE "companyId" = :company AND "employeeCode" = 'EMP0003' LIMIT 1)::text, 'Anita Desai', 'EMP0003', '2026-27', now()),
  ('9892a48c-9239-4b6e-81a4-4b43e9e0c450', :company, 'CDC-DEMO-03', 'ESI Declaration', 'statutory', 'Form 1', CURRENT_DATE - 150 + TIME '10:00', 'submitted', CURRENT_DATE - 149 + TIME '10:00', (SELECT id FROM "hr_employees" WHERE "companyId" = :company AND "employeeCode" = 'EMP0004' LIMIT 1)::text, 'Vikram Singh', 'EMP0004', '2026-27', now())
ON CONFLICT DO NOTHING;

INSERT INTO "hr_document_compliance_tracking"
  ("id", "companyId", "trackingCode", "documentCategory", "documentType", "documentName", "complianceStatus", "dueDate", "expiryDate", "remindersSent", "employeeId", "employeeName", "employeeCode", "department", "updatedAt")
VALUES
  ('4cf3090c-2024-4a64-871b-8aaf43e98e4d', :company, 'DCT-DEMO-01', 'identity', 'driving_license', 'Driving Licence', 'expiring_soon', CURRENT_DATE + 24 + TIME '10:00', CURRENT_DATE + 24 + TIME '10:00', 1, (SELECT id FROM "hr_employees" WHERE "companyId" = :company AND "employeeCode" = 'EMP0002' LIMIT 1)::text, 'Priya Sharma', 'EMP0002', 'Management', now()),
  ('ce0d043d-ef02-4eec-85cd-1e2ac9a2dbb6', :company, 'DCT-DEMO-02', 'statutory', 'form_f', 'Gratuity Nomination', 'pending', CURRENT_DATE + 9 + TIME '10:00', DEFAULT, 2, (SELECT id FROM "hr_employees" WHERE "companyId" = :company AND "employeeCode" = 'EMP0003' LIMIT 1)::text, 'Anita Desai', 'EMP0003', 'Finance & Accounts', now()),
  ('102c67f7-2278-424d-8dbd-60b8cdd001d6', :company, 'DCT-DEMO-03', 'education', 'degree', 'Degree Certificate', 'compliant', CURRENT_DATE - 280 + TIME '10:00', DEFAULT, 0, (SELECT id FROM "hr_employees" WHERE "companyId" = :company AND "employeeCode" = 'EMP0004' LIMIT 1)::text, 'Vikram Singh', 'EMP0004', 'Finance & Accounts', now())
ON CONFLICT DO NOTHING;

INSERT INTO "hr_compliance_trackers"
  ("id", "companyId", "trackerCode", "complianceName", "description", "complianceType", "category", "jurisdiction", "governingBody", "actName", "applicableTo", "frequency", "dueDate", "dueDayOfMonth", "status", "complianceStatus", "lastComplianceDate", "nextDueDate", "riskLevel", "penaltyDescription", "responsibleDepartment", "responsiblePersonName", "reminderDays", "updatedAt", "applicableState")
VALUES
  ('26d4aa09-9a21-40a8-8097-2c3890411605', :company, 'CTK-DEMO-01', 'PF monthly return', 'ECR upload and payment', 'statutory', 'labour', 'Central', 'EPFO', 'EPF Act 1952', 'all_employees', 'monthly', CURRENT_DATE + 15 + TIME '10:00', 15, 'active', 'compliant', CURRENT_DATE - 10 + TIME '10:00', CURRENT_DATE + 20 + TIME '10:00', 'high', 'Interest and damages on late payment', 'Human Resources', 'Meera Nair', ARRAY[5], now(), DEFAULT),
  ('91a6335d-8d8c-4f30-8834-4b274dfd2ca9', :company, 'CTK-DEMO-02', 'ESI monthly contribution', 'Payment of ESI for eligible staff', 'statutory', 'labour', 'Central', 'ESIC', 'ESI Act 1948', 'eligible_employees', 'monthly', CURRENT_DATE + 15 + TIME '10:00', 15, 'active', 'pending', CURRENT_DATE - 10 + TIME '10:00', CURRENT_DATE + 20 + TIME '10:00', 'high', '12 percent interest a year', 'Human Resources', 'Meera Nair', ARRAY[5], now(), DEFAULT),
  ('7c3704be-b998-42a6-8e02-4b833a09f3c8', :company, 'CTK-DEMO-03', 'Factory licence renewal', 'Yearly renewal with the inspectorate', 'statutory', 'safety', 'State', 'Directorate of Industrial Safety', 'Factories Act 1948', 'factory', 'annual', CURRENT_DATE + 60 + TIME '10:00', DEFAULT, 'active', 'pending', CURRENT_DATE - 300 + TIME '10:00', CURRENT_DATE + 60 + TIME '10:00', 'medium', 'Fine and stoppage of work', 'Administration', 'Anita Desai', ARRAY[45], now(), 'Tamil Nadu')
ON CONFLICT DO NOTHING;

INSERT INTO "hr_compliance_records"
  ("id", "companyId", "recordCode", "trackerId", "compliancePeriod", "periodStart", "periodEnd", "dueDate", "submissionDate", "status", "complianceStatus", "submittedByName", "submissionReference", "updatedAt")
VALUES
  ('0593a3d1-4f48-4767-8fbb-2877f952039b', :company, 'CRC-DEMO-01', '26d4aa09-9a21-40a8-8097-2c3890411605', 'Last month', CURRENT_DATE - 51 + TIME '10:00', CURRENT_DATE - 22 + TIME '10:00', CURRENT_DATE - 7 + TIME '10:00', CURRENT_DATE - 10 + TIME '10:00', 'submitted', 'compliant', 'Meera Nair', 'ECR-88120', now()),
  ('f8602a3f-633b-41cc-8b99-58a0bb6fbbcd', :company, 'CRC-DEMO-02', '91a6335d-8d8c-4f30-8834-4b274dfd2ca9', 'Last month', CURRENT_DATE - 51 + TIME '10:00', CURRENT_DATE - 22 + TIME '10:00', CURRENT_DATE - 7 + TIME '10:00', CURRENT_DATE - 10 + TIME '10:00', 'submitted', 'compliant', 'Meera Nair', 'ESI-40412', now()),
  ('cbba43ab-3dca-483c-8240-030a30b0e0cd', :company, 'CRC-DEMO-03', '26d4aa09-9a21-40a8-8097-2c3890411605', 'This month', CURRENT_DATE - 21 + TIME '10:00', CURRENT_DATE + 9 + TIME '10:00', CURRENT_DATE + 24 + TIME '10:00', DEFAULT, 'pending', 'pending', DEFAULT, DEFAULT, now())
ON CONFLICT DO NOTHING;

INSERT INTO "hr_compliance_calendar"
  ("id", "companyId", "eventCode", "eventTitle", "eventDescription", "eventType", "complianceType", "eventDate", "priority", "status", "assignedToName", "assignedDepartment", "notifyBefore", "updatedAt")
VALUES
  ('12f8666f-f238-454f-8c33-8ee48e3912a4', :company, 'CCL-DEMO-01', 'PF return due', 'Upload ECR and pay the challan', 'filing', 'PF', CURRENT_DATE + 9 + TIME '10:00', 'high', 'upcoming', 'Meera Nair', 'Human Resources', ARRAY[5], now()),
  ('ed543810-845a-4662-8bae-1f8091762e66', :company, 'CCL-DEMO-02', 'Professional tax payment', 'Half-yearly payment', 'payment', 'PT', CURRENT_DATE + 21 + TIME '10:00', 'medium', 'upcoming', 'Anita Desai', 'Finance & Accounts', ARRAY[7], now()),
  ('b1d0250f-9b53-44bd-8219-055b3a4f5e30', :company, 'CCL-DEMO-03', 'Safety committee meeting', 'Quarterly meeting with minutes', 'meeting', 'Factories Act', CURRENT_DATE + 13 + TIME '10:00', 'medium', 'upcoming', 'Suresh Patel', 'Production', ARRAY[3], now()),
  ('e1b5b1ea-61ac-43a8-869a-2d7bbcdfe2cb', :company, 'CCL-DEMO-04', 'TDS payment', 'Deposit TDS on salaries', 'payment', 'TDS', CURRENT_DATE + 16 + TIME '10:00', 'high', 'upcoming', 'Anita Desai', 'Finance & Accounts', ARRAY[5], now())
ON CONFLICT DO NOTHING;

INSERT INTO "hr_statutory_returns"
  ("id", "companyId", "returnCode", "returnType", "returnName", "formNumber", "periodType", "fiscalYear", "returnMonth", "periodStart", "periodEnd", "filingDueDate", "actualFilingDate", "employeeContribution", "employerContribution", "totalAmount", "amountPaid", "amountDue", "totalEmployees", "coveredEmployees", "status", "preparedByName", "challanNumber", "updatedAt")
VALUES
  ('6ab73a0d-4e81-4f78-8902-87a705bf8065', :company, 'STR-DEMO-01', 'PF', 'Provident Fund monthly return', 'ECR', 'monthly', '2026-27', 11, CURRENT_DATE - 51 + TIME '10:00', CURRENT_DATE - 22 + TIME '10:00', CURRENT_DATE - 7 + TIME '10:00', CURRENT_DATE - 10 + TIME '10:00', 86400, 93600, 180000, 180000, 0, 20, 20, 'filed', 'Meera Nair', 'PF-CH-7781', now()),
  ('6b85ab8f-cf31-4ce3-8210-eb13524eede4', :company, 'STR-DEMO-02', 'ESI', 'ESI monthly return', 'Form 5', 'monthly', '2026-27', 11, CURRENT_DATE - 51 + TIME '10:00', CURRENT_DATE - 22 + TIME '10:00', CURRENT_DATE - 7 + TIME '10:00', CURRENT_DATE - 10 + TIME '10:00', 3150, 13650, 16800, 16800, 0, 20, 9, 'filed', 'Meera Nair', 'ESI-CH-2210', now()),
  ('dc0cbe1c-aaa2-4ced-8037-142cdcbec9db', :company, 'STR-DEMO-03', 'TDS', 'Quarterly TDS return on salaries', '24Q', 'quarterly', '2026-27', 12, CURRENT_DATE - 82 + TIME '10:00', CURRENT_DATE + 9 + TIME '10:00', CURRENT_DATE + 40 + TIME '10:00', DEFAULT, DEFAULT, DEFAULT, 19500, 0, 19500, 20, 14, 'pending', 'Anita Desai', DEFAULT, now())
ON CONFLICT DO NOTHING;

INSERT INTO "hr_compliance_alerts"
  ("id", "companyId", "alertCode", "alertType", "alertCategory", "severity", "alertTitle", "alertMessage", "triggerDate", "dueDate", "daysUntilDue", "status", "actionRequired", "departmentId", "updatedAt")
VALUES
  ('0a9912a2-f2a4-453f-8b79-f4278dfd5c35', :company, 'CAL-DEMO-01', 'due_date', 'statutory', 'high', 'PF return due soon', 'The PF return for this month is due in 9 days.', CURRENT_DATE - 1 + TIME '10:00', CURRENT_DATE + 9 + TIME '10:00', 9, 'active', 'Prepare the ECR file', (SELECT id FROM "hr_departments" WHERE "companyId" = :company AND "name" = 'Management' LIMIT 1)::text, now()),
  ('18a34348-1818-4185-893f-bf130638ab69', :company, 'CAL-DEMO-02', 'expiry', 'license', 'medium', 'Fire safety certificate expires', 'Renew the certificate before it lapses.', CURRENT_DATE - 3 + TIME '10:00', CURRENT_DATE + 34 + TIME '10:00', 34, 'active', 'Book the inspection', (SELECT id FROM "hr_departments" WHERE "companyId" = :company AND "name" = 'Finance & Accounts' LIMIT 1)::text, now()),
  ('393f1fb0-d059-436b-87a5-f78543fbe74b', :company, 'CAL-DEMO-03', 'document', 'employee', 'low', 'Nomination forms missing', 'Two employees have not returned Form F.', CURRENT_DATE - 6 + TIME '10:00', CURRENT_DATE + 9 + TIME '10:00', 9, 'acknowledged', 'Remind the employees', (SELECT id FROM "hr_departments" WHERE "companyId" = :company AND "name" = 'Finance & Accounts' LIMIT 1)::text, now())
ON CONFLICT DO NOTHING;

INSERT INTO "hr_labor_registers"
  ("id", "companyId", "registerCode", "registerName", "description", "trackerId", "registerType", "actReference", "formNumber", "applicableLocation", "maintenanceMode", "lastEntryDate", "totalEntries", "maintainedByName", "updatedAt")
VALUES
  ('ff0f12cd-3f86-45bc-8dc2-6ac44a094645', :company, 'LRG-DEMO-01', 'Register of Wages', 'Monthly wages of all workers', '7c3704be-b998-42a6-8e02-4b833a09f3c8', 'wages', 'Payment of Wages Act', 'Form B', 'Coimbatore', 'electronic', CURRENT_DATE - 22 + TIME '10:00', 20, 'Meera Nair', now()),
  ('d4bbc0ab-89af-4e50-8bc8-fd0b6e30f8fe', :company, 'LRG-DEMO-02', 'Muster Roll', 'Daily attendance', '7c3704be-b998-42a6-8e02-4b833a09f3c8', 'attendance', 'Factories Act', 'Form D', 'Coimbatore', 'electronic', CURRENT_DATE - 1 + TIME '10:00', 480, 'Meera Nair', now()),
  ('23526044-ed92-44ae-82d7-591b54927ae7', :company, 'LRG-DEMO-03', 'Accident Register', 'All injuries and near misses', '7c3704be-b998-42a6-8e02-4b833a09f3c8', 'accident', 'Factories Act', 'Form 11', 'Coimbatore', 'physical', CURRENT_DATE - 33 + TIME '10:00', 2, 'Suresh Patel', now())
ON CONFLICT DO NOTHING;

INSERT INTO "hr_labor_register_entries"
  ("id", "companyId", "entryCode", "registerId", "entryDate", "entryType", "referenceNumber", "entryData", "enteredBy", "enteredByName", "enteredAt", "employeeId", "employeeName", "employeeCode", "department", "updatedAt")
VALUES
  ('1daebd4f-16ba-45bc-817a-674bdf898561', :company, 'LRE-DEMO-01', 'ff0f12cd-3f86-45bc-8dc2-6ac44a094645', CURRENT_DATE - 22 + TIME '10:00', 'wage', 'PAY-11', '{"grossWages":42000,"deductions":5200,"netWages":36800}', 'EMP0006', 'Meera Nair', CURRENT_DATE - 22 + TIME '10:00', (SELECT id FROM "hr_employees" WHERE "companyId" = :company AND "employeeCode" = 'EMP0002' LIMIT 1)::text, 'Priya Sharma', 'EMP0002', 'Management', now()),
  ('08b6f933-f234-475e-8301-074e7d1d7c49', :company, 'LRE-DEMO-02', 'd4bbc0ab-89af-4e50-8bc8-fd0b6e30f8fe', CURRENT_DATE - 1 + TIME '10:00', 'attendance', 'SHIFT-A', '{"present":18,"absent":2}', 'EMP0006', 'Meera Nair', CURRENT_DATE - 1 + TIME '10:00', (SELECT id FROM "hr_employees" WHERE "companyId" = :company AND "employeeCode" = 'EMP0003' LIMIT 1)::text, 'Anita Desai', 'EMP0003', 'Finance & Accounts', now()),
  ('d940df68-385f-47f5-8819-fbb8e985ba61', :company, 'LRE-DEMO-03', '23526044-ed92-44ae-82d7-591b54927ae7', CURRENT_DATE - 33 + TIME '10:00', 'near_miss', 'NM-04', '{"area":"Bay 2","detail":"Sheet slipped from the stacker, nobody hurt"}', 'EMP0005', 'Suresh Patel', CURRENT_DATE - 33 + TIME '10:00', (SELECT id FROM "hr_employees" WHERE "companyId" = :company AND "employeeCode" = 'EMP0004' LIMIT 1)::text, 'Vikram Singh', 'EMP0004', 'Finance & Accounts', now())
ON CONFLICT DO NOTHING;

INSERT INTO "hr_license_master"
  ("id", "companyId", "licenseCode", "licenseName", "description", "licenseType", "category", "issuingAuthority", "authorityLevel", "licenseNumber", "applicableLocation", "issueDate", "validFrom", "validTo", "status", "licenseFee", "renewalFee", "responsiblePersonName", "responsibleDepartment", "renewalReminderDays", "updatedAt")
VALUES
  ('d69013a3-7b6c-4add-8cf9-4681e6530197', :company, 'LIC-DEMO-01', 'Factory Licence', 'Licence to run the Coimbatore works', 'factory', 'statutory', 'Directorate of Industrial Safety', 'State', 'FL/CBE/4471', 'Coimbatore', CURRENT_DATE - 305 + TIME '10:00', CURRENT_DATE - 305 + TIME '10:00', CURRENT_DATE + 60 + TIME '10:00', 'active', 25000, 25000, 'Anita Desai', 'Administration', ARRAY[45], now()),
  ('b12f1fad-9329-4880-802c-c01b2da94297', :company, 'LIC-DEMO-02', 'Fire Safety Certificate', 'No objection certificate for the plant', 'fire', 'safety', 'Tamil Nadu Fire Service', 'State', 'FS/2291', 'Coimbatore', CURRENT_DATE - 331 + TIME '10:00', CURRENT_DATE - 331 + TIME '10:00', CURRENT_DATE + 34 + TIME '10:00', 'active', 12000, 12000, 'Suresh Patel', 'Production', ARRAY[30], now()),
  ('d54d1e2c-6f65-4e77-88ff-a4cec88e1e98', :company, 'LIC-DEMO-03', 'Consent to Operate', 'Pollution control consent', 'environment', 'environment', 'State Pollution Control Board', 'State', 'PCB/CTO/1180', 'Coimbatore', CURRENT_DATE - 500 + TIME '10:00', CURRENT_DATE - 500 + TIME '10:00', CURRENT_DATE + 595 + TIME '10:00', 'active', 60000, 60000, 'Suresh Patel', 'Production', ARRAY[90], now())
ON CONFLICT DO NOTHING;

INSERT INTO "hr_license_renewals"
  ("id", "companyId", "renewalCode", "licenseId", "renewalFrom", "renewalTo", "previousValidTo", "applicationDate", "applicationNumber", "applicationFee", "renewalFee", "totalFee", "status", "processedByName", "updatedAt")
VALUES
  ('cde7d099-38f0-404b-8434-c5ea76b36f4c', :company, 'LRN-DEMO-01', 'b12f1fad-9329-4880-802c-c01b2da94297', CURRENT_DATE + 35 + TIME '10:00', CURRENT_DATE + 400 + TIME '10:00', CURRENT_DATE + 34 + TIME '10:00', CURRENT_DATE - 2 + TIME '10:00', 'APP-FS-7720', 500, 12000, 12500, 'submitted', 'Anita Desai', now()),
  ('03e2ff1a-5080-48e3-8132-ccad8f149920', :company, 'LRN-DEMO-02', 'd69013a3-7b6c-4add-8cf9-4681e6530197', CURRENT_DATE + 61 + TIME '10:00', CURRENT_DATE + 426 + TIME '10:00', CURRENT_DATE + 60 + TIME '10:00', DEFAULT, DEFAULT, DEFAULT, 25000, 25000, 'pending', DEFAULT, now())
ON CONFLICT DO NOTHING;

INSERT INTO "hr_license_inspections"
  ("id", "companyId", "inspectionCode", "licenseId", "inspectionType", "inspectionName", "inspectingAuthority", "inspectorName", "scheduledDate", "actualDate", "areasInspected", "overallResult", "followUpRequired", "followUpDate", "allIssuesResolved", "accompaniedByName", "updatedAt")
VALUES
  ('52a383e1-2ea1-46d0-8311-aba2d993706c', :company, 'LIN-DEMO-01', 'd69013a3-7b6c-4add-8cf9-4681e6530197', 'routine', 'Yearly factory inspection', 'Directorate of Industrial Safety', 'K. Balan', CURRENT_DATE - 48 + TIME '10:00', CURRENT_DATE - 48 + TIME '10:00', ARRAY['Press shop', 'Welding bay', 'Stores']::text[], 'satisfactory', true, CURRENT_DATE + 12 + TIME '10:00', false, 'Suresh Patel', now()),
  ('c635f7b1-955f-4dd2-8e7a-c4a5f7b288b2', :company, 'LIN-DEMO-02', 'b12f1fad-9329-4880-802c-c01b2da94297', 'renewal', 'Fire equipment check', 'Tamil Nadu Fire Service', 'R. Mohan', CURRENT_DATE - 15 + TIME '10:00', CURRENT_DATE - 15 + TIME '10:00', ARRAY['Extinguishers', 'Hydrants']::text[], 'pass', false, DEFAULT, true, 'Anita Desai', now())
ON CONFLICT DO NOTHING;

INSERT INTO "hr_audit_findings"
  ("id", "companyId", "findingCode", "findingTitle", "findingDescription", "findingType", "category", "areaAffected", "severity", "riskLevel", "rootCause", "status", "responsiblePersonName", "responsibleDepartment", "targetClosureDate", "auditId", "updatedAt")
VALUES
  ('9f9dadd9-84b6-4e1e-812e-0df36cf11eb3', :company, 'AFD-DEMO-01', 'Overtime register not signed', 'Two weeks of overtime entries lack the supervisor signature', 'non_conformity', 'records', 'Production', 'medium', 'medium', 'Register kept away from the bay', 'open', 'Suresh Patel', 'Production', CURRENT_DATE + 18 + TIME '10:00', (SELECT id FROM "hr_compliance_audits" WHERE "companyId" = :company AND "auditId" = 'DEMO-CAUD-001' LIMIT 1), now()),
  ('d61486e4-2c25-43c7-85c1-1ab429cafedd', :company, 'AFD-DEMO-02', 'First aid box expiry', 'Three items past the expiry date', 'observation', 'safety', 'Bay 5', 'low', 'low', 'No monthly check', 'open', 'Meera Nair', 'Human Resources', CURRENT_DATE + 6 + TIME '10:00', (SELECT id FROM "hr_compliance_audits" WHERE "companyId" = :company AND "auditId" = 'DEMO-CAUD-002' LIMIT 1), now()),
  ('d6612aa9-e773-4ff6-8e87-3c049647a42c', :company, 'AFD-DEMO-03', 'Contract worker cards', 'Four contract workers without a valid card', 'non_conformity', 'labour', 'Gate', 'high', 'high', 'Contractor onboarding skipped a step', 'closed', 'Meera Nair', 'Human Resources', CURRENT_DATE - 10 + TIME '10:00', (SELECT id FROM "hr_compliance_audits" WHERE "companyId" = :company AND "auditId" = 'DEMO-CAUD-003' LIMIT 1), now())
ON CONFLICT DO NOTHING;

INSERT INTO "hr_posh_committee_members"
  ("id", "companyId", "name", "designation", "role", "gender", "termFrom", "termTo", "employeeId")
VALUES
  ('924f988f-a868-4d4d-895f-a0b82b9bda3f', :company, 'Priya Sharma', 'Director Operations', 'Presiding Officer', 'Female', CURRENT_DATE - 200, CURRENT_DATE + 895, (SELECT id FROM "hr_employees" WHERE "companyId" = :company AND "employeeCode" = 'EMP0002' LIMIT 1)::text),
  ('03d5f280-f70e-4056-8547-5b1267d6516c', :company, 'Anita Desai', 'Finance Head', 'Member', 'Female', CURRENT_DATE - 200, CURRENT_DATE + 895, (SELECT id FROM "hr_employees" WHERE "companyId" = :company AND "employeeCode" = 'EMP0003' LIMIT 1)::text),
  ('4b260919-3cfe-4eac-8990-169baf793a28', :company, 'Suresh Patel', 'HR Manager', 'Member', 'Male', CURRENT_DATE - 200, CURRENT_DATE + 895, (SELECT id FROM "hr_employees" WHERE "companyId" = :company AND "employeeCode" = 'EMP0004' LIMIT 1)::text),
  ('bc03b1e1-a588-4d61-8cff-181cc636e508', :company, 'Adv. Leela Thomas', 'Lawyer', 'External Member', 'Female', CURRENT_DATE - 200, CURRENT_DATE + 895, (SELECT id FROM "hr_employees" WHERE "companyId" = :company AND "employeeCode" = 'EMP0005' LIMIT 1)::text)
ON CONFLICT DO NOTHING;

INSERT INTO "hr_expense_categories"
  ("id", "companyId", "name", "description", "maxAmount", "requiresReceipt", "receiptThreshold", "submissionWindowDays")
VALUES
  ('524bcb1e-5958-45f4-8d5a-14287a122766', :company, 'Local Travel', 'Taxi, auto and fuel for site visits', 3000, true, 300, 30),
  ('0ee6a30a-7309-442c-8f89-a06b1cd7f445', :company, 'Hotel Stay', 'Lodging on outstation work', 6000, true, 0, 30),
  ('0c005fb0-2083-49ee-83d2-e133ec9813af', :company, 'Meals', 'Food while travelling', 1200, true, 500, 30),
  ('6bc8b852-d06d-41b8-8ba1-f7fbe3244890', :company, 'Site Consumables', 'Small purchases during installation', 5000, true, 200, 15)
ON CONFLICT DO NOTHING;

INSERT INTO "hr_expense_approval_rules"
  ("id", "companyId", "name", "minAmount", "maxAmount", "levels", "requireJustification")
VALUES
  ('6fd55da8-0b59-4bbf-8a57-af53b75237ea', :company, 'Small claims', 0, 5000, '[{"level":1,"role":"MANAGER"}]', false),
  ('27b42424-8aca-4b04-83c9-81bd44c0c5f0', :company, 'Large claims', 5001, 100000, '[{"level":1,"role":"MANAGER"},{"level":2,"role":"FINANCE"}]', true)
ON CONFLICT DO NOTHING;

INSERT INTO "hr_leave_encashment_rules"
  ("id", "companyId", "name", "description", "minAmount", "maxAmount", "levels")
VALUES
  ('beac9147-aa40-4ee9-8a93-a1ed876ff06c', :company, 'Up to 10,000', 'Manager approval is enough', 0, 10000, '[{"level":1,"role":"MANAGER"}]'),
  ('4b4aa33d-deaa-4a62-8ae3-7e6d2fb6fc18', :company, 'Above 10,000', 'HR and finance approve', 10001, 200000, '[{"level":1,"role":"MANAGER"},{"level":2,"role":"FINANCE"}]')
ON CONFLICT DO NOTHING;

-- ============================================================================
-- PAYROLL
-- ============================================================================

INSERT INTO "payroll_periods"
  ("id", "companyId", "periodCode", "periodName", "year", "month", "startDate", "endDate", "payDate", "workingDays", "status", "updatedAt")
VALUES
  ('059f6e9a-aca7-4ffb-8131-d55c2b1ed346', :company, 'PP-DEMO-2026-10', 'October 2026', 2026, 10, '2026-10-01', '2026-10-31', '2026-10-31', 26, 'Closed', now()),
  ('df4a6a86-6552-4d82-88c4-c5ee74392f5d', :company, 'PP-DEMO-2026-11', 'November 2026', 2026, 11, '2026-11-01', '2026-11-30', '2026-11-30', 25, 'Closed', now()),
  ('3903cca2-faf7-44c7-8b63-01e2739cda89', :company, 'PP-DEMO-2026-12', 'December 2026', 2026, 12, '2026-12-01', '2026-12-31', '2026-12-31', 26, 'Open', now())
ON CONFLICT DO NOTHING;

INSERT INTO "payroll_runs"
  ("id", "companyId", "runCode", "periodId", "runType", "processedCount", "totalGross", "totalDeductions", "totalNet", "totalPF", "totalTDS", "status", "processedBy", "processedAt", "approvedBy", "approvedAt", "updatedAt")
VALUES
  ('0841214f-5d83-4a27-86bb-e9f7db4e94bd', :company, 'PR-DEMO-2026-11', 'df4a6a86-6552-4d82-88c4-c5ee74392f5d', 'Regular', 6, 487000, 30146, 456854, 10800, 18146, 'Approved', 'Meera Nair', '2026-11-28', 'Anita Desai', '2026-11-29', now())
ON CONFLICT DO NOTHING;

INSERT INTO "payroll_payslips"
  ("id", "companyId", "payslipNumber", "payrollRunId", "periodMonth", "periodYear", "workingDays", "presentDays", "paidDays", "basicSalary", "hra", "conveyanceAllowance", "specialAllowance", "grossEarnings", "pfEmployee", "pfEmployer", "professionalTax", "tds", "grossDeductions", "netPayable", "paymentMode", "paymentStatus", "status", "employeeId", "employeeCode", "employeeName", "departmentId", "departmentName", "updatedAt")
VALUES
  ('bd52c304-c160-4909-8b91-e5f60577cb6c', :company, 'PS-DEMO-2611-01', '0841214f-5d83-4a27-86bb-e9f7db4e94bd', 11, 2026, 25, 25, 25, 42000, 16800, 1600, 6300, 66700, 1800, 1800, 200, 0, 2000, 64700, 'Bank Transfer', 'Pending', 'Approved', (SELECT id FROM "hr_employees" WHERE "companyId" = :company AND "employeeCode" = 'EMP0002' LIMIT 1)::text, 'EMP0002', 'Priya Sharma', (SELECT id FROM "hr_departments" WHERE "companyId" = :company AND "name" = 'Management' LIMIT 1)::text, 'Management', now()),
  ('5c351476-341c-4f80-89c1-6d9362b94b9a', :company, 'PS-DEMO-2611-02', '0841214f-5d83-4a27-86bb-e9f7db4e94bd', 11, 2026, 25, 25, 25, 68000, 27200, 1600, 10200, 107000, 1800, 1800, 200, 5350, 7350, 99650, 'Bank Transfer', 'Pending', 'Approved', (SELECT id FROM "hr_employees" WHERE "companyId" = :company AND "employeeCode" = 'EMP0003' LIMIT 1)::text, 'EMP0003', 'Anita Desai', (SELECT id FROM "hr_departments" WHERE "companyId" = :company AND "name" = 'Finance & Accounts' LIMIT 1)::text, 'Finance & Accounts', now()),
  ('57402b98-743a-4488-8ca2-c72aaddfb8a3', :company, 'PS-DEMO-2611-03', '0841214f-5d83-4a27-86bb-e9f7db4e94bd', 11, 2026, 25, 25, 25, 54000, 21600, 1600, 8100, 85300, 1800, 1800, 200, 4265, 6265, 79035, 'Bank Transfer', 'Pending', 'Approved', (SELECT id FROM "hr_employees" WHERE "companyId" = :company AND "employeeCode" = 'EMP0004' LIMIT 1)::text, 'EMP0004', 'Vikram Singh', (SELECT id FROM "hr_departments" WHERE "companyId" = :company AND "name" = 'Finance & Accounts' LIMIT 1)::text, 'Finance & Accounts', now()),
  ('e40b44a8-b5b2-456b-8403-e32996e535ee', :company, 'PS-DEMO-2611-04', '0841214f-5d83-4a27-86bb-e9f7db4e94bd', 11, 2026, 25, 25, 25, 61000, 24400, 1600, 9150, 96150, 1800, 1800, 200, 4808, 6808, 89342, 'Bank Transfer', 'Pending', 'Approved', (SELECT id FROM "hr_employees" WHERE "companyId" = :company AND "employeeCode" = 'EMP0005' LIMIT 1)::text, 'EMP0005', 'Suresh Patel', (SELECT id FROM "hr_departments" WHERE "companyId" = :company AND "name" = 'Human Resources' LIMIT 1)::text, 'Human Resources', now()),
  ('cb2d9a57-cc0c-4037-833b-9fff9b6ce356', :company, 'PS-DEMO-2611-05', '0841214f-5d83-4a27-86bb-e9f7db4e94bd', 11, 2026, 25, 25, 25, 36000, 14400, 1600, 5400, 57400, 1800, 1800, 200, 0, 2000, 55400, 'Bank Transfer', 'Pending', 'Approved', (SELECT id FROM "hr_employees" WHERE "companyId" = :company AND "employeeCode" = 'EMP0006' LIMIT 1)::text, 'EMP0006', 'Meera Nair', (SELECT id FROM "hr_departments" WHERE "companyId" = :company AND "name" = 'Human Resources' LIMIT 1)::text, 'Human Resources', now()),
  ('0d8cb819-bbed-4738-81f8-566cde3fac01', :company, 'PS-DEMO-2611-06', '0841214f-5d83-4a27-86bb-e9f7db4e94bd', 11, 2026, 25, 25, 25, 47000, 18800, 1600, 7050, 74450, 1800, 1800, 200, 3723, 5723, 68727, 'Bank Transfer', 'Pending', 'Approved', (SELECT id FROM "hr_employees" WHERE "companyId" = :company AND "employeeCode" = 'EMP0001' LIMIT 1)::text, 'EMP0001', 'Rajesh Kumar', (SELECT id FROM "hr_departments" WHERE "companyId" = :company AND "name" = 'Management' LIMIT 1)::text, 'Management', now())
ON CONFLICT DO NOTHING;

INSERT INTO "payroll_employee_salary_structures"
  ("id", "companyId", "amount", "effectiveFrom", "employeeId", "componentId", "updatedAt")
VALUES
  ('28425d3d-f12d-4af6-8fd9-286e7583c776', :company, 42000, '2026-04-01', (SELECT id FROM "hr_employees" WHERE "companyId" = :company AND "employeeCode" = 'EMP0002' LIMIT 1)::text, (SELECT id FROM "payroll_salary_components" WHERE "companyId" = :company ORDER BY "createdAt", id OFFSET 0 LIMIT 1)::text, now()),
  ('9c1db778-f904-4d2e-85a7-95c01ad5832b', :company, 68000, '2026-04-01', (SELECT id FROM "hr_employees" WHERE "companyId" = :company AND "employeeCode" = 'EMP0003' LIMIT 1)::text, (SELECT id FROM "payroll_salary_components" WHERE "companyId" = :company ORDER BY "createdAt", id OFFSET 1 LIMIT 1)::text, now()),
  ('8ac2a487-9922-4e83-8d73-69bc449c38aa', :company, 54000, '2026-04-01', (SELECT id FROM "hr_employees" WHERE "companyId" = :company AND "employeeCode" = 'EMP0004' LIMIT 1)::text, (SELECT id FROM "payroll_salary_components" WHERE "companyId" = :company ORDER BY "createdAt", id OFFSET 2 LIMIT 1)::text, now())
ON CONFLICT DO NOTHING;

INSERT INTO "payroll_bonus_calculations"
  ("id", "companyId", "eligibleDays", "bonusableAmount", "calculatedAmount", "finalAmount", "taxDeducted", "netAmount", "status", "bonusTypeId", "employeeId", "financialYear", "updatedAt")
VALUES
  ('3e627739-1749-48cc-8868-d92f1f98634f', :company, 240, 504000, 41983, 41983, 0, 41983, 'Draft', (SELECT id FROM "payroll_bonus_types" WHERE "companyId" = :company ORDER BY "createdAt", id OFFSET 0 LIMIT 1)::text, (SELECT id FROM "hr_employees" WHERE "companyId" = :company AND "employeeCode" = 'EMP0002' LIMIT 1)::text, '2026-27', now()),
  ('08c69bc9-3730-49e5-837e-fc182d0b1291', :company, 240, 816000, 67973, 67973, 3399, 64574, 'Draft', (SELECT id FROM "payroll_bonus_types" WHERE "companyId" = :company ORDER BY "createdAt", id OFFSET 1 LIMIT 1)::text, (SELECT id FROM "hr_employees" WHERE "companyId" = :company AND "employeeCode" = 'EMP0003' LIMIT 1)::text, '2026-27', now()),
  ('4974f6ea-ef31-4dff-8e6e-4eef3dd11fe1', :company, 240, 648000, 53978, 53978, 0, 53978, 'Approved', (SELECT id FROM "payroll_bonus_types" WHERE "companyId" = :company ORDER BY "createdAt", id OFFSET 2 LIMIT 1)::text, (SELECT id FROM "hr_employees" WHERE "companyId" = :company AND "employeeCode" = 'EMP0004' LIMIT 1)::text, '2026-27', now())
ON CONFLICT DO NOTHING;

INSERT INTO "payroll_employee_incentives"
  ("id", "companyId", "periodStart", "periodEnd", "achievedValue", "targetValue", "achievementPercent", "incentiveAmount", "finalAmount", "status", "schemeId", "employeeId", "updatedAt")
VALUES
  ('8ccc30b3-6bd6-4753-8d69-88d38b0018e1', :company, '2026-11-01', '2026-11-30', 4600000, 4500000, 102.2, 23000, 23000, 'Draft', (SELECT id FROM "payroll_incentive_schemes" WHERE "companyId" = :company ORDER BY "createdAt", id OFFSET 0 LIMIT 1)::text, (SELECT id FROM "hr_employees" WHERE "companyId" = :company AND "employeeCode" = 'EMP0002' LIMIT 1)::text, now()),
  ('3a9ae65f-a162-42da-8d10-c0b4703c4a69', :company, '2026-11-01', '2026-11-30', 118, 120, 98.3, 3500, 3500, 'Approved', (SELECT id FROM "payroll_incentive_schemes" WHERE "companyId" = :company ORDER BY "createdAt", id OFFSET 1 LIMIT 1)::text, (SELECT id FROM "hr_employees" WHERE "companyId" = :company AND "employeeCode" = 'EMP0003' LIMIT 1)::text, now()),
  ('c286672a-906e-44b5-84f7-992469eb12d2', :company, '2026-11-01', '2026-11-30', 25, 25, 100, 1000, 1000, 'Draft', (SELECT id FROM "payroll_incentive_schemes" WHERE "companyId" = :company ORDER BY "createdAt", id OFFSET 2 LIMIT 1)::text, (SELECT id FROM "hr_employees" WHERE "companyId" = :company AND "employeeCode" = 'EMP0004' LIMIT 1)::text, now())
ON CONFLICT DO NOTHING;

INSERT INTO "payroll_pf_contributions"
  ("id", "companyId", "uanNumber", "periodMonth", "periodYear", "basicWages", "pfWages", "employeeContribution", "employerEPF", "employerEPS", "employerEDLI", "adminCharges", "totalEmployer", "totalContribution", "status", "employeeId", "updatedAt")
VALUES
  ('e826307d-df4f-4087-82ef-35da9f562316', :company, '100900451200', 11, 2026, 42000, 15000, 1800, 550, 1250, 75, 75, 1950, 3750, 'Draft', (SELECT id FROM "hr_employees" WHERE "companyId" = :company AND "employeeCode" = 'EMP0002' LIMIT 1)::text, now()),
  ('2af758f7-4372-4582-8625-7655250bdf98', :company, '100900451201', 11, 2026, 68000, 15000, 1800, 550, 1250, 75, 75, 1950, 3750, 'Draft', (SELECT id FROM "hr_employees" WHERE "companyId" = :company AND "employeeCode" = 'EMP0003' LIMIT 1)::text, now()),
  ('02ab7e1d-2190-4ffd-8ebd-ebf7d28e0657', :company, '100900451202', 11, 2026, 54000, 15000, 1800, 550, 1250, 75, 75, 1950, 3750, 'Draft', (SELECT id FROM "hr_employees" WHERE "companyId" = :company AND "employeeCode" = 'EMP0004' LIMIT 1)::text, now()),
  ('82a5cbbb-cc61-4e6a-83fd-4ad944bb159f', :company, '100900451203', 11, 2026, 61000, 15000, 1800, 550, 1250, 75, 75, 1950, 3750, 'Draft', (SELECT id FROM "hr_employees" WHERE "companyId" = :company AND "employeeCode" = 'EMP0005' LIMIT 1)::text, now())
ON CONFLICT DO NOTHING;

INSERT INTO "payroll_esi_contributions"
  ("id", "companyId", "esicNumber", "periodMonth", "periodYear", "grossWages", "esiWages", "employeeContribution", "employerContribution", "totalContribution", "status", "employeeId", "updatedAt")
VALUES
  ('f900713a-adf1-4170-8a7f-1156b438e704', :company, '5512004471', 11, 2026, 19800, 19800, 149, 644, 793, 'Draft', (SELECT id FROM "hr_employees" WHERE "companyId" = :company AND "employeeCode" = 'EMP0002' LIMIT 1)::text, now()),
  ('b758d57a-4440-4b86-88a8-886645350517', :company, '5512004472', 11, 2026, 20500, 20500, 154, 666, 820, 'Draft', (SELECT id FROM "hr_employees" WHERE "companyId" = :company AND "employeeCode" = 'EMP0003' LIMIT 1)::text, now())
ON CONFLICT DO NOTHING;

INSERT INTO "payroll_tds_deductions"
  ("id", "companyId", "periodMonth", "periodYear", "grossSalary", "exemptions", "deductions", "taxableIncome", "taxOnIncome", "educationCess", "totalTax", "tdsDeducted", "cumulativeTDS", "taxRegime", "status", "employeeId", "financialYear", "updatedAt")
VALUES
  ('c5eb5ef9-5c38-4cea-8756-69169c66fbb8', :company, 11, 2026, 107000, 0, 75000, 1209000, 75000, 3000, 78000, 6500, 52000, 'New', 'Draft', (SELECT id FROM "hr_employees" WHERE "companyId" = :company AND "employeeCode" = 'EMP0002' LIMIT 1)::text, '2026-27', now()),
  ('a0b059cb-448f-4d82-862f-cd03709b658f', :company, 11, 2026, 85000, 0, 75000, 945000, 45000, 1800, 46800, 3900, 31200, 'New', 'Draft', (SELECT id FROM "hr_employees" WHERE "companyId" = :company AND "employeeCode" = 'EMP0003' LIMIT 1)::text, '2026-27', now())
ON CONFLICT DO NOTHING;

INSERT INTO "payroll_tax_declarations"
  ("id", "companyId", "declarationType", "section80C_PPF", "section80C_LIC", "section80C_Total", "section80D_Self", "section80D_Total", "hraExemption", "rentPaid", "taxRegime", "totalDeductions", "status", "employeeId", "financialYear", "updatedAt")
VALUES
  ('8ab10e8a-32c1-43ae-82ce-6af82529ccf2', :company, 'Proposed', 60000, 24000, 84000, 18000, 18000, 96000, 180000, 'Old', 198000, 'Submitted', (SELECT id FROM "hr_employees" WHERE "companyId" = :company AND "employeeCode" = 'EMP0002' LIMIT 1)::text, '2026-27', now()),
  ('1c37e9f1-a1fd-45ae-8c4b-1d7b52e00b73', :company, 'Proposed', 0, 0, 0, 0, 0, 0, 0, 'New', 0, 'Draft', (SELECT id FROM "hr_employees" WHERE "companyId" = :company AND "employeeCode" = 'EMP0003' LIMIT 1)::text, '2026-27', now()),
  ('3af7266d-e145-4c7f-8fe7-d48ccd502bc1', :company, 'Proposed', 100000, 30000, 130000, 25000, 25000, 0, 0, 'Old', 155000, 'Submitted', (SELECT id FROM "hr_employees" WHERE "companyId" = :company AND "employeeCode" = 'EMP0004' LIMIT 1)::text, '2026-27', now())
ON CONFLICT DO NOTHING;

-- ============================================================================
-- SALES
-- ============================================================================

INSERT INTO "sales_pricing"
  ("id", "companyId", "pricingType", "basePrice", "currency", "discountType", "discountValue", "finalPrice", "minQuantity", "effectiveFrom", "effectiveTo", "priority", "notes", "allCustomers", "itemId", "itemCode", "itemName", "customerId", "updatedAt")
VALUES
  ('c83c0a33-8f21-4e30-8613-4c4878fd3479', :company, 'base_price', 18500, 'INR', 'percentage', 0, 18500, 1, CURRENT_DATE - 60 + TIME '10:00', CURRENT_DATE + 300 + TIME '10:00', 1, 'List price', true, (SELECT id FROM "items" WHERE "companyId" = :company AND "itemCode" = 'FG-GBX-001' LIMIT 1)::text, 'FG-GBX-001', 'Precision Gearbox PG-50', (SELECT id FROM "crm_customers" WHERE "companyId" = :company AND "customerName" = 'Blue Fig Hotels Group' LIMIT 1)::text, now()),
  ('857de392-1916-4290-8d1c-b5360e98e72e', :company, 'customer_specific', 42000, 'INR', 'percentage', 8, 38640, 5, CURRENT_DATE - 60 + TIME '10:00', CURRENT_DATE + 300 + TIME '10:00', 2, 'Agreed rate for chains', false, (SELECT id FROM "items" WHERE "companyId" = :company AND "itemCode" = 'FG-MTR-001' LIMIT 1)::text, 'FG-MTR-001', 'Industrial Motor 5HP', (SELECT id FROM "crm_customers" WHERE "companyId" = :company AND "customerName" = 'Campus Dining Co-op' LIMIT 1)::text, now()),
  ('4802c2d3-5694-4c64-8709-6c6f3fe0883e', :company, 'volume', 420, 'INR', 'percentage', 12, 369.6, 100, CURRENT_DATE - 30 + TIME '10:00', CURRENT_DATE + 330 + TIME '10:00', 3, 'Bulk orders above 100', true, (SELECT id FROM "items" WHERE "companyId" = :company AND "itemCode" = 'SP-BRG-001' LIMIT 1)::text, 'SP-BRG-001', 'Ball Bearing 6205', (SELECT id FROM "crm_customers" WHERE "companyId" = :company AND "customerName" = 'Golden Spoon Franchises' LIMIT 1)::text, now())
ON CONFLICT DO NOTHING;

INSERT INTO "shipments"
  ("id", "companyId", "shipmentNumber", "destinationAddress", "carrier", "trackingNumber", "shipDate", "expectedDeliveryDate", "actualDeliveryDate", "totalWeight", "weightUnit", "totalPackages", "shippingCost", "totalCost", "status", "notes", "orderId", "orderNumber", "customerId", "customerName", "updatedAt")
VALUES
  ('3f85fe3d-f9ad-4744-8161-23388fa4b9a4', :company, 'SSH-DEMO-1001', '{"street":"145 Harbour Street","city":"San Francisco","state":"CA","postalCode":"94105","country":"USA"}', 'Skybridge Air Logistics', 'SBL-770121', CURRENT_DATE - 24 + TIME '10:00', CURRENT_DATE - 15 + TIME '10:00', CURRENT_DATE - 16 + TIME '10:00', 640, 'kg', 6, 84000, 86500, 'delivered', 'Signed by the store manager', (SELECT id FROM "sales_orders" WHERE "companyId" = :company AND "orderNumber" = 'SO-DEMO-0001' LIMIT 1)::text, 'SO-DEMO-0001', (SELECT id FROM "crm_customers" WHERE "companyId" = :company AND "customerName" = 'Blue Fig Hotels Group' LIMIT 1)::text, 'Harbour Grill Restaurants', now()),
  ('ad47dc39-1b1d-4838-8e8b-7c8f90e8a0c5', :company, 'SSH-DEMO-1002', '{"street":"220 Camelback Road","city":"Phoenix","state":"AZ","postalCode":"85016","country":"USA"}', 'Konkan Coastal Freight', 'KCF-22098', CURRENT_DATE - 11 + TIME '10:00', CURRENT_DATE + 9 + TIME '10:00', DEFAULT, 1850, 'kg', 14, 126000, 131000, 'in_transit', 'Sea freight, container sealed', (SELECT id FROM "sales_orders" WHERE "companyId" = :company AND "orderNumber" = 'SO-DEMO-0002' LIMIT 1)::text, 'SO-DEMO-0002', (SELECT id FROM "crm_customers" WHERE "companyId" = :company AND "customerName" = 'Campus Dining Co-op' LIMIT 1)::text, 'Golden Spoon Franchises', now()),
  ('f67eac1f-7d15-494a-83dd-968bd7b41896', :company, 'SSH-DEMO-1003', '{"street":"18 Union Avenue","city":"Denver","state":"CO","postalCode":"80202","country":"USA"}', 'Swiftline Cargo Pvt Ltd', DEFAULT, CURRENT_DATE + 4 + TIME '10:00', CURRENT_DATE + 25 + TIME '10:00', DEFAULT, 410, 'kg', 4, 52000, 53200, 'pending', 'Waiting for the packing list', (SELECT id FROM "sales_orders" WHERE "companyId" = :company AND "orderNumber" = 'SO-DEMO-0003' LIMIT 1)::text, 'SO-DEMO-0003', (SELECT id FROM "crm_customers" WHERE "companyId" = :company AND "customerName" = 'Golden Spoon Franchises' LIMIT 1)::text, 'Summit Catering Services', now())
ON CONFLICT DO NOTHING;

INSERT INTO "shipment_tracking"
  ("id", "shipmentId", "status", "statusDescription", "location", "timestamp")
VALUES
  ('9e1e001f-cf29-4916-8abb-d8c36d46b742', '3f85fe3d-f9ad-4744-8161-23388fa4b9a4', 'picked_up', 'Collected from the works', 'Coimbatore', CURRENT_DATE - 24 + TIME '16:00'),
  ('f145ba1e-e97a-445d-8195-42093e4f165c', '3f85fe3d-f9ad-4744-8161-23388fa4b9a4', 'in_transit', 'Departed on flight', 'Chennai Airport', CURRENT_DATE - 22 + TIME '09:00'),
  ('d1c51bad-b1ea-4405-8516-3f4a694e2e91', '3f85fe3d-f9ad-4744-8161-23388fa4b9a4', 'delivered', 'Delivered and signed', 'San Francisco', CURRENT_DATE - 16 + TIME '14:00'),
  ('2d4d9486-f528-4801-89ff-fccdb704341b', 'ad47dc39-1b1d-4838-8e8b-7c8f90e8a0c5', 'picked_up', 'Container loaded', 'Coimbatore', CURRENT_DATE - 11 + TIME '17:00'),
  ('82e28613-b1c7-43c8-86d5-76ac6b8d6408', 'ad47dc39-1b1d-4838-8e8b-7c8f90e8a0c5', 'in_transit', 'Vessel sailed', 'Kochi Port', CURRENT_DATE - 8 + TIME '06:00')
ON CONFLICT DO NOTHING;

INSERT INTO "sales_returns"
  ("id", "companyId", "returnNumber", "returnType", "returnDate", "returnReason", "reasonCategory", "description", "subtotal", "restockingFee", "totalRefundAmount", "status", "raNumber", "orderId", "orderNumber", "customerId", "customerName", "customerEmail", "customerPhone", "currency", "updatedAt")
VALUES
  ('b69fa664-3326-4735-85f8-f9c0f74d1e42', :company, 'RET-DEMO-1001', 'return', CURRENT_DATE - 9 + TIME '10:00', 'Damaged in transit', 'damaged', 'Door glass cracked on arrival', 78500, 0, 78500, 'pending', 'RA-DEMO-1001', (SELECT id FROM "sales_orders" WHERE "companyId" = :company AND "orderNumber" = 'SO-DEMO-0001' LIMIT 1)::text, 'SO-DEMO-0001', (SELECT id FROM "crm_customers" WHERE "companyId" = :company AND "customerName" = 'Blue Fig Hotels Group' LIMIT 1)::text, 'Harbour Grill Restaurants', 'amelia@bluefighotels.com', '+1-212-555-0132', 'INR', now()),
  ('4cfe5fba-7e0a-42e6-8294-8ea03f44a96b', :company, 'RET-DEMO-1002', 'exchange', CURRENT_DATE - 19 + TIME '10:00', 'Wrong model supplied', 'wrong_item', 'Left hinged door sent in place of right hinged', 96000, 0, 0, 'approved', 'RA-DEMO-1002', (SELECT id FROM "sales_orders" WHERE "companyId" = :company AND "orderNumber" = 'SO-DEMO-0002' LIMIT 1)::text, 'SO-DEMO-0002', (SELECT id FROM "crm_customers" WHERE "companyId" = :company AND "customerName" = 'Campus Dining Co-op' LIMIT 1)::text, 'Golden Spoon Franchises', 'raj@campusdining.edu', '+1-617-555-0155', 'INR', now()),
  ('873f4eea-b340-4920-8eb4-3c59a49e7fbb', :company, 'RET-DEMO-1003', 'return', CURRENT_DATE - 32 + TIME '10:00', 'Ordered in excess', 'customer_request', 'Two extra shelves', 12400, 620, 11780, 'pending', 'RA-DEMO-1003', (SELECT id FROM "sales_orders" WHERE "companyId" = :company AND "orderNumber" = 'SO-DEMO-0003' LIMIT 1)::text, 'SO-DEMO-0003', (SELECT id FROM "crm_customers" WHERE "companyId" = :company AND "customerName" = 'Golden Spoon Franchises' LIMIT 1)::text, 'Summit Catering Services', 'priya@goldenspoon.com', '+1-480-555-0214', 'INR', now())
ON CONFLICT DO NOTHING;

INSERT INTO "sales_return_items"
  ("id", "returnId", "lineNumber", "orderedQuantity", "returnQuantity", "uom", "unitPrice", "lineTotal", "refundAmount", "condition", "returnReason", "productId", "productCode", "productName", "updatedAt")
VALUES
  ('26634ad5-eeab-4af3-853c-34a4e6d2b563', 'b69fa664-3326-4735-85f8-f9c0f74d1e42', 1, 4, 1, 'PCS', 78500, 78500, 78500, 'damaged', 'Damaged in transit', (SELECT id FROM "items" WHERE "companyId" = :company AND "itemCode" = 'FG-GBX-001' LIMIT 1)::text, 'FG-GBX-001', 'Precision Gearbox PG-50', now()),
  ('6ca33fae-8bd7-465d-84f1-5b5c55769f0a', '4cfe5fba-7e0a-42e6-8294-8ea03f44a96b', 1, 2, 1, 'PCS', 96000, 96000, 0, 'good', 'Wrong model supplied', (SELECT id FROM "items" WHERE "companyId" = :company AND "itemCode" = 'FG-MTR-001' LIMIT 1)::text, 'FG-MTR-001', 'Industrial Motor 5HP', now()),
  ('f1a17f0a-1ae0-4c50-8f33-ef09c12e42d5', '873f4eea-b340-4920-8eb4-3c59a49e7fbb', 1, 12, 2, 'PCS', 6200, 12400, 11780, 'good', 'Ordered in excess', (SELECT id FROM "items" WHERE "companyId" = :company AND "itemCode" = 'SP-BRG-001' LIMIT 1)::text, 'SP-BRG-001', 'Ball Bearing 6205', now())
ON CONFLICT DO NOTHING;

INSERT INTO "delivery_notes"
  ("id", "companyId", "deliveryNoteNumber", "deliveryAddress", "city", "country", "deliveryDate", "scheduledTime", "status", "totalItems", "totalDeliveredQty", "notes", "orderId", "orderNumber", "shipmentId", "shipmentNumber", "customerId", "customerName", "contactPerson", "contactPhone", "driverName", "vehicleNumber", "updatedAt")
VALUES
  ('ed4a473e-9b38-4d1f-808b-cf34bb84caae', :company, 'DN-DEMO-1001', '145 Harbour Street', 'San Francisco', 'USA', CURRENT_DATE - 16 + TIME '10:00', '14:00', 'draft', 2, 6, 'Goods lift booked for the afternoon', (SELECT id FROM "sales_orders" WHERE "companyId" = :company AND "orderNumber" = 'SO-DEMO-0001' LIMIT 1)::text, 'SO-DEMO-0001', '3f85fe3d-f9ad-4744-8161-23388fa4b9a4', 'SHP-DEMO-0001', (SELECT id FROM "crm_customers" WHERE "companyId" = :company AND "customerName" = 'Blue Fig Hotels Group' LIMIT 1)::text, 'Harbour Grill Restaurants', 'Amelia Torres', '+1-212-555-0132', 'Murugan Selvam', 'REF-VT-VAN', now()),
  ('f1606e0e-f305-4010-87c3-a648e19a1550', :company, 'DN-DEMO-1002', '220 Camelback Road', 'Phoenix', 'USA', CURRENT_DATE + 9 + TIME '10:00', '10:00', 'draft', 3, 14, 'Call the site engineer one hour before', (SELECT id FROM "sales_orders" WHERE "companyId" = :company AND "orderNumber" = 'SO-DEMO-0002' LIMIT 1)::text, 'SO-DEMO-0002', 'ad47dc39-1b1d-4838-8e8b-7c8f90e8a0c5', 'SHP-DEMO-0002', (SELECT id FROM "crm_customers" WHERE "companyId" = :company AND "customerName" = 'Campus Dining Co-op' LIMIT 1)::text, 'Golden Spoon Franchises', 'Raj Patel', '+1-617-555-0155', 'Karthik Raja', 'REF-VT-TATA407', now()),
  ('77149a77-2ae4-478c-8a24-c6a07a6b542c', :company, 'DN-DEMO-1003', '18 Union Avenue', 'Denver', 'USA', CURRENT_DATE + 25 + TIME '10:00', '11:00', 'draft', 1, 4, 'Deliver to the rear dock', (SELECT id FROM "sales_orders" WHERE "companyId" = :company AND "orderNumber" = 'SO-DEMO-0003' LIMIT 1)::text, 'SO-DEMO-0003', 'f67eac1f-7d15-494a-83dd-968bd7b41896', 'SHP-DEMO-0003', (SELECT id FROM "crm_customers" WHERE "companyId" = :company AND "customerName" = 'Golden Spoon Franchises' LIMIT 1)::text, 'Summit Catering Services', 'Priya Shah', '+1-480-555-0214', 'Abdul Rahman', 'REF-VT-14FT', now())
ON CONFLICT DO NOTHING;

-- ============================================================================
-- FINANCE
-- ============================================================================

INSERT INTO "finance_credit_limits"
  ("id", "company_id", "credit_limit", "credit_used", "payment_terms", "credit_rating", "risk_category", "status", "on_hold", "review_date", "notes", "customer_name", "customer_id")
VALUES
  ('d1599e07-0ad2-4146-8c3d-db2627258abe', :company, 5000000, 3120000, 'Net 30', 'A', 'low', 'active', false, CURRENT_DATE + 60, 'Pays on time', 'Blue Fig Hotels Group', (SELECT id FROM "crm_customers" WHERE "companyId" = :company AND "customerName" = 'Blue Fig Hotels Group' LIMIT 1)::text),
  ('5898f1d6-2299-40e5-8c83-1c15b018cd8a', :company, 2000000, 1840000, 'Net 45', 'B', 'medium', 'active', false, CURRENT_DATE + 20, 'Close to the limit', 'Campus Dining Co-op', (SELECT id FROM "crm_customers" WHERE "companyId" = :company AND "customerName" = 'Campus Dining Co-op' LIMIT 1)::text),
  ('1bf028e0-128e-4132-8e69-2cfcd1f88897', :company, 7500000, 2650000, 'Net 45', 'A', 'low', 'active', false, CURRENT_DATE + 90, 'Rate contract customer', 'Golden Spoon Franchises', (SELECT id FROM "crm_customers" WHERE "companyId" = :company AND "customerName" = 'Golden Spoon Franchises' LIMIT 1)::text),
  ('0b979035-91a1-408e-8324-8e60ba85f962', :company, 1000000, 1120000, 'Net 30', 'C', 'high', 'active', true, CURRENT_DATE + 5, 'On hold until overdue invoices are paid', 'Riverside Bistro Chain', (SELECT id FROM "crm_customers" WHERE "companyId" = :company AND "customerName" = 'Harbour Grill Restaurants' LIMIT 1)::text)
ON CONFLICT DO NOTHING;

INSERT INTO "finance_credit_limit_requests"
  ("id", "companyId", "requestNumber", "creditLimitId", "customerName", "currentLimit", "requestedLimit", "justification", "urgency", "status", "requestedBy", "customerId")
VALUES
  ('f8b8f48e-ca1f-40dd-8187-fcb5816668f0', :company, 'CLR-DEMO-1001', '5898f1d6-2299-40e5-8c83-1c15b018cd8a', 'Campus Dining Co-op', 2000000, 3500000, 'Two dining halls in the pipeline', 'high', 'Pending', 'Vikram Singh', (SELECT id FROM "crm_customers" WHERE "companyId" = :company AND "customerName" = 'Blue Fig Hotels Group' LIMIT 1)::text),
  ('e5097c10-49c9-475c-8a57-34d6210f28db', :company, 'CLR-DEMO-1002', 'd1599e07-0ad2-4146-8c3d-db2627258abe', 'Blue Fig Hotels Group', 5000000, 6000000, 'Order for the Chelsea property', 'normal', 'Pending', 'Priya Sharma', (SELECT id FROM "crm_customers" WHERE "companyId" = :company AND "customerName" = 'Campus Dining Co-op' LIMIT 1)::text)
ON CONFLICT DO NOTHING;

INSERT INTO "finance_investments"
  ("id", "company_id", "name", "investment_type", "principal_amount", "current_value", "interest_rate", "start_date", "maturity_date", "institution", "status", "notes")
VALUES
  ('dc6b6124-9f30-4805-8b84-f9ae5e492136', :company, 'HDFC Fixed Deposit 12 months', 'fixed_deposit', 5000000, 5178000, 7.1, CURRENT_DATE - 180, CURRENT_DATE + 185, 'HDFC Bank', 'active', 'Lien for the bank guarantee'),
  ('55dd8229-21be-4c54-8417-748ba46d96fa', :company, 'Liquid Fund', 'mutual_fund', 3000000, 3096000, 6.4, CURRENT_DATE - 170, DEFAULT, 'Demo Asset Managers', 'active', 'Short term surplus'),
  ('d4c669b0-1947-4cef-8bb9-9745d4c6d2b1', :company, 'State Development Loan', 'bond', 2000000, 2041000, 7.4, CURRENT_DATE - 330, CURRENT_DATE + 1500, 'Reserve Bank retail portal', 'active', 'Held to maturity')
ON CONFLICT DO NOTHING;

INSERT INTO "fixed_asset_disposals"
  ("id", "companyId", "disposalNumber", "assetId", "assetCode", "assetName", "disposalMethod", "disposalDate", "saleProceeds", "disposalCost", "buyer", "reason", "status", "requestedBy")
VALUES
  ('1e335470-4727-4a31-84d9-79548fadb2af', :company, 'FAD-DEMO-1001', (SELECT id FROM fixed_assets WHERE "companyId" = :company ORDER BY "assetCode" LIMIT 1), (SELECT "assetCode" FROM fixed_assets WHERE "companyId" = :company ORDER BY "assetCode" LIMIT 1)::text, (SELECT "assetName" FROM fixed_assets WHERE "companyId" = :company ORDER BY "assetCode" LIMIT 1)::text, 'sale', CURRENT_DATE - 4, 180000, 5000, 'Ganesh Machine Traders', 'Replaced by a newer machine', 'pending', 'Anita Desai')
ON CONFLICT DO NOTHING;

-- ============================================================================
-- LOGISTICS
-- ============================================================================

INSERT INTO "logistics_transporters"
  ("id", "companyId", "transporterCode", "transporterName", "transporterType", "category", "contactPerson", "contactEmail", "contactPhone", "city", "state", "country", "gstNumber", "licenseNumber", "licenseExpiry", "paymentTerms", "rating", "updatedAt")
VALUES
  ('81318081-3899-419e-8147-1f091fd4bf54', :company, 'TRP-DEMO-01', 'Westghat Carriers', 'road', 'FTL', 'Rohit Patil', 'dispatch@westghat.example', '+91-20-5550-0190', 'Pune', 'Maharashtra', 'India', '27AABCW1234F1Z5', 'TL-MH-2210', CURRENT_DATE + 420 + TIME '10:00', 'Net 30', 4.4, now()),
  ('889de280-bc9a-4b7a-8edf-e395465d7edd', :company, 'TRP-DEMO-02', 'Cauvery Parcel Service', 'road', 'LTL', 'Banu Priya', 'ops@cauveryparcel.example', '+91-422-555-0166', 'Coimbatore', 'Tamil Nadu', 'India', '33AACCC4321K1Z2', 'TL-TN-0871', CURRENT_DATE + 190 + TIME '10:00', 'Net 15', 4.1, now()),
  ('c3d15183-b69e-4bc2-8b81-207e660a2a02', :company, 'TRP-DEMO-03', 'Malabar Reefer Lines', 'road', 'Reefer', 'Nisar Ahmed', 'care@malabarreefer.example', '+91-484-555-0133', 'Kochi', 'Kerala', 'India', '32AADCM9876P1Z9', 'TL-KL-1409', CURRENT_DATE + 28 + TIME '10:00', 'Net 30', 3.9, now())
ON CONFLICT DO NOTHING;

INSERT INTO "logistics_freight_terms"
  ("id", "companyId", "termCode", "termName", "description", "incoterm", "riskTransferPoint", "insuranceRequired", "documentationRequired", "applicableMode", "updatedAt")
VALUES
  ('f25b1b8a-47bd-443f-83ab-ffb276fc61a7', :company, 'DM-EXW', 'Ex Works Coimbatore', 'Buyer collects from the plant', 'EXW', 'Plant gate', false, ARRAY['Invoice', 'Packing list']::text[], ARRAY['Road', 'Sea']::text[], now()),
  ('15968502-3efc-42b8-85a8-bfdf2afa7c13', :company, 'DM-FOB', 'Free on Board Kochi', 'Seller loads on the vessel', 'FOB', 'On board at Kochi', true, ARRAY['Invoice', 'Packing list', 'Shipping bill']::text[], ARRAY['Sea']::text[], now()),
  ('06a700d8-923f-49d5-8f36-a4a73546020f', :company, 'DM-DAP', 'Delivered at Place', 'Seller delivers to the site', 'DAP', 'Customer site', true, ARRAY['Invoice', 'E-way bill', 'Lorry receipt']::text[], ARRAY['Road']::text[], now())
ON CONFLICT DO NOTHING;

INSERT INTO "logistics_trip_plans"
  ("id", "companyId", "tripCode", "tripName", "tripType", "tripDate", "originLocation", "originCity", "destinationLocation", "destinationCity", "plannedDistance", "plannedDuration", "plannedDepartureTime", "plannedArrivalTime", "totalShipments", "totalPackages", "totalWeight", "loadUtilization", "estimatedCost", "status", "remarks", "vehicleId", "vehicleNumber", "vehicleType", "driverId", "driverName", "driverPhone", "carrierId", "carrierName", "updatedAt")
VALUES
  ('694554d1-f772-4cb1-801e-a0c303c812af', :company, 'TRIP-DEMO-01', 'Bengaluru hotel delivery', 'delivery', CURRENT_DATE + 1 + TIME '10:00', 'Coimbatore Works', 'Coimbatore', 'Peenya Hub', 'Bengaluru', 365, 8, CURRENT_DATE + 1 + TIME '05:00', CURRENT_DATE + 1 + TIME '13:00', 3, 22, 1840, 76, 21500, 'planned', 'Crane needed at the last stop', (SELECT id FROM "logistics_vehicles" WHERE "companyId" = :company AND "vehicleCode" = 'VT-VAN' LIMIT 1)::text, 'REF-VT-VAN', 'Van', (SELECT id FROM "logistics_drivers" WHERE "companyId" = :company AND "driverCode" = 'DRV-DEMO-0001' LIMIT 1)::text, 'Murugan Selvam', '+91-98430-10001', (SELECT id FROM "logistics_carriers" WHERE "companyId" = :company AND "carrierCode" = 'CAR-DEMO-01' LIMIT 1)::text, 'Swiftline Cargo Pvt Ltd', now()),
  ('3cbd94a7-09ea-4cb1-8e22-37c0905d34fe', :company, 'TRIP-DEMO-02', 'Kochi service parts', 'delivery', CURRENT_DATE + TIME '10:00', 'Coimbatore Works', 'Coimbatore', 'Edappally Centre', 'Kochi', 195, 5, CURRENT_DATE + 0 + TIME '07:00', CURRENT_DATE + 0 + TIME '12:00', 5, 31, 620, 58, 9800, 'in_transit', 'Fragile glass on top', (SELECT id FROM "logistics_vehicles" WHERE "companyId" = :company AND "vehicleCode" = 'VT-TATA407' LIMIT 1)::text, 'REF-VT-TATA407', 'Truck', (SELECT id FROM "logistics_drivers" WHERE "companyId" = :company AND "driverCode" = 'DRV-DEMO-0002' LIMIT 1)::text, 'Karthik Raja', '+91-98430-10002', (SELECT id FROM "logistics_carriers" WHERE "companyId" = :company AND "carrierCode" = 'CAR-DEMO-02' LIMIT 1)::text, 'Deccan Roadways', now()),
  ('a4c57a87-05a7-4a3c-8612-78b5033a9700', :company, 'TRIP-DEMO-03', 'Steel collection Chennai', 'pickup', CURRENT_DATE - 3 + TIME '10:00', 'Coimbatore Works', 'Coimbatore', 'Ambattur Yard', 'Chennai', 505, 11, CURRENT_DATE - 3 + TIME '04:00', CURRENT_DATE - 3 + TIME '15:00', 1, 8, 5400, 90, 32000, 'completed', 'Return load of SS sheets', (SELECT id FROM "logistics_vehicles" WHERE "companyId" = :company AND "vehicleCode" = 'VT-14FT' LIMIT 1)::text, 'REF-VT-14FT', 'Container', (SELECT id FROM "logistics_drivers" WHERE "companyId" = :company AND "driverCode" = 'DRV-DEMO-0003' LIMIT 1)::text, 'Abdul Rahman', '+91-98430-10003', (SELECT id FROM "logistics_carriers" WHERE "companyId" = :company AND "carrierCode" = 'CAR-DEMO-03' LIMIT 1)::text, 'Konkan Coastal Freight', now())
ON CONFLICT DO NOTHING;

INSERT INTO "logistics_load_plans"
  ("id", "companyId", "loadPlanCode", "loadPlanName", "planDate", "planType", "vehicleType", "vehicleCapacity", "totalShipments", "totalWeight", "totalVolume", "weightUtilization", "volumeUtilization", "originWarehouse", "destinationZone", "assignedTripId", "status", "plannedByName", "updatedAt")
VALUES
  ('436ddca2-7e02-487b-8327-3c2afe9b45bf', :company, 'LPL-DEMO-01', 'Bengaluru load', CURRENT_DATE + 1 + TIME '10:00', 'outbound', 'Container', 7500, 3, 5700, 32, 76, 81, 'Finished Goods Store', 'South', '694554d1-f772-4cb1-801e-a0c303c812af', 'draft', 'Suresh Patel', now()),
  ('16b9a582-11e1-42b4-80d5-87d97e6e5e7c', :company, 'LPL-DEMO-02', 'Kochi parts load', CURRENT_DATE + TIME '10:00', 'outbound', 'Van', 1000, 5, 620, 4.2, 62, 70, 'Spare Parts Store', 'South', '3cbd94a7-09ea-4cb1-8e22-37c0905d34fe', 'confirmed', 'Suresh Patel', now())
ON CONFLICT DO NOTHING;

INSERT INTO "logistics_dispatch_board"
  ("id", "companyId", "dispatchCode", "dispatchDate", "shiftType", "warehouseName", "totalTrips", "completedTrips", "inProgressTrips", "pendingTrips", "totalShipments", "dispatchedShipments", "pendingShipments", "availableVehicles", "assignedVehicles", "availableDrivers", "assignedDrivers", "supervisorName", "updatedAt")
VALUES
  ('8a2d6ff4-4c72-4eba-892d-446d458ad11f', :company, 'DSP-DEMO-01', CURRENT_DATE + TIME '10:00', 'Morning', 'Finished Goods Store', 4, 1, 1, 2, 11, 6, 5, 2, 4, 2, 4, 'Suresh Patel', now()),
  ('5198a709-c160-4256-804d-1f6dad4b0740', :company, 'DSP-DEMO-02', CURRENT_DATE - 1 + TIME '10:00', 'Morning', 'Finished Goods Store', 3, 3, 0, 0, 9, 9, 0, 3, 3, 3, 3, 'Suresh Patel', now())
ON CONFLICT DO NOTHING;

INSERT INTO "logistics_dock_schedules"
  ("id", "companyId", "scheduleCode", "warehouseName", "dockNumber", "dockType", "scheduleDate", "timeSlotStart", "timeSlotEnd", "operationType", "expectedPackages", "expectedPallets", "status", "priority", "shipmentId", "shipmentNumber", "vehicleNumber", "carrierName", "driverName", "updatedAt")
VALUES
  ('885cce8e-342e-49dc-8adb-fa28d9545d2c', :company, 'DSC-DEMO-01', 'Finished Goods Store', to_char(CURRENT_DATE - 1, 'YYYY-MM-DD'), 'outbound', CURRENT_DATE + 1 + TIME '10:00', CURRENT_DATE + 1 + TIME '04:00', CURRENT_DATE + 1 + TIME '05:00', 'loading', 22, 8, 'scheduled', 'high', (SELECT id FROM "logistics_shipments" WHERE "companyId" = :company AND "shipmentNumber" = 'SHP-DEMO-0001' LIMIT 1)::text, 'SHP-DEMO-0001', 'REF-VT-VAN', 'Swiftline Cargo Pvt Ltd', 'Murugan Selvam', now()),
  ('e751f776-897b-45ce-87d5-865afd628856', :company, 'DSC-DEMO-02', 'Raw Material Store', to_char(CURRENT_DATE - 3, 'YYYY-MM-DD'), 'inbound', CURRENT_DATE + 1 + TIME '10:00', CURRENT_DATE + 1 + TIME '10:00', CURRENT_DATE + 1 + TIME '12:00', 'unloading', 8, 8, 'scheduled', 'normal', (SELECT id FROM "logistics_shipments" WHERE "companyId" = :company AND "shipmentNumber" = 'SHP-DEMO-0002' LIMIT 1)::text, 'SHP-DEMO-0002', 'REF-VT-TATA407', 'Deccan Roadways', 'Karthik Raja', now()),
  ('29f316b4-8da9-4108-806f-33b51014c591', :company, 'DSC-DEMO-03', 'Spare Parts Store', to_char(CURRENT_DATE - 2, 'YYYY-MM-DD'), 'outbound', CURRENT_DATE + TIME '10:00', CURRENT_DATE + 0 + TIME '06:00', CURRENT_DATE + 0 + TIME '07:00', 'loading', 31, 3, 'completed', 'normal', (SELECT id FROM "logistics_shipments" WHERE "companyId" = :company AND "shipmentNumber" = 'SHP-DEMO-0003' LIMIT 1)::text, 'SHP-DEMO-0003', 'REF-VT-14FT', 'Konkan Coastal Freight', 'Abdul Rahman', now())
ON CONFLICT DO NOTHING;

INSERT INTO "logistics_yard_management"
  ("id", "companyId", "yardEntryCode", "warehouseName", "entryDate", "entryTime", "driverLicense", "purposeType", "parkingSpot", "assignedDock", "status", "waitTime", "inGate", "vehicleNumber", "vehicleType", "driverName", "driverPhone", "shipmentId", "shipmentNumber", "carrierId", "carrierName", "updatedAt")
VALUES
  ('a15a5684-e3cf-41c5-88eb-866acc900e18', :company, 'YRD-DEMO-01', 'Raw Material Store', CURRENT_DATE + TIME '10:00', CURRENT_DATE + 0 + TIME '08:00', 'TN37 20150001122', 'unloading', 'P-04', to_char(CURRENT_DATE - 3, 'YYYY-MM-DD'), 'checked_in', 25, 'Gate 1', 'REF-VT-VAN', 'Van', 'Murugan Selvam', '+91-98430-10001', (SELECT id FROM "logistics_shipments" WHERE "companyId" = :company AND "shipmentNumber" = 'SHP-DEMO-0001' LIMIT 1)::text, 'SHP-DEMO-0001', (SELECT id FROM "logistics_carriers" WHERE "companyId" = :company AND "carrierCode" = 'CAR-DEMO-01' LIMIT 1)::text, 'Swiftline Cargo Pvt Ltd', now()),
  ('bda51e44-b5fa-4b20-81cc-41c2af599604', :company, 'YRD-DEMO-02', 'Finished Goods Store', CURRENT_DATE + TIME '10:00', CURRENT_DATE + 0 + TIME '09:00', 'TN37 20140003344', 'loading', 'P-02', to_char(CURRENT_DATE - 1, 'YYYY-MM-DD'), 'checked_in', 10, 'Gate 1', 'REF-VT-TATA407', 'Truck', 'Karthik Raja', '+91-98430-10002', (SELECT id FROM "logistics_shipments" WHERE "companyId" = :company AND "shipmentNumber" = 'SHP-DEMO-0002' LIMIT 1)::text, 'SHP-DEMO-0002', (SELECT id FROM "logistics_carriers" WHERE "companyId" = :company AND "carrierCode" = 'CAR-DEMO-02' LIMIT 1)::text, 'Deccan Roadways', now())
ON CONFLICT DO NOTHING;

INSERT INTO "logistics_freight_quotes"
  ("id", "companyId", "quoteCode", "quoteDate", "validUntil", "quoteType", "originLocation", "originCity", "destinationLocation", "destinationCity", "transportMode", "cargoDescription", "totalPackages", "totalWeight", "baseFreight", "fuelSurcharge", "handlingCharges", "insuranceCharges", "totalAmount", "estimatedTransitDays", "status", "customerId", "customerName", "currency", "carrierId", "carrierName", "updatedAt")
VALUES
  ('b0b62e4e-c108-4c16-8b27-1fe008c112cc', :company, 'FQT-DEMO-01', CURRENT_DATE - 6 + TIME '10:00', CURRENT_DATE + 24 + TIME '10:00', 'spot', 'Coimbatore Works', 'Coimbatore', 'Peenya Hub', 'Bengaluru', 'road', 'Combi ovens, crated', 6, 1140, 18000, 2160, 1200, 900, 22260, 2, 'draft', (SELECT id FROM "crm_customers" WHERE "companyId" = :company AND "customerName" = 'Blue Fig Hotels Group' LIMIT 1)::text, 'Blue Fig Hotels Group', 'INR', (SELECT id FROM "logistics_carriers" WHERE "companyId" = :company AND "carrierCode" = 'CAR-DEMO-01' LIMIT 1)::text, 'Swiftline Cargo Pvt Ltd', now()),
  ('f86c560d-18aa-4aee-8a52-f53c7555e99f', :company, 'FQT-DEMO-02', CURRENT_DATE - 12 + TIME '10:00', CURRENT_DATE + 18 + TIME '10:00', 'contract', 'Coimbatore Works', 'Coimbatore', 'Kochi Port', 'Kochi', 'road', 'Chillers on pallets', 14, 1850, 14500, 1740, 1500, 1100, 18840, 1, 'accepted', (SELECT id FROM "crm_customers" WHERE "companyId" = :company AND "customerName" = 'Campus Dining Co-op' LIMIT 1)::text, 'Campus Dining Co-op', 'INR', (SELECT id FROM "logistics_carriers" WHERE "companyId" = :company AND "carrierCode" = 'CAR-DEMO-02' LIMIT 1)::text, 'Deccan Roadways', now()),
  ('617d4860-f281-46ad-8288-91503a2db9f5', :company, 'FQT-DEMO-03', CURRENT_DATE - 2 + TIME '10:00', CURRENT_DATE + 28 + TIME '10:00', 'spot', 'Chennai Airport', 'Chennai', 'San Francisco', 'San Francisco', 'air', 'Control boards', 2, 38, 46000, 5500, 800, 1500, 53800, 4, 'draft', (SELECT id FROM "crm_customers" WHERE "companyId" = :company AND "customerName" = 'Golden Spoon Franchises' LIMIT 1)::text, 'Golden Spoon Franchises', 'INR', (SELECT id FROM "logistics_carriers" WHERE "companyId" = :company AND "carrierCode" = 'CAR-DEMO-03' LIMIT 1)::text, 'Konkan Coastal Freight', now())
ON CONFLICT DO NOTHING;

INSERT INTO "logistics_freight_bookings"
  ("id", "companyId", "bookingCode", "bookingDate", "quoteId", "quoteCode", "bookingType", "originLocation", "originCity", "destinationLocation", "destinationCity", "transportMode", "cargoDescription", "totalPackages", "totalWeight", "requestedPickupDate", "expectedDeliveryDate", "agreedRate", "totalCharges", "status", "customerId", "customerName", "carrierId", "carrierName", "shipmentId", "updatedAt")
VALUES
  ('f0c14b60-1cc4-406f-8465-cc43ca47bda3', :company, 'FBK-DEMO-01', CURRENT_DATE - 10 + TIME '10:00', 'f86c560d-18aa-4aee-8a52-f53c7555e99f', 'FQT-DEMO-02', 'full_load', 'Coimbatore Works', 'Coimbatore', 'Kochi Port', 'Kochi', 'road', 'Chillers on pallets', 14, 1850, CURRENT_DATE - 8 + TIME '10:00', CURRENT_DATE - 7 + TIME '10:00', 14500, 18840, 'confirmed', (SELECT id FROM "crm_customers" WHERE "companyId" = :company AND "customerName" = 'Blue Fig Hotels Group' LIMIT 1)::text, 'Blue Fig Hotels Group', (SELECT id FROM "logistics_carriers" WHERE "companyId" = :company AND "carrierCode" = 'CAR-DEMO-01' LIMIT 1)::text, 'Swiftline Cargo Pvt Ltd', (SELECT id FROM "logistics_shipments" WHERE "companyId" = :company AND "shipmentNumber" = 'SHP-DEMO-0001' LIMIT 1)::text, now()),
  ('dc9fec8d-09a1-4203-8d88-4e066e8beac5', :company, 'FBK-DEMO-02', CURRENT_DATE - 1 + TIME '10:00', DEFAULT, DEFAULT, 'part_load', 'Coimbatore Works', 'Coimbatore', 'Chakan Warehouse', 'Pune', 'road', 'Gas ranges', 9, 990, CURRENT_DATE + 3 + TIME '10:00', CURRENT_DATE + 6 + TIME '10:00', 16200, 19000, 'pending', (SELECT id FROM "crm_customers" WHERE "companyId" = :company AND "customerName" = 'Campus Dining Co-op' LIMIT 1)::text, 'Campus Dining Co-op', (SELECT id FROM "logistics_carriers" WHERE "companyId" = :company AND "carrierCode" = 'CAR-DEMO-02' LIMIT 1)::text, 'Deccan Roadways', (SELECT id FROM "logistics_shipments" WHERE "companyId" = :company AND "shipmentNumber" = 'SHP-DEMO-0002' LIMIT 1)::text, now())
ON CONFLICT DO NOTHING;

INSERT INTO "logistics_freight_invoices"
  ("id", "companyId", "invoiceCode", "invoiceNumber", "invoiceDate", "dueDate", "invoiceType", "partyType", "partyName", "bookingId", "lrNumber", "baseFreight", "fuelSurcharge", "handlingCharges", "subtotal", "cgst", "sgst", "totalAmount", "amountPaid", "balanceDue", "status", "shipmentId", "shipmentNumber", "currency", "updatedAt")
VALUES
  ('b403e504-65fb-434f-8df6-81e6e0ee50fc', :company, 'FIN-DEMO-01', 'KCF/26/4471', CURRENT_DATE - 6 + TIME '10:00', CURRENT_DATE + 24 + TIME '10:00', 'carrier_invoice', 'carrier', 'Konkan Coastal Freight', 'f0c14b60-1cc4-406f-8465-cc43ca47bda3', 'LR-90871', 14500, 1740, 1500, 17740, 443.5, 443.5, 18627, 0, 18627, 'draft', (SELECT id FROM "logistics_shipments" WHERE "companyId" = :company AND "shipmentNumber" = 'SHP-DEMO-0001' LIMIT 1)::text, 'SHP-DEMO-0001', 'INR', now()),
  ('e3cfcd19-e5b7-4856-8db5-162942127a42', :company, 'FIN-DEMO-02', 'DRW/26/1180', CURRENT_DATE - 28 + TIME '10:00', CURRENT_DATE + 2 + TIME '10:00', 'carrier_invoice', 'carrier', 'Deccan Roadways', DEFAULT, 'LR-90544', 21000, 2520, 1800, 25320, 633, 633, 26586, 26586, 0, 'approved', (SELECT id FROM "logistics_shipments" WHERE "companyId" = :company AND "shipmentNumber" = 'SHP-DEMO-0002' LIMIT 1)::text, 'SHP-DEMO-0002', 'INR', now())
ON CONFLICT DO NOTHING;

INSERT INTO "logistics_freight_audits"
  ("id", "companyId", "auditCode", "auditDate", "invoiceId", "invoiceNumber", "auditType", "invoicedAmount", "auditedAmount", "varianceAmount", "variancePercentage", "varianceType", "status", "shipmentId", "shipmentNumber", "carrierId", "carrierName", "updatedAt", "resolution")
VALUES
  ('53c0219e-fdf2-4f68-8cf9-bcde5b6a07fd', :company, 'FAU-DEMO-01', CURRENT_DATE - 4 + TIME '10:00', 'b403e504-65fb-434f-8df6-81e6e0ee50fc', 'KCF/26/4471', 'rate_check', 18627, 17900, 727, 4.06, 'overcharge', 'pending', (SELECT id FROM "logistics_shipments" WHERE "companyId" = :company AND "shipmentNumber" = 'SHP-DEMO-0001' LIMIT 1)::text, 'SHP-DEMO-0001', (SELECT id FROM "logistics_carriers" WHERE "companyId" = :company AND "carrierCode" = 'CAR-DEMO-01' LIMIT 1)::text, 'Swiftline Cargo Pvt Ltd', now(), DEFAULT),
  ('aa023cdf-40bd-4d0b-82bf-0cf295ec0d5c', :company, 'FAU-DEMO-02', CURRENT_DATE - 20 + TIME '10:00', 'e3cfcd19-e5b7-4856-8db5-162942127a42', 'DRW/26/1180', 'weight_check', 26586, 26586, 0, 0, 'none', 'approved', (SELECT id FROM "logistics_shipments" WHERE "companyId" = :company AND "shipmentNumber" = 'SHP-DEMO-0002' LIMIT 1)::text, 'SHP-DEMO-0002', (SELECT id FROM "logistics_carriers" WHERE "companyId" = :company AND "carrierCode" = 'CAR-DEMO-02' LIMIT 1)::text, 'Deccan Roadways', now(), 'Matches the weighbridge slip')
ON CONFLICT DO NOTHING;

INSERT INTO "logistics_vehicle_maintenance"
  ("id", "companyId", "maintenanceCode", "vehicleId", "maintenanceType", "category", "description", "scheduledDate", "odometerReading", "serviceCenterName", "totalCost", "nextServiceDue", "status", "updatedAt", "actualDate", "laborCost", "partsCost")
VALUES
  ('75467403-662b-4bdc-8430-c68a513c1029', :company, 'VMT-DEMO-01', (SELECT id FROM "logistics_vehicles" WHERE "companyId" = :company AND "vehicleCode" = 'VT-VAN' LIMIT 1), 'preventive', 'Engine', 'Oil, filter and coolant change', CURRENT_DATE + 7 + TIME '10:00', 48200, 'MaintainPro Services', 4500, CURRENT_DATE + 187 + TIME '10:00', 'scheduled', now(), DEFAULT, DEFAULT, DEFAULT),
  ('6cb3ca10-a621-4587-803d-dbef10103ed6', :company, 'VMT-DEMO-02', (SELECT id FROM "logistics_vehicles" WHERE "companyId" = :company AND "vehicleCode" = 'VT-VAN' LIMIT 1), 'corrective', 'Brakes', 'Front brake pads replaced', CURRENT_DATE - 15 + TIME '10:00', 91350, 'MaintainPro Services', 8200, CURRENT_DATE + 165 + TIME '10:00', 'completed', now(), CURRENT_DATE - 15 + TIME '10:00', 1800, 6400),
  ('78019f81-e5ba-41c6-8a00-6e7f6530da6d', :company, 'VMT-DEMO-03', (SELECT id FROM "logistics_vehicles" WHERE "companyId" = :company AND "vehicleCode" = 'VT-VAN' LIMIT 1), 'preventive', 'Tyres', 'Rotation and alignment', CURRENT_DATE + 18 + TIME '10:00', 60110, 'Cauvery Tyre House', 2200, DEFAULT, 'scheduled', now(), DEFAULT, DEFAULT, DEFAULT)
ON CONFLICT DO NOTHING;

INSERT INTO "logistics_driver_assignments"
  ("id", "companyId", "assignmentCode", "assignmentType", "startDate", "endDate", "originLocation", "destinationLocation", "assignedByName", "status", "driverId", "vehicleId", "vehicleNumber", "updatedAt")
VALUES
  ('4ce89266-fa50-463b-8027-32b641db49f4', :company, 'DAS-DEMO-01', 'trip', CURRENT_DATE + 1 + TIME '10:00', CURRENT_DATE + 2 + TIME '10:00', 'Coimbatore', 'Bengaluru', 'Suresh Patel', 'assigned', (SELECT id FROM "logistics_drivers" WHERE "companyId" = :company AND "driverCode" = 'DRV-DEMO-0001' LIMIT 1), (SELECT id FROM "logistics_vehicles" WHERE "companyId" = :company AND "vehicleCode" = 'VT-VAN' LIMIT 1)::text, 'REF-VT-VAN', now()),
  ('2615643a-cd37-4e9c-8b16-ebbdf594c1cc', :company, 'DAS-DEMO-02', 'trip', CURRENT_DATE + TIME '10:00', CURRENT_DATE + TIME '10:00', 'Coimbatore', 'Kochi', 'Suresh Patel', 'assigned', (SELECT id FROM "logistics_drivers" WHERE "companyId" = :company AND "driverCode" = 'DRV-DEMO-0002' LIMIT 1), (SELECT id FROM "logistics_vehicles" WHERE "companyId" = :company AND "vehicleCode" = 'VT-TATA407' LIMIT 1)::text, 'REF-VT-TATA407', now()),
  ('02fc516f-4cf9-454c-85e4-346411fb107d', :company, 'DAS-DEMO-03', 'vehicle', CURRENT_DATE - 60 + TIME '10:00', CURRENT_DATE + 120 + TIME '10:00', DEFAULT, DEFAULT, 'Suresh Patel', 'assigned', (SELECT id FROM "logistics_drivers" WHERE "companyId" = :company AND "driverCode" = 'DRV-DEMO-0003' LIMIT 1), (SELECT id FROM "logistics_vehicles" WHERE "companyId" = :company AND "vehicleCode" = 'VT-14FT' LIMIT 1)::text, 'REF-VT-14FT', now())
ON CONFLICT DO NOTHING;

INSERT INTO "logistics_driver_compliance"
  ("id", "companyId", "complianceCode", "complianceType", "documentName", "documentNumber", "issueDate", "expiryDate", "issuingAuthority", "verificationStatus", "reminderDays", "driverId", "updatedAt")
VALUES
  ('48203c1b-3784-431e-803c-7abb138fc39b', :company, 'DCP-DEMO-01', 'license', 'Heavy Vehicle Licence', 'TN37 20150001122', CURRENT_DATE - 1300 + TIME '10:00', CURRENT_DATE + 520 + TIME '10:00', 'RTO Coimbatore', 'verified', 30, (SELECT id FROM "logistics_drivers" WHERE "companyId" = :company AND "driverCode" = 'DRV-DEMO-0001' LIMIT 1), now()),
  ('78203efa-9b3b-4a54-8264-334ff59eee4d', :company, 'DCP-DEMO-02', 'medical', 'Medical Fitness Certificate', 'MF-2217', CURRENT_DATE - 340 + TIME '10:00', CURRENT_DATE + 25 + TIME '10:00', 'City Clinic', 'verified', 30, (SELECT id FROM "logistics_drivers" WHERE "companyId" = :company AND "driverCode" = 'DRV-DEMO-0002' LIMIT 1), now()),
  ('51d65c8a-6884-4a8b-8c78-2bb6bebf1a55', :company, 'DCP-DEMO-03', 'training', 'Defensive Driving Certificate', 'DD-118', CURRENT_DATE - 90 + TIME '10:00', CURRENT_DATE + 640 + TIME '10:00', 'Road Safety Institute', 'pending', 30, (SELECT id FROM "logistics_drivers" WHERE "companyId" = :company AND "driverCode" = 'DRV-DEMO-0003' LIMIT 1), now())
ON CONFLICT DO NOTHING;

INSERT INTO "logistics_carrier_performance"
  ("id", "companyId", "performanceCode", "periodType", "periodStart", "periodEnd", "totalShipments", "onTimeDeliveries", "lateDeliveries", "damagedShipments", "lostShipments", "claimsRaised", "claimsSettled", "totalFreightCost", "avgTransitTime", "onTimePercentage", "damagePercentage", "overallScore", "rating", "carrierId", "updatedAt")
VALUES
  ('6cd7641f-8688-4c45-89f5-e02c3c1db30a', :company, 'CPF-DEMO-01', 'monthly', CURRENT_DATE - 51 + TIME '10:00', CURRENT_DATE - 22 + TIME '10:00', 42, 40, 2, 0, 0, 0, 0, 812000, 2.1, 95.2, 0, 94, 'excellent', (SELECT id FROM "logistics_carriers" WHERE "companyId" = :company AND "carrierCode" = 'CAR-DEMO-01' LIMIT 1)::text, now()),
  ('8dbe407d-5375-424d-8e9c-3ae21952f0b2', :company, 'CPF-DEMO-02', 'monthly', CURRENT_DATE - 51 + TIME '10:00', CURRENT_DATE - 22 + TIME '10:00', 35, 30, 5, 1, 0, 1, 1, 604000, 2.8, 85.7, 2.9, 81, 'good', (SELECT id FROM "logistics_carriers" WHERE "companyId" = :company AND "carrierCode" = 'CAR-DEMO-02' LIMIT 1)::text, now()),
  ('6208cea6-3cf8-4ea1-8c53-c60cdcdaf46b', :company, 'CPF-DEMO-03', 'monthly', CURRENT_DATE - 51 + TIME '10:00', CURRENT_DATE - 22 + TIME '10:00', 12, 9, 3, 1, 0, 1, 0, 498000, 11.4, 75, 8.3, 68, 'average', (SELECT id FROM "logistics_carriers" WHERE "companyId" = :company AND "carrierCode" = 'CAR-DEMO-03' LIMIT 1)::text, now())
ON CONFLICT DO NOTHING;

INSERT INTO "logistics_shipment_tracking"
  ("id", "companyId", "trackingCode", "shipmentId", "eventDateTime", "eventType", "eventStatus", "location", "city", "state", "description", "source", "updatedAt")
VALUES
  ('d01147c1-8c4b-4cc2-8bc1-f167dc4558e3', :company, 'TRK-DEMO-01', (SELECT id FROM "logistics_shipments" WHERE "companyId" = :company AND "shipmentNumber" = 'SHP-DEMO-0005' LIMIT 1), CURRENT_DATE - 2 + TIME '08:00', 'departure', 'in_transit', 'Coimbatore Works', 'Coimbatore', 'Tamil Nadu', 'Left the works after loading', 'manual', now()),
  ('d44a26d8-0e9e-4aee-8831-38552728ce70', :company, 'TRK-DEMO-02', (SELECT id FROM "logistics_shipments" WHERE "companyId" = :company AND "shipmentNumber" = 'SHP-DEMO-0005' LIMIT 1), CURRENT_DATE - 2 + TIME '15:00', 'checkpoint', 'in_transit', 'Hosur Toll', 'Hosur', 'Tamil Nadu', 'Crossed the toll plaza', 'gps', now()),
  ('a0c141ef-4a53-466d-8afe-266db8c23226', :company, 'TRK-DEMO-03', (SELECT id FROM "logistics_shipments" WHERE "companyId" = :company AND "shipmentNumber" = 'SHP-DEMO-0005' LIMIT 1), CURRENT_DATE - 1 + TIME '09:00', 'arrival', 'out_for_delivery', 'Peenya Hub', 'Bengaluru', 'Karnataka', 'Reached the hub, delivery planned today', 'manual', now())
ON CONFLICT DO NOTHING;

INSERT INTO "logistics_delivery_exceptions"
  ("id", "companyId", "exceptionCode", "shipmentId", "exceptionType", "severity", "exceptionDateTime", "location", "description", "affectedQuantity", "affectedValue", "reportedByName", "status", "updatedAt", "resolutionDetails")
VALUES
  ('c569b2a7-4056-4b3a-83f3-7ed2a33a12cf', :company, 'DEX-DEMO-01', (SELECT id FROM "logistics_shipments" WHERE "companyId" = :company AND "shipmentNumber" = 'SHP-DEMO-0005' LIMIT 1), 'delay', 'medium', CURRENT_DATE - 1 + TIME '12:00', 'Bengaluru', 'Delivery slot moved by the customer to the next day', 0, 0, 'Murugan Selvam', 'open', now(), DEFAULT),
  ('335b6f6e-bec1-4a78-80d6-0d6e57c77784', :company, 'DEX-DEMO-02', (SELECT id FROM "logistics_shipments" WHERE "companyId" = :company AND "shipmentNumber" = 'SHP-DEMO-0001' LIMIT 1), 'damage', 'high', CURRENT_DATE - 20 + TIME '16:00', 'Phoenix', 'One crate wet, control box replaced', 1, 18500, 'Karthik Raja', 'resolved', now(), 'Replacement sent by courier')
ON CONFLICT DO NOTHING;

INSERT INTO "logistics_gate_passes"
  ("id", "companyId", "gatePassCode", "gatePassNumber", "gatePassType", "gatePassDate", "partyType", "partyName", "purpose", "materialDescription", "totalItems", "totalValue", "requestedByName", "returnExpectedDate", "returnStatus", "status", "contactPerson", "contactPhone", "vehicleNumber", "vehicleType", "driverName", "driverPhone", "department", "updatedAt")
VALUES
  ('898907be-e9d8-400a-841b-d5231da7241c', :company, 'GPS-DEMO-01', 'GP/26/0711', 'returnable', CURRENT_DATE - 3 + TIME '10:00', 'vendor', 'MaintainPro Services', 'Repair', 'Welding set sent for repair', 1, 285000, 'Suresh Patel', CURRENT_DATE + 11 + TIME '10:00', 'pending', 'approved', 'Amelia Torres', '+1-212-555-0132', 'REF-VT-VAN', 'Van', 'Murugan Selvam', '+91-98430-10001', 'Management', now()),
  ('3a89b967-7327-4696-851f-aa31639feac6', :company, 'GPS-DEMO-02', 'GP/26/0712', 'non-returnable', CURRENT_DATE - 1 + TIME '10:00', 'customer', 'Harbour Grill Restaurants', 'Delivery', 'Spare door glass and gaskets', 3, 14200, 'Meera Nair', DEFAULT, DEFAULT, 'draft', 'Raj Patel', '+1-617-555-0155', 'REF-VT-TATA407', 'Truck', 'Karthik Raja', '+91-98430-10002', 'Finance & Accounts', now()),
  ('1c350b3d-dc02-4229-8614-920268729610', :company, 'GPS-DEMO-03', 'GP/26/0713', 'returnable', CURRENT_DATE + TIME '10:00', 'customer', 'Lakeside Resort & Spa', 'Demonstration', 'Demo combi oven', 1, 485000, 'Vikram Singh', CURRENT_DATE + 7 + TIME '10:00', 'pending', 'draft', 'Priya Shah', '+1-480-555-0214', 'REF-VT-14FT', 'Container', 'Abdul Rahman', '+91-98430-10003', 'Finance & Accounts', now())
ON CONFLICT DO NOTHING;

INSERT INTO "logistics_vehicle_positions"
  ("id", "companyId", "latitude", "longitude", "speed", "heading", "recordedAt", "vehicleId", "shipmentId")
VALUES
  ('4f1d4921-f5a0-4024-8259-2da547ffbc12', :company, 11.0168, 76.9558, 0, 0, CURRENT_DATE + 0 + TIME '07:00', (SELECT id FROM "logistics_vehicles" WHERE "companyId" = :company AND "vehicleCode" = 'VT-VAN' LIMIT 1)::text, (SELECT id FROM "logistics_shipments" WHERE "companyId" = :company AND "shipmentNumber" = 'SHP-DEMO-0001' LIMIT 1)::text),
  ('1d3fc681-ba7d-4618-89ce-4b0bdfb1c609', :company, 10.7867, 76.6548, 54, 210, CURRENT_DATE + 0 + TIME '09:00', (SELECT id FROM "logistics_vehicles" WHERE "companyId" = :company AND "vehicleCode" = 'VT-TATA407' LIMIT 1)::text, (SELECT id FROM "logistics_shipments" WHERE "companyId" = :company AND "shipmentNumber" = 'SHP-DEMO-0002' LIMIT 1)::text),
  ('4c6320f8-b1b5-4bd3-8339-716192e55b62', :company, 10.5276, 76.2144, 48, 200, CURRENT_DATE + 0 + TIME '10:00', (SELECT id FROM "logistics_vehicles" WHERE "companyId" = :company AND "vehicleCode" = 'VT-14FT' LIMIT 1)::text, (SELECT id FROM "logistics_shipments" WHERE "companyId" = :company AND "shipmentNumber" = 'SHP-DEMO-0003' LIMIT 1)::text)
ON CONFLICT DO NOTHING;

INSERT INTO "logistics_dock_doors"
  ("id", "companyId", "doorNo", "doorName", "type", "status", "currentVehicle", "carrier", "waitTime", "location")
VALUES
  ('6c82326a-58d6-4328-84c1-84b526073fb6', :company, to_char(CURRENT_DATE - 1, 'YYYY-MM-DD'), 'Finished goods dock', 'outbound', 'occupied', 'REF-VT-14FT', 'Deccan Roadways', 10, 'Bay 7'),
  ('1938730a-819a-4c98-80a4-b4dfc8e235ab', :company, to_char(CURRENT_DATE - 2, 'YYYY-MM-DD'), 'Spare parts dock', 'outbound', 'available', DEFAULT, DEFAULT, 0, 'Bay 8'),
  ('9c512188-f713-45e8-876e-0d3e41f6f7bf', :company, to_char(CURRENT_DATE - 3, 'YYYY-MM-DD'), 'Steel receiving dock', 'inbound', 'occupied', 'REF-VT-TRAILER', 'Westghat Carriers', 25, 'Bay 1'),
  ('7cd8cab5-03c7-4286-850f-09fd45a45c46', :company, to_char(CURRENT_DATE - 4, 'YYYY-MM-DD'), 'Flex dock', 'both', 'maintenance', DEFAULT, DEFAULT, 0, 'Bay 9')
ON CONFLICT DO NOTHING;

INSERT INTO "logistics_yard_vehicles"
  ("id", "companyId", "vehicleNo", "carrierName", "driverName", "driverPhone", "checkInTime", "parkingSpot", "vehicleType", "status", "appointmentNo", "dockAssigned", "waitTime", "sealNo")
VALUES
  ('274359c9-5c4e-4ba2-839b-c1e9cd09f0d4', :company, 'TN 37 DX 4410', 'Westghat Carriers', 'Ramesh Kadam', '+91-98220-51001', '08:10', 'P-04', 'trailer', 'checked-in', 'APT-771', to_char(CURRENT_DATE - 3, 'YYYY-MM-DD'), 25, 'SL-88120'),
  ('99268c61-95b7-4591-8190-5f6e0c21af04', :company, 'TN 37 BC 2207', 'Deccan Roadways', 'Yusuf Khan', '+91-98220-51002', '08:55', 'P-02', 'truck', 'at-dock', 'APT-772', to_char(CURRENT_DATE - 1, 'YYYY-MM-DD'), 10, 'SL-88121'),
  ('e8acec31-3a11-4bfb-86f4-ec583bad5e45', :company, 'KL 07 CA 9012', 'Malabar Reefer Lines', 'Biju Mathew', '+91-98220-51003', '09:20', 'P-06', 'truck', 'checked-in', 'APT-773', DEFAULT, 5, DEFAULT)
ON CONFLICT DO NOTHING;

INSERT INTO "logistics_cross_dock_operations"
  ("id", "companyId", "operationNo", "inboundShipment", "outboundShipment", "carrier", "dockDoor", "status", "priority", "itemCount", "dwellTime", "scheduledTime", "assignedTo", "notes")
VALUES
  ('5ada2868-6fc0-4330-8120-87f1fd702c7b', :company, 'XD-DEMO-01', 'INB-4471', 'SHP-DEMO-0006', 'Deccan Roadways', to_char(CURRENT_DATE - 4, 'YYYY-MM-DD'), 'receiving', 'high', 18, 35, '10:30', 'Suresh Patel', 'Direct transfer to the Bengaluru truck'),
  ('bdf8353f-50b8-4c52-8f7d-f8f391485708', :company, 'XD-DEMO-02', 'INB-4475', 'SHP-DEMO-0007', 'Swiftline Cargo Pvt Ltd', to_char(CURRENT_DATE - 2, 'YYYY-MM-DD'), 'staging', 'medium', 9, 60, '13:00', 'Suresh Patel', 'Labels to be changed')
ON CONFLICT DO NOTHING;

-- ============================================================================
-- PACKAGING
-- ============================================================================

INSERT INTO "packaging_materials"
  ("id", "companyId", "name", "category", "currentStock", "required", "unit", "status", "projectId")
VALUES
  ('94ed444f-cecb-461c-899b-356aabd3fed1', :company, 'Bubble Wrap Roll 1 m', 'Protection', 42, 30, 'rolls', 'Available', (SELECT id FROM "projects" WHERE "companyId" = :company AND "project_code" = 'PRJ-2026-0001' LIMIT 1)::text),
  ('714626d7-e716-4a83-8ab2-19d1c4ace7db', :company, 'Export Wooden Crate, Oven', 'Crating', 6, 10, 'nos', 'Low Stock', (SELECT id FROM "projects" WHERE "companyId" = :company AND "project_code" = 'PRJ-2026-0002' LIMIT 1)::text),
  ('f5b7081d-5c71-4845-8156-fa677187848a', :company, 'Corner Guards', 'Protection', 480, 200, 'nos', 'Available', (SELECT id FROM "projects" WHERE "companyId" = :company AND "project_code" = 'PRJ-2026-0006' LIMIT 1)::text),
  ('28b54cf1-cd3d-4531-8f73-4650b80323c2', :company, 'Stretch Film', 'Wrapping', 3, 12, 'rolls', 'Low Stock', (SELECT id FROM "projects" WHERE "companyId" = :company AND "project_code" = 'PRJ-2025-0089' LIMIT 1)::text)
ON CONFLICT DO NOTHING;

INSERT INTO "packaging_jobs"
  ("id", "companyId", "woNumber", "productName", "quantity", "status", "packingTeam", "startDate", "materialsUsed", "projectId")
VALUES
  ('8b50898e-b37c-4c6e-8d15-8648599b5a36', :company, 'WO-DEMO-0001', 'Combi Oven 10 Tray', 4, 'In Queue', 'Team A', CURRENT_DATE + 1, '[]', (SELECT id FROM "projects" WHERE "companyId" = :company AND "project_code" = 'PRJ-2026-0001' LIMIT 1)::text),
  ('b4cdbcb8-2096-49e6-830b-6fadb0b37240', :company, 'WO-DEMO-0002', 'Undercounter Chiller 250 L', 10, 'In Progress', 'Team B', CURRENT_DATE, '["Bubble Wrap Roll 1 m","Corner Guards"]', (SELECT id FROM "projects" WHERE "companyId" = :company AND "project_code" = 'PRJ-2026-0002' LIMIT 1)::text),
  ('78d5fa4f-1fe3-4d28-86f2-201da1994690', :company, 'WO-DEMO-0003', 'Four Burner Gas Range', 8, 'Completed', 'Team A', CURRENT_DATE - 3, '["Stretch Film","Corner Guards"]', (SELECT id FROM "projects" WHERE "companyId" = :company AND "project_code" = 'PRJ-2026-0006' LIMIT 1)::text)
ON CONFLICT DO NOTHING;

INSERT INTO "packaging_staging"
  ("id", "companyId", "woNumber", "productName", "quantity", "packingComplete", "status", "stagedDate", "deliveryAddress", "transportMethod", "projectId", "customerName")
VALUES
  ('ee39594a-22f0-4e8c-8dde-0903401634ea', :company, 'WO-DEMO-0003', 'Four Burner Gas Range', 8, true, 'Staging', CURRENT_DATE - 2, '220 Camelback Road, Phoenix', 'Own Vehicle', (SELECT id FROM "projects" WHERE "companyId" = :company AND "project_code" = 'PRJ-2026-0001' LIMIT 1)::text, 'Blue Fig Hotels Group'),
  ('2ff3df90-83fd-401e-84a5-eae36578be3a', :company, 'WO-DEMO-0002', 'Undercounter Chiller 250 L', 6, false, 'Staging', CURRENT_DATE, '145 Harbour Street, San Francisco', 'Own Vehicle', (SELECT id FROM "projects" WHERE "companyId" = :company AND "project_code" = 'PRJ-2026-0002' LIMIT 1)::text, 'Campus Dining Co-op')
ON CONFLICT DO NOTHING;

INSERT INTO "packaging_shipping_bills"
  ("id", "companyId", "billNumber", "destination", "items", "totalPackages", "totalWeight", "status", "projectId", "orderNumber", "customerName")
VALUES
  ('5f9a4892-4fcc-4553-8322-7ca34c6be10d', :company, 'SB-DEMO-01', 'San Francisco', '[{"description":"Undercounter Chiller 250 L","quantity":6}]', 6, '510 kg', 'Draft', (SELECT id FROM "projects" WHERE "companyId" = :company AND "project_code" = 'PRJ-2026-0001' LIMIT 1)::text, 'SO-DEMO-0001', 'Blue Fig Hotels Group'),
  ('372e4de1-1aed-4745-8bdf-67dda5b8e9cf', :company, 'SB-DEMO-02', 'Phoenix', '[{"description":"Four Burner Gas Range","quantity":8}]', 8, '880 kg', 'Draft', (SELECT id FROM "projects" WHERE "companyId" = :company AND "project_code" = 'PRJ-2026-0002' LIMIT 1)::text, 'SO-DEMO-0002', 'Campus Dining Co-op')
ON CONFLICT DO NOTHING;

-- ============================================================================
-- PROJECTS AND PROCUREMENT
-- ============================================================================

INSERT INTO "pm_drawing_verifications"
  ("id", "company_id", "drawing_id", "status", "notes", "verified_by", "project_id")
VALUES
  ('44a22175-2472-49c3-823a-00c882c144c5', :company, 'DRW-KIT-101', 'Verified', 'Sizes match the site survey', 'Priya Sharma', (SELECT id FROM "projects" WHERE "companyId" = :company AND "project_code" = 'PRJ-2026-0001' LIMIT 1)::text),
  ('b3886669-0ffa-425e-8aa2-7cc5315f6c5e', :company, 'DRW-KIT-102', 'Verified', 'Exhaust position confirmed', 'Vikram Singh', (SELECT id FROM "projects" WHERE "companyId" = :company AND "project_code" = 'PRJ-2026-0002' LIMIT 1)::text)
ON CONFLICT DO NOTHING;

INSERT INTO "pm_resource_allocations"
  ("id", "company_id", "resource_id", "resource_name", "role", "project_phase", "allocated_hours", "start_date", "end_date", "allocation", "project_id", "project_name", "hourly_rate")
VALUES
  ('f821cb19-4a4c-4263-8890-9b1b7e13690e', :company, 'EMP0004', 'Vikram Singh', 'Project Lead', 'Design', 120, to_char(CURRENT_DATE - 10, 'YYYY-MM-DD'), to_char(CURRENT_DATE + 35, 'YYYY-MM-DD'), 60, (SELECT id FROM "projects" WHERE "companyId" = :company AND "project_code" = 'PRJ-2026-0001' LIMIT 1)::text, 'Industrial Kitchen 2026', 950),
  ('5c6b6247-1961-4f70-8800-bfdd41055650', :company, 'EMP0002', 'Priya Sharma', 'Designer', 'Design', 80, to_char(CURRENT_DATE - 5, 'YYYY-MM-DD'), to_char(CURRENT_DATE + 25, 'YYYY-MM-DD'), 40, (SELECT id FROM "projects" WHERE "companyId" = :company AND "project_code" = 'PRJ-2026-0001' LIMIT 1)::text, 'Luxury Villa Fit-out', 800),
  ('0bb15f3f-3fa8-456d-8ea6-b1f380377f1c', :company, 'EMP0005', 'Suresh Patel', 'Installation Supervisor', 'Installation', 160, to_char(CURRENT_DATE + 15, 'YYYY-MM-DD'), to_char(CURRENT_DATE + 60, 'YYYY-MM-DD'), 80, (SELECT id FROM "projects" WHERE "companyId" = :company AND "project_code" = 'PRJ-2026-0001' LIMIT 1)::text, 'Automation Line Upgrade', 650)
ON CONFLICT DO NOTHING;

INSERT INTO "pm_schedule_tasks"
  ("id", "company_id", "name", "start_date", "end_date", "progress", "assignee", "phase", "status")
VALUES
  ('769ef6fa-25a8-4d1d-835a-648c6fa30c6c', :company, 'Site survey', to_char(CURRENT_DATE - 20, 'YYYY-MM-DD'), to_char(CURRENT_DATE - 16, 'YYYY-MM-DD'), 100, 'Vikram Singh', 'Design', 'Completed'),
  ('ed716745-cb6e-487a-87b8-dcd49f45caba', :company, 'Layout drawings', to_char(CURRENT_DATE - 15, 'YYYY-MM-DD'), to_char(CURRENT_DATE - 2, 'YYYY-MM-DD'), 80, 'Priya Sharma', 'Design', 'In Progress'),
  ('b4e8eaa0-c9f0-40a2-8aac-a91e666b314d', :company, 'Fabrication of worktops', to_char(CURRENT_DATE + 3, 'YYYY-MM-DD'), to_char(CURRENT_DATE + 21, 'YYYY-MM-DD'), 0, 'Suresh Patel', 'Production', 'Not Started'),
  ('363e71bb-4850-4976-8c98-f0792b0158c4', :company, 'Installation', to_char(CURRENT_DATE + 24, 'YYYY-MM-DD'), to_char(CURRENT_DATE + 38, 'YYYY-MM-DD'), 0, 'Suresh Patel', 'Installation', 'Not Started')
ON CONFLICT DO NOTHING;

INSERT INTO "pm_progress_kpis"
  ("id", "company_id", "project_key", "target_progress", "task_completion", "budget_variance", "updated_by")
VALUES
  ('472e59eb-9d65-4236-876a-30f9c2923d61', :company, 'PRJ-2026-0001', 70, 64, -2.5, 'Vikram Singh'),
  ('5338f819-e31a-4acb-832c-8906bc447222', :company, 'PRJ-2026-0002', 45, 48, 1.2, 'Priya Sharma')
ON CONFLICT DO NOTHING;

INSERT INTO "pm_technical_plans"
  ("id", "companyId", "shutterSpecs", "projectId")
VALUES
  ('7367bdae-52a1-4300-847c-be73dbb60ea0', :company, '[]', (SELECT id FROM "projects" WHERE "companyId" = :company AND "project_code" = 'PRJ-2026-0001' LIMIT 1)::text)
ON CONFLICT DO NOTHING;

INSERT INTO "pm_accessory_items"
  ("id", "companyId", "category", "name", "quantity", "unit", "notes", "projectId")
VALUES
  ('d3a50aaf-64f1-4bf0-80f9-1e8395ae0969', :company, 'Hardware', 'Soft Close Hinge 110', 48, 'nos', 'For wall and base cabinets', (SELECT id FROM "projects" WHERE "companyId" = :company AND "project_code" = 'PRJ-2026-0001' LIMIT 1)::text),
  ('b197c592-f6fa-4385-8023-9a0ab582ed83', :company, 'Drainage', 'Grease trap 40 L', 2, 'nos', 'One for each wash area', (SELECT id FROM "projects" WHERE "companyId" = :company AND "project_code" = 'PRJ-2026-0002' LIMIT 1)::text),
  ('b1dcd8dc-2a6f-4922-843c-d4eef8906048', :company, 'Electrical', 'Isolator 32 A', 6, 'nos', 'Next to each oven', (SELECT id FROM "projects" WHERE "companyId" = :company AND "project_code" = 'PRJ-2026-0006' LIMIT 1)::text)
ON CONFLICT DO NOTHING;

INSERT INTO "installation_tools"
  ("id", "companyId", "code", "name", "category", "condition", "status", "last_checked_at", "notes")
VALUES
  ('e3e8915d-556a-4343-8e72-531e38d39bad', :company, 'TL-DEMO-01', 'Rotary Hammer Drill', 'Power Tool', 'Good', 'available', CURRENT_DATE - 12 + TIME '10:00', 'SDS plus'),
  ('8e319ee0-79de-4268-87fd-e7799dae7ddc', :company, 'TL-DEMO-02', 'Laser Level', 'Measuring', 'Good', 'available', CURRENT_DATE - 20 + TIME '10:00', 'Calibrated this year'),
  ('ebb7814c-e125-4a24-8dbd-8617f8a76ff7', :company, 'TL-DEMO-03', 'Pipe Threading Set', 'Hand Tool', 'Fair', 'available', CURRENT_DATE - 33 + TIME '10:00', 'Dies need replacement soon')
ON CONFLICT DO NOTHING;

INSERT INTO "project_spare_requests"
  ("id", "companyId", "requestNumber", "quantity", "reason", "status", "requestedBy", "urgency", "projectId", "itemId", "partCode", "partName", "uom")
VALUES
  ('026834d2-7b9e-4fb4-8658-b327f83ab613', :company, 'PSR-DEMO-01', 4, 'Bearing noise at the conveyor', 'Pending Approval', 'Vikram Singh', 'High', (SELECT id FROM "projects" WHERE "companyId" = :company AND "project_code" = 'PRJ-2026-0001' LIMIT 1)::text, (SELECT id FROM "items" WHERE "companyId" = :company AND "itemCode" = 'FG-GBX-001' LIMIT 1)::text, 'FG-GBX-001', 'Precision Gearbox PG-50', 'PCS'),
  ('73b5babb-9010-4dd8-8d4f-c84f055e3388', :company, 'PSR-DEMO-02', 2, 'Seal leaking on the pump', 'Pending Approval', 'Suresh Patel', 'High', (SELECT id FROM "projects" WHERE "companyId" = :company AND "project_code" = 'PRJ-2026-0002' LIMIT 1)::text, (SELECT id FROM "items" WHERE "companyId" = :company AND "itemCode" = 'FG-MTR-001' LIMIT 1)::text, 'FG-MTR-001', 'Industrial Motor 5HP', 'PCS')
ON CONFLICT DO NOTHING;

INSERT INTO "production_variances"
  ("id", "companyId", "category", "product", "subCategory", "plannedValue", "actualValue", "variance", "variancePercent", "impactCost", "status", "reason", "action", "recordDate")
VALUES
  ('4c69546b-6409-4e57-8557-6fd400a631b1', :company, 'material', 'Combi Oven 10 Tray', 'Scrap', 312000, 326500, 14500, 4.65, 14500, 'unfavorable', 'Extra scrap on door blanks', 'Nest parts again', CURRENT_DATE - 12 + TIME '10:00'),
  ('1d846af4-d854-448c-83fe-5a0eaad21be1', :company, 'labor', 'Four Burner Gas Range', 'Hours', 18400, 17100, -1300, -7.07, -1300, 'favorable', 'New welding fixture', 'Use on all ranges', CURRENT_DATE - 9 + TIME '10:00'),
  ('01f91da1-e044-48c5-880f-aacb6db20919', :company, 'overhead', 'Undercounter Chiller 250 L', 'Power', 9200, 10100, 900, 9.78, 900, 'unfavorable', 'Test bench ran overnight', 'Add a timer', CURRENT_DATE - 5 + TIME '10:00')
ON CONFLICT DO NOTHING;

INSERT INTO "procurement_supplier_onboarding"
  ("id", "companyId", "applicationNumber", "companyName", "contactName", "email", "phone", "category", "gstNumber", "address", "priority", "assignedTo", "riskScore", "status", "documents", "history", "vendorId")
VALUES
  ('b832efa9-fd27-47a0-8e1f-25d552c2d82c', :company, 'SON-DEMO-01', 'Nilgiri Fasteners', 'Joseph Samuel', 'joseph@nilgirifast.example', '+91-423-555-0120', 'Components', '33AAFCN2211L1Z4', 'Coonoor Road, Mettupalayam', 'medium', 'Anita Desai', 22, 'submitted', '[]', '[]', (SELECT id FROM "vendors" WHERE "companyId" = :company AND "vendorCode" = 'VND-001' LIMIT 1)::text),
  ('43e2c755-3e5b-4531-88e6-51fc8f4b3f63', :company, 'SON-DEMO-02', 'Heatwave Elements', 'Rekha Menon', 'rekha@heatwave.example', '+91-80-5550-0177', 'Electrical', '29AAHCH7781Q1Z8', 'Peenya Phase 3, Bengaluru', 'high', 'Anita Desai', 35, 'submitted', '[]', '[]', (SELECT id FROM "vendors" WHERE "companyId" = :company AND "vendorCode" = 'VND-002' LIMIT 1)::text)
ON CONFLICT DO NOTHING;

INSERT INTO "procurement_supplier_collab_projects"
  ("id", "companyId", "projectNumber", "title", "description", "status", "priority", "startDate", "endDate", "progress", "targetSavings", "team", "history", "supplierId", "supplierName")
VALUES
  ('f7af7447-e83c-4673-81af-b2456c002fa0', :company, 'SCP-DEMO-01', 'Lighter crate design', 'Cut the crate weight by 15 percent', 'planning', 'medium', CURRENT_DATE - 10, CURRENT_DATE + 80, 15, 350000, '[]', '[]', (SELECT id FROM "vendors" WHERE "companyId" = :company AND "vendorCode" = 'VND-001' LIMIT 1)::text, 'Prime Steel Suppliers'),
  ('6006e53f-5a0b-4588-8ce5-3422f76ab991', :company, 'SCP-DEMO-02', 'Weekly steel call-off', 'Smaller lots with fixed prices', 'planning', 'high', CURRENT_DATE - 25, CURRENT_DATE + 65, 30, 620000, '[]', '[]', (SELECT id FROM "vendors" WHERE "companyId" = :company AND "vendorCode" = 'VND-002' LIMIT 1)::text, 'Industrial Components Ltd.')
ON CONFLICT DO NOTHING;

INSERT INTO "procurement_supplier_engagements"
  ("id", "companyId", "type", "subject", "scheduledDate", "status", "attendees", "agenda", "actionItems", "supplierId", "supplierName")
VALUES
  ('13199011-9f0b-48db-8ff4-765b8c870dae', :company, 'meeting', 'Quarterly business review', CURRENT_DATE + 8 + TIME '11:00', 'scheduled', '["Anita Desai","Vikram Singh"]', 'Delivery, quality and prices', '[]', (SELECT id FROM "vendors" WHERE "companyId" = :company AND "vendorCode" = 'VND-001' LIMIT 1)::text, 'Prime Steel Suppliers'),
  ('d1aa650b-5780-4c1f-8d6b-c871d39fa91f', :company, 'audit', 'Plant visit and process audit', CURRENT_DATE + 20 + TIME '10:00', 'scheduled', '["Suresh Patel"]', 'Weld shop and stores', '[]', (SELECT id FROM "vendors" WHERE "companyId" = :company AND "vendorCode" = 'VND-002' LIMIT 1)::text, 'Industrial Components Ltd.')
ON CONFLICT DO NOTHING;

INSERT INTO "warehouse_tasks"
  ("id", "companyId", "taskNumber", "taskType", "quantity", "remarks", "warehouseId", "toLocationId", "toLocationCode", "suggestedLocationId", "suggestedLocationCode", "itemId", "itemCode", "itemName", "uom")
VALUES
  ('aa47e01e-96bd-475b-83b1-ae4b0dfea741', :company, 'WT-DEMO-01', 'PUTAWAY', 40, 'Move from receiving to the rack', (SELECT id FROM "core_warehouses" WHERE "companyId" = :company AND "warehouseCode" = 'WH-MAIN' LIMIT 1)::text, (SELECT l.id FROM stock_locations l JOIN core_warehouses w ON w.id::text = l."warehouseId"::text WHERE w."companyId" = :company AND w."warehouseCode" = 'WH-MAIN' ORDER BY l."locationCode" OFFSET 1 LIMIT 1)::text, (SELECT l."locationCode" FROM stock_locations l JOIN core_warehouses w ON w.id::text = l."warehouseId"::text WHERE w."companyId" = :company AND w."warehouseCode" = 'WH-MAIN' ORDER BY l."locationCode" OFFSET 1 LIMIT 1)::text, (SELECT l.id FROM stock_locations l JOIN core_warehouses w ON w.id::text = l."warehouseId"::text WHERE w."companyId" = :company AND w."warehouseCode" = 'WH-MAIN' ORDER BY l."locationCode" OFFSET 1 LIMIT 1)::text, (SELECT l."locationCode" FROM stock_locations l JOIN core_warehouses w ON w.id::text = l."warehouseId"::text WHERE w."companyId" = :company AND w."warehouseCode" = 'WH-MAIN' ORDER BY l."locationCode" OFFSET 1 LIMIT 1)::text, (SELECT id FROM "items" WHERE "companyId" = :company AND "itemCode" = 'FG-GBX-001' LIMIT 1)::text, 'FG-GBX-001', 'Precision Gearbox PG-50', 'PCS'),
  ('a9ab9b2d-7828-4129-820b-a5736e4869b9', :company, 'WT-DEMO-02', 'PUTAWAY', 12, 'Keep with the fast moving parts', (SELECT id FROM "core_warehouses" WHERE "companyId" = :company AND "warehouseCode" = 'WH-MAIN' LIMIT 1)::text, (SELECT l.id FROM stock_locations l JOIN core_warehouses w ON w.id::text = l."warehouseId"::text WHERE w."companyId" = :company AND w."warehouseCode" = 'WH-MAIN' ORDER BY l."locationCode" OFFSET 2 LIMIT 1)::text, (SELECT l."locationCode" FROM stock_locations l JOIN core_warehouses w ON w.id::text = l."warehouseId"::text WHERE w."companyId" = :company AND w."warehouseCode" = 'WH-MAIN' ORDER BY l."locationCode" OFFSET 2 LIMIT 1)::text, (SELECT l.id FROM stock_locations l JOIN core_warehouses w ON w.id::text = l."warehouseId"::text WHERE w."companyId" = :company AND w."warehouseCode" = 'WH-MAIN' ORDER BY l."locationCode" OFFSET 2 LIMIT 1)::text, (SELECT l."locationCode" FROM stock_locations l JOIN core_warehouses w ON w.id::text = l."warehouseId"::text WHERE w."companyId" = :company AND w."warehouseCode" = 'WH-MAIN' ORDER BY l."locationCode" OFFSET 2 LIMIT 1)::text, (SELECT id FROM "items" WHERE "companyId" = :company AND "itemCode" = 'FG-MTR-001' LIMIT 1)::text, 'FG-MTR-001', 'Industrial Motor 5HP', 'PCS')
ON CONFLICT DO NOTHING;

-- ============================================================================
-- AFTER-SALES SERVICE
-- ============================================================================

INSERT INTO "service_types"
  ("id", "companyId", "serviceTypeCode", "serviceTypeName", "category", "description", "slaResponseHours", "slaResolutionHours", "defaultPriority", "skillsRequired", "partsRequired", "estimatedDuration", "baseCharge", "laborRate", "warrantyApplicable", "contractApplicable", "updatedAt")
VALUES
  ('9efa3181-2023-4fba-8ac4-972b683f609f', :company, 'DM-ST-BRK', 'Breakdown Repair', 'repair', 'Equipment has stopped or is unsafe', 4, 24, 'high', ARRAY['Refrigeration', 'Electrical']::text[], true, 180, 1500, 650, true, true, now()),
  ('cf83d088-1a70-4aee-8085-625e92803829', :company, 'DM-ST-PM', 'Preventive Maintenance', 'maintenance', 'Planned visit with a checklist', 48, 120, 'medium', ARRAY['General service']::text[], false, 120, 1200, 500, false, true, now()),
  ('d9842f2b-dfce-427f-8127-1ec9303238e3', :company, 'DM-ST-INS', 'Installation', 'installation', 'Positioning, connection and test run', 24, 72, 'medium', ARRAY['Gas fitting', 'Plumbing']::text[], false, 480, 5000, 700, false, false, now()),
  ('9f47f572-5697-4a50-8d3b-e33ec67a6658', :company, 'DM-ST-CAL', 'Temperature Calibration', 'calibration', 'Calibration with certificate', 48, 120, 'low', ARRAY['Calibration']::text[], false, 90, 2500, 600, false, true, now())
ON CONFLICT DO NOTHING;

INSERT INTO "warranty_types"
  ("id", "companyId", "warrantyTypeCode", "warrantyTypeName", "description", "durationMonths", "coverageType", "maxClaimsAllowed", "maxClaimAmount", "transferable", "extendable", "exclusions", "termsAndConditions", "updatedAt")
VALUES
  ('a66db9b7-bd13-49d3-8330-57078759c307', :company, 'DM-WT-STD', 'Standard Warranty', 'Parts and labour for the first year', 12, 'comprehensive', 5, 150000, false, true, ARRAY['Glass', 'Gaskets', 'Lamps']::text[], 'Valid with the purchase invoice', now()),
  ('5adbe3bb-8bf5-42d6-8455-e8d974f286d9', :company, 'DM-WT-EXT', 'Extended Warranty', 'Second and third year cover', 24, 'parts_only', 4, 100000, true, true, ARRAY['Consumables']::text[], 'To be bought within the first year', now()),
  ('983bb235-d5a2-4140-81c6-360231a51e0c', :company, 'DM-WT-CMP', 'Compressor Warranty', 'Compressor only', 60, 'component', 1, 40000, true, false, ARRAY['Gas charging']::text[], 'Needs yearly service records', now())
ON CONFLICT DO NOTHING;

INSERT INTO "sla_configurations"
  ("id", "companyId", "slaCode", "slaName", "description", "priority", "responseTimeHours", "resolutionTimeHours", "isDefault")
VALUES
  ('78688032-eb2d-4b4b-8300-ba986b2e865d', :company, 'DM-SLA-CR', 'Critical breakdown', 'Kitchen cannot operate', 'critical', 2, 12, false),
  ('85efa3d9-ffa5-49ba-8009-2225fcaffd10', :company, 'DM-SLA-HI', 'High priority', 'One main appliance is down', 'high', 4, 24, false),
  ('31712e69-9758-4926-82cb-7774cec03b31', :company, 'DM-SLA-ST', 'Standard', 'All other calls', 'medium', 8, 48, true)
ON CONFLICT DO NOTHING;

INSERT INTO "service_spare_parts"
  ("id", "companyId", "partCode", "partNumber", "partName", "description", "category", "compatibleProducts", "unitPrice", "costPrice", "marginPercent", "stockQuantity", "reservedQuantity", "availableQuantity", "reorderLevel", "reorderQuantity", "unit", "preferredVendor", "leadTimeDays", "isCritical", "updatedAt")
VALUES
  ('0ec91255-a8c6-4d00-8802-e0a6e3743951', :company, 'DM-SP-01', 'GSK-CO10', 'Door Gasket, 10 tray oven', 'Silicone, food grade', 'Gaskets', ARRAY['Combi Oven 10 Tray']::text[], 3200, 1850, 42, 24, 2, 22, 10, 20, 'nos', 'Industrial Components Ltd.', 7, true, now()),
  ('853a53d1-83d5-44a6-8ba7-7f02770e23f6', :company, 'DM-SP-02', 'HTR-9KW', 'Heating Element 9 kW', 'Incoloy sheath', 'Heating', ARRAY['Combi Oven 10 Tray']::text[], 7800, 4900, 37, 8, 1, 7, 6, 10, 'nos', 'ElectroTech Supplies', 14, true, now()),
  ('bd797828-1d7c-442e-85ed-2274addcc7e9', :company, 'DM-SP-03', 'CMP-R290', 'Compressor R290 1/3 HP', 'For undercounter chillers', 'Refrigeration', ARRAY['Undercounter Chiller 250 L']::text[], 11200, 7600, 32, 5, 0, 5, 4, 6, 'nos', 'ElectroTech Supplies', 21, true, now()),
  ('7869b1a6-c673-4dc4-8c56-6e97c5606439', :company, 'DM-SP-04', 'THM-K', 'Thermocouple Type K', 'Core probe with cable', 'Sensors', ARRAY['Combi Oven 10 Tray']::text[], 950, 420, 56, 60, 4, 56, 20, 40, 'nos', 'ElectroTech Supplies', 5, false, now())
ON CONFLICT DO NOTHING;

INSERT INTO "technicians"
  ("id", "companyId", "technicianCode", "technicianName", "email", "phone", "skills", "certifications", "productExpertise", "experienceYears", "baseLocation", "serviceAreas", "isAvailable", "totalJobsCompleted", "averageRating", "firstTimeFixRate", "vehicleNumber", "joiningDate", "maxJobsPerDay", "employeeId")
VALUES
  ('56f50422-cb3d-4fc8-8ef1-7110a12cdf9c', :company, 'TEC-DEMO-01', 'Arun Prakash', 'arun.p@example.com', '+91-98450-22001', ARRAY['Refrigeration', 'Electrical']::text[], ARRAY['R290 handling']::text[], ARRAY['Chillers', 'Blast chillers']::text[], 8, 'Coimbatore', ARRAY['Coimbatore', 'Tiruppur']::text[], true, 412, 4.7, 88, 'TN 37 S 1101', CURRENT_DATE - 1500 + TIME '10:00', 4, (SELECT id FROM "hr_employees" WHERE "companyId" = :company AND "employeeCode" = 'EMP0002' LIMIT 1)::text),
  ('afa4d053-6890-43c6-80d0-7affda1416ef', :company, 'TEC-DEMO-02', 'Deepa Menon', 'deepa.m@example.com', '+91-98450-22002', ARRAY['Gas fitting', 'Combi ovens']::text[], ARRAY['Commercial gas safety']::text[], ARRAY['Ranges', 'Combi ovens']::text[], 6, 'Kochi', ARRAY['Kochi', 'Thrissur']::text[], true, 298, 4.8, 91, 'KL 07 S 2202', CURRENT_DATE - 980 + TIME '10:00', 4, (SELECT id FROM "hr_employees" WHERE "companyId" = :company AND "employeeCode" = 'EMP0003' LIMIT 1)::text),
  ('045c6f14-5a5b-4340-83d9-71269f14e2a2', :company, 'TEC-DEMO-03', 'Imran Sheikh', 'imran.s@example.com', '+91-98450-22003', ARRAY['Dishwashers', 'Plumbing']::text[], ARRAY['Water treatment']::text[], ARRAY['Dishwashers']::text[], 5, 'Bengaluru', ARRAY['Bengaluru', 'Mysuru']::text[], false, 231, 4.4, 82, 'KA 05 S 3303', CURRENT_DATE - 760 + TIME '10:00', 4, (SELECT id FROM "hr_employees" WHERE "companyId" = :company AND "employeeCode" = 'EMP0004' LIMIT 1)::text),
  ('5422b20b-c269-4611-8ed9-e9e7338fafdf', :company, 'TEC-DEMO-04', 'Lakshmi Iyer', 'lakshmi.i@example.com', '+91-98450-22004', ARRAY['Exhaust systems', 'Electrical']::text[], ARRAY['Working at height']::text[], ARRAY['Hoods', 'Fans']::text[], 4, 'Chennai', ARRAY['Chennai']::text[], true, 176, 4.6, 85, 'TN 09 S 4404', CURRENT_DATE - 540 + TIME '10:00', 5, (SELECT id FROM "hr_employees" WHERE "companyId" = :company AND "employeeCode" = 'EMP0005' LIMIT 1)::text)
ON CONFLICT DO NOTHING;

INSERT INTO "service_contracts"
  ("id", "companyId", "contractCode", "contractNumber", "contractType", "billingAddress", "startDate", "endDate", "durationMonths", "coverageType", "visitsIncluded", "visitsUsed", "responseTimeHours", "resolutionTimeHours", "contractValue", "taxAmount", "totalAmount", "paymentTerms", "billingFrequency", "status", "inclusions", "exclusions", "autoRenewal", "renewalReminder", "customerId", "customerName", "customerContact", "customerEmail", "customerPhone")
VALUES
  ('8df56df4-1da8-4955-81e5-cc916a2dc5bb', :company, 'SCT-DEMO-01', 'AMC/26/0101', 'AMC', '500 Seventh Avenue, New York', CURRENT_DATE - 120 + TIME '10:00', CURRENT_DATE + 245 + TIME '10:00', 12, 'comprehensive', 4, 1, 4, 24, 360000, 64800, 424800, 'Net 30', 'quarterly', 'active', ARRAY['Labour', 'Spare parts']::text[], ARRAY['Glass', 'Lamps']::text[], true, 45, (SELECT id FROM "crm_customers" WHERE "companyId" = :company AND "customerName" = 'Blue Fig Hotels Group' LIMIT 1)::text, 'Blue Fig Hotels Group', 'Amelia Torres', 'amelia@bluefighotels.com', '+1-212-555-0132'),
  ('9a8e7a36-ec65-4959-8e4a-1b17b16e9be7', :company, 'SCT-DEMO-02', 'AMC/26/0102', 'AMC', '77 Campus Road, Boston', CURRENT_DATE - 330 + TIME '10:00', CURRENT_DATE + 35 + TIME '10:00', 12, 'labour_only', 4, 3, 8, 48, 180000, 32400, 212400, 'Net 30', 'yearly', 'active', ARRAY['Labour', 'Checklist']::text[], ARRAY['Spare parts']::text[], false, 45, (SELECT id FROM "crm_customers" WHERE "companyId" = :company AND "customerName" = 'Campus Dining Co-op' LIMIT 1)::text, 'Campus Dining Co-op', 'Raj Patel', 'raj@campusdining.edu', '+1-617-555-0155'),
  ('45268347-c25c-4e2e-8a24-a685d3015c5e', :company, 'SCT-DEMO-03', 'CMC/26/0103', 'CMC', '220 Camelback Road, Phoenix', CURRENT_DATE + 10 + TIME '10:00', CURRENT_DATE + 375 + TIME '10:00', 12, 'comprehensive', 6, 0, 4, 24, 540000, 97200, 637200, 'Net 45', 'monthly', 'draft', ARRAY['Labour', 'Spare parts', 'Gas']::text[], ARRAY['Misuse']::text[], false, 60, (SELECT id FROM "crm_customers" WHERE "companyId" = :company AND "customerName" = 'Golden Spoon Franchises' LIMIT 1)::text, 'Golden Spoon Franchises', 'Priya Shah', 'priya@goldenspoon.com', '+1-480-555-0214')
ON CONFLICT DO NOTHING;

INSERT INTO "contract_renewals"
  ("id", "companyId", "renewalCode", "contractId", "originalContractNumber", "renewalNumber", "previousStartDate", "previousEndDate", "previousValue", "newStartDate", "newEndDate", "newValue", "priceIncrease", "termsChanged", "changesDescription", "updatedAt")
VALUES
  ('f30b6c5c-ecee-4584-84b0-4ed5f5d61548', :company, 'RNW-DEMO-01', '9a8e7a36-ec65-4959-8e4a-1b17b16e9be7', 'AMC/26/0102', 1, CURRENT_DATE - 330 + TIME '10:00', CURRENT_DATE + 35 + TIME '10:00', 180000, CURRENT_DATE + 36 + TIME '10:00', CURRENT_DATE + 401 + TIME '10:00', 194400, 8, true, 'One extra visit added', now())
ON CONFLICT DO NOTHING;

INSERT INTO "equipment_registry"
  ("id", "companyId", "equipmentCode", "serialNumber", "category", "model", "manufacturer", "productName", "installationAddress", "city", "state", "purchaseDate", "installationDate", "warrantyStartDate", "warrantyEndDate", "warrantyTypeName", "contractId", "contractNumber", "operatingHours", "lastServiceDate", "nextServiceDue", "productId", "productCode", "customerId", "customerName", "customerContact", "customerEmail", "customerPhone", "country", "siteContactPerson", "siteContactPhone", "salesOrderId", "updatedAt")
VALUES
  ('5d6feafe-4d73-4ca9-8b2a-ef4c80da73cb', :company, 'EQP-DEMO-01', 'CO10-26-0114', 'Combi Ovens', 'CO-10E', 'KitchenCraft Pro', 'Combi Oven 10 Tray', '500 Seventh Avenue', 'New York', 'NY', CURRENT_DATE - 200 + TIME '10:00', CURRENT_DATE - 190 + TIME '10:00', CURRENT_DATE - 190 + TIME '10:00', CURRENT_DATE + 175 + TIME '10:00', 'Standard Warranty', '8df56df4-1da8-4955-81e5-cc916a2dc5bb', 'AMC/26/0101', 1840, CURRENT_DATE - 40 + TIME '10:00', CURRENT_DATE + 50 + TIME '10:00', (SELECT id FROM "items" WHERE "companyId" = :company AND "itemCode" = 'FG-GBX-001' LIMIT 1)::text, 'FG-GBX-001', (SELECT id FROM "crm_customers" WHERE "companyId" = :company AND "customerName" = 'Blue Fig Hotels Group' LIMIT 1)::text, 'Blue Fig Hotels Group', 'Amelia Torres', 'amelia@bluefighotels.com', '+1-212-555-0132', 'India', 'Amelia Torres', '+1-212-555-0132', (SELECT id FROM "sales_orders" WHERE "companyId" = :company AND "orderNumber" = 'SO-DEMO-0001' LIMIT 1)::text, now()),
  ('702572e6-9bda-4b55-8746-d619e7f5da92', :company, 'EQP-DEMO-02', 'UC25-25-0876', 'Refrigeration', 'UC-250', 'FrostLine', 'Undercounter Chiller 250 L', '77 Campus Road', 'Boston', 'MA', CURRENT_DATE - 420 + TIME '10:00', CURRENT_DATE - 410 + TIME '10:00', CURRENT_DATE - 410 + TIME '10:00', CURRENT_DATE - 45 + TIME '10:00', 'Standard Warranty', '9a8e7a36-ec65-4959-8e4a-1b17b16e9be7', 'AMC/26/0102', 9800, CURRENT_DATE - 75 + TIME '10:00', CURRENT_DATE + 15 + TIME '10:00', (SELECT id FROM "items" WHERE "companyId" = :company AND "itemCode" = 'FG-MTR-001' LIMIT 1)::text, 'FG-MTR-001', (SELECT id FROM "crm_customers" WHERE "companyId" = :company AND "customerName" = 'Campus Dining Co-op' LIMIT 1)::text, 'Campus Dining Co-op', 'Raj Patel', 'raj@campusdining.edu', '+1-617-555-0155', 'India', 'Raj Patel', '+1-617-555-0155', (SELECT id FROM "sales_orders" WHERE "companyId" = :company AND "orderNumber" = 'SO-DEMO-0002' LIMIT 1)::text, now()),
  ('0708eba2-f3c4-4330-881e-02cdb1cbb5a9', :company, 'EQP-DEMO-03', 'DW60-26-0051', 'Dishwashing', 'DW-60H', 'AquaRinse', 'Hood Type Dishwasher', '220 Camelback Road', 'Phoenix', 'AZ', CURRENT_DATE - 150 + TIME '10:00', CURRENT_DATE - 140 + TIME '10:00', CURRENT_DATE - 140 + TIME '10:00', CURRENT_DATE + 225 + TIME '10:00', 'Standard Warranty', DEFAULT, DEFAULT, 1120, CURRENT_DATE - 50 + TIME '10:00', CURRENT_DATE + 40 + TIME '10:00', (SELECT id FROM "items" WHERE "companyId" = :company AND "itemCode" = 'SP-BRG-001' LIMIT 1)::text, 'SP-BRG-001', (SELECT id FROM "crm_customers" WHERE "companyId" = :company AND "customerName" = 'Golden Spoon Franchises' LIMIT 1)::text, 'Golden Spoon Franchises', 'Priya Shah', 'priya@goldenspoon.com', '+1-480-555-0214', 'India', 'Priya Shah', '+1-480-555-0214', (SELECT id FROM "sales_orders" WHERE "companyId" = :company AND "orderNumber" = 'SO-DEMO-0003' LIMIT 1)::text, now()),
  ('a211db06-3c39-47ca-80c4-79b458a6b797', :company, 'EQP-DEMO-04', 'GR4B-26-0230', 'Cooking', 'GR-4B', 'FlameMaster', 'Four Burner Gas Range', '145 Harbour Street', 'San Francisco', 'CA', CURRENT_DATE - 95 + TIME '10:00', CURRENT_DATE - 90 + TIME '10:00', CURRENT_DATE - 90 + TIME '10:00', CURRENT_DATE + 275 + TIME '10:00', 'Standard Warranty', DEFAULT, DEFAULT, 640, DEFAULT, CURRENT_DATE + 90 + TIME '10:00', (SELECT id FROM "items" WHERE "companyId" = :company AND "itemCode" = 'SP-BLT-001' LIMIT 1)::text, 'SP-BLT-001', (SELECT id FROM "crm_customers" WHERE "companyId" = :company AND "customerName" = 'Harbour Grill Restaurants' LIMIT 1)::text, 'Harbour Grill Restaurants', 'Marcus Lee', 'marcus@harbourgrill.com', '+1-415-555-0110', 'India', 'Marcus Lee', '+1-415-555-0110', (SELECT id FROM "sales_orders" WHERE "companyId" = :company AND "orderNumber" = 'SO-DEMO-0004' LIMIT 1)::text, now())
ON CONFLICT DO NOTHING;

INSERT INTO "service_requests"
  ("id", "companyId", "requestCode", "requestNumber", "requestDate", "requestType", "equipmentId", "serialNumber", "productName", "issueCategory", "issueDescription", "priority", "slaResponseDue", "slaResolutionDue", "status", "assignedTechnicianId", "assignedTechnician", "source", "serviceAddress", "scheduledDate", "isBillable", "warrantyApplicable", "contractApplicable", "customerId", "customerName", "customerContact", "customerEmail", "customerPhone")
VALUES
  ('825d3a91-6b87-4352-8a81-0ac02c269ce8', :company, 'SRQ-DEMO-01', 'SR/26/0451', CURRENT_DATE - 1 + TIME '09:00', 'breakdown', '5d6feafe-4d73-4ca9-8b2a-ef4c80da73cb', 'CO10-26-0114', 'Combi Oven 10 Tray', 'Heating', 'Oven stops at 120 degrees and shows E12', 'high', CURRENT_DATE - 1 + TIME '13:00', CURRENT_DATE + 0 + TIME '09:00', 'assigned', 'afa4d053-6890-43c6-80d0-7affda1416ef', 'Deepa Menon', 'phone', '500 Seventh Avenue, New York', CURRENT_DATE + 1 + TIME '10:00', false, true, true, (SELECT id FROM "crm_customers" WHERE "companyId" = :company AND "customerName" = 'Blue Fig Hotels Group' LIMIT 1)::text, 'Blue Fig Hotels Group', 'Amelia Torres', 'amelia@bluefighotels.com', '+1-212-555-0132'),
  ('9cdf7eac-54be-4670-84dc-783168e1e957', :company, 'SRQ-DEMO-02', 'SR/26/0452', CURRENT_DATE + 0 + TIME '08:00', 'breakdown', '702572e6-9bda-4b55-8746-d619e7f5da92', 'UC25-25-0876', 'Undercounter Chiller 250 L', 'Cooling', 'Temperature stays at 12 degrees', 'high', CURRENT_DATE + 0 + TIME '12:00', CURRENT_DATE + 1 + TIME '08:00', 'open', DEFAULT, DEFAULT, 'email', '77 Campus Road, Boston', DEFAULT, true, false, true, (SELECT id FROM "crm_customers" WHERE "companyId" = :company AND "customerName" = 'Campus Dining Co-op' LIMIT 1)::text, 'Campus Dining Co-op', 'Raj Patel', 'raj@campusdining.edu', '+1-617-555-0155'),
  ('8b42e172-f5f0-4f0b-8db2-9801a40eae7b', :company, 'SRQ-DEMO-03', 'SR/26/0453', CURRENT_DATE - 6 + TIME '10:00', 'maintenance', '0708eba2-f3c4-4330-881e-02cdb1cbb5a9', 'DW60-26-0051', 'Hood Type Dishwasher', 'Service', 'Quarterly service visit', 'medium', CURRENT_DATE - 6 + TIME '18:00', CURRENT_DATE - 4 + TIME '10:00', 'in_progress', '045c6f14-5a5b-4340-83d9-71269f14e2a2', 'Imran Sheikh', 'portal', '220 Camelback Road, Phoenix', CURRENT_DATE + 0 + TIME '11:00', false, false, false, (SELECT id FROM "crm_customers" WHERE "companyId" = :company AND "customerName" = 'Golden Spoon Franchises' LIMIT 1)::text, 'Golden Spoon Franchises', 'Priya Shah', 'priya@goldenspoon.com', '+1-480-555-0214'),
  ('466fbe3c-0c25-42ff-8918-6f9033354a5a', :company, 'SRQ-DEMO-04', 'SR/26/0454', CURRENT_DATE - 12 + TIME '15:00', 'repair', 'a211db06-3c39-47ca-80c4-79b458a6b797', 'GR4B-26-0230', 'Four Burner Gas Range', 'Burner', 'One burner flame is yellow', 'low', CURRENT_DATE - 12 + TIME '23:00', CURRENT_DATE - 10 + TIME '15:00', 'open', DEFAULT, DEFAULT, 'phone', '145 Harbour Street, San Francisco', DEFAULT, false, true, false, (SELECT id FROM "crm_customers" WHERE "companyId" = :company AND "customerName" = 'Harbour Grill Restaurants' LIMIT 1)::text, 'Harbour Grill Restaurants', 'Marcus Lee', 'marcus@harbourgrill.com', '+1-415-555-0110')
ON CONFLICT DO NOTHING;

INSERT INTO "service_request_history"
  ("id", "companyId", "serviceRequestId", "action", "newStatus", "notes", "performedBy", "performedAt", "previousStatus")
VALUES
  ('68ee96ef-bd71-43d3-84bc-b72ebaf00c36', :company, '825d3a91-6b87-4352-8a81-0ac02c269ce8', 'created', 'open', 'Logged from the phone call', 'Meera Nair', CURRENT_DATE - 1 + TIME '09:00', DEFAULT),
  ('b7c5217d-9f26-40f7-8397-7de35d01def2', :company, '825d3a91-6b87-4352-8a81-0ac02c269ce8', 'assigned', 'assigned', 'Deepa has the element in the van', 'Suresh Patel', CURRENT_DATE - 1 + TIME '10:00', 'open'),
  ('e381faac-3564-4dc1-8a36-3da67d39803a', :company, '8b42e172-f5f0-4f0b-8db2-9801a40eae7b', 'created', 'open', 'From the customer portal', 'Portal', CURRENT_DATE - 6 + TIME '10:00', DEFAULT),
  ('7733cbcb-5a76-43a4-833f-080fe8ce131b', :company, '8b42e172-f5f0-4f0b-8db2-9801a40eae7b', 'status_changed', 'in_progress', 'Work started on site', 'Imran Sheikh', CURRENT_DATE + 0 + TIME '11:00', 'assigned')
ON CONFLICT DO NOTHING;

INSERT INTO "field_service_jobs"
  ("id", "companyId", "jobCode", "jobNumber", "jobType", "serviceRequestId", "serviceAddress", "city", "state", "scheduledDate", "scheduledTimeSlot", "estimatedDuration", "priority", "status", "workDescription", "technicianId", "technicianName", "isBillable", "customerId", "customerName", "customerContact", "customerPhone", "siteContactPerson", "siteContactPhone", "productName", "technicianContact")
VALUES
  ('cb1fa5b9-19b6-4ae2-800e-b24a1d6c1011', :company, 'FSJ-DEMO-01', 'JOB/26/0801', 'breakdown', '825d3a91-6b87-4352-8a81-0ac02c269ce8', '500 Seventh Avenue', 'New York', 'NY', CURRENT_DATE + 1 + TIME '10:00', '10:00-12:00', 180, 'high', 'scheduled', 'Check the element and the limit switch', 'afa4d053-6890-43c6-80d0-7affda1416ef', 'Deepa Menon', false, (SELECT id FROM "crm_customers" WHERE "companyId" = :company AND "customerName" = 'Blue Fig Hotels Group' LIMIT 1)::text, 'Blue Fig Hotels Group', 'Amelia Torres', '+1-212-555-0132', 'Amelia Torres', '+1-212-555-0132', 'Precision Gearbox PG-50', '+91-98450-22001'),
  ('87de7e23-a608-4431-8099-d2c83c072970', :company, 'FSJ-DEMO-02', 'JOB/26/0802', 'maintenance', '8b42e172-f5f0-4f0b-8db2-9801a40eae7b', '220 Camelback Road', 'Phoenix', 'AZ', CURRENT_DATE + 0 + TIME '11:00', '10:00-12:00', 120, 'medium', 'scheduled', 'Quarterly checklist and descaling', '045c6f14-5a5b-4340-83d9-71269f14e2a2', 'Imran Sheikh', false, (SELECT id FROM "crm_customers" WHERE "companyId" = :company AND "customerName" = 'Campus Dining Co-op' LIMIT 1)::text, 'Campus Dining Co-op', 'Raj Patel', '+1-617-555-0155', 'Raj Patel', '+1-617-555-0155', 'Industrial Motor 5HP', '+91-98450-22002'),
  ('81e2910d-5bf3-4466-84fb-9c2ebd4ca82d', :company, 'FSJ-DEMO-03', 'JOB/26/0803', 'inspection', '8b42e172-f5f0-4f0b-8db2-9801a40eae7b', '77 Campus Road', 'Boston', 'MA', CURRENT_DATE + 3 + TIME '14:00', '14:00-16:00', 90, 'low', 'scheduled', 'Gas pressure and leak test', '56f50422-cb3d-4fc8-8ef1-7110a12cdf9c', 'Arun Prakash', true, (SELECT id FROM "crm_customers" WHERE "companyId" = :company AND "customerName" = 'Golden Spoon Franchises' LIMIT 1)::text, 'Golden Spoon Franchises', 'Priya Shah', '+1-480-555-0214', 'Priya Shah', '+1-480-555-0214', 'Ball Bearing 6205', '+91-98450-22003')
ON CONFLICT DO NOTHING;

INSERT INTO "field_schedules"
  ("id", "companyId", "scheduleDate", "timeSlot", "startTime", "endTime", "maxJobs", "scheduledJobs", "serviceArea", "zone", "updatedAt")
VALUES
  ('61ffaa09-3e31-4e2f-8047-8659d6e76d30', :company, CURRENT_DATE + 1 + TIME '10:00', 'Morning', CURRENT_DATE + 1 + TIME '09:00', CURRENT_DATE + 1 + TIME '13:00', 6, 2, 'Coimbatore', 'South', now()),
  ('90bbdb8a-2ae0-452b-8268-0d6296d6ced0', :company, CURRENT_DATE + 1 + TIME '10:00', 'Afternoon', CURRENT_DATE + 1 + TIME '14:00', CURRENT_DATE + 1 + TIME '18:00', 6, 1, 'Kochi', 'South', now()),
  ('df168f8c-6a0a-43aa-8cfa-3e7b80a09dc6', :company, CURRENT_DATE + 3 + TIME '10:00', 'Afternoon', CURRENT_DATE + 3 + TIME '14:00', CURRENT_DATE + 3 + TIME '18:00', 4, 1, 'Bengaluru', 'South', now())
ON CONFLICT DO NOTHING;

INSERT INTO "field_schedule_assignments"
  ("id", "companyId", "scheduleId", "technicianId", "plannedStartTime", "plannedEndTime", "estimatedTravelTime", "sequence", "updatedAt")
VALUES
  ('a586bd2f-a0fd-44fe-8d5b-7fbbb73ec415', :company, '61ffaa09-3e31-4e2f-8047-8659d6e76d30', 'afa4d053-6890-43c6-80d0-7affda1416ef', CURRENT_DATE + 1 + TIME '10:00', CURRENT_DATE + 1 + TIME '12:00', 35, 1, now()),
  ('8311023b-3707-43c8-8953-19dfa2e81548', :company, '90bbdb8a-2ae0-452b-8268-0d6296d6ced0', '56f50422-cb3d-4fc8-8ef1-7110a12cdf9c', CURRENT_DATE + 1 + TIME '14:00', CURRENT_DATE + 1 + TIME '16:00', 20, 1, now()),
  ('e7dde0ac-1f80-430f-8aaa-6a87575589f4', :company, 'df168f8c-6a0a-43aa-8cfa-3e7b80a09dc6', '045c6f14-5a5b-4340-83d9-71269f14e2a2', CURRENT_DATE + 3 + TIME '14:00', CURRENT_DATE + 3 + TIME '16:00', 25, 1, now())
ON CONFLICT DO NOTHING;

INSERT INTO "warranty_registrations"
  ("id", "companyId", "warrantyCode", "warrantyNumber", "equipmentId", "serialNumber", "productName", "purchaseDate", "warrantyTypeName", "warrantyStartDate", "warrantyEndDate", "durationMonths", "coverageType", "maxClaimsAllowed", "claimsUsed", "maxClaimAmount", "registrationDate", "registeredBy", "productId", "productCode", "customerId", "customerName", "customerContact", "customerEmail", "customerPhone")
VALUES
  ('2954aef5-9425-4631-823d-b72d3142ebd0', :company, 'WRG-DEMO-01', 'WR/26/0301', '5d6feafe-4d73-4ca9-8b2a-ef4c80da73cb', 'CO10-26-0114', 'Combi Oven 10 Tray', CURRENT_DATE - 200 + TIME '10:00', 'Standard Warranty', CURRENT_DATE - 190 + TIME '10:00', CURRENT_DATE + 175 + TIME '10:00', 12, 'comprehensive', 5, 1, 150000, CURRENT_DATE - 189 + TIME '10:00', 'Meera Nair', (SELECT id FROM "items" WHERE "companyId" = :company AND "itemCode" = 'FG-GBX-001' LIMIT 1)::text, 'FG-GBX-001', (SELECT id FROM "crm_customers" WHERE "companyId" = :company AND "customerName" = 'Blue Fig Hotels Group' LIMIT 1)::text, 'Blue Fig Hotels Group', 'Amelia Torres', 'amelia@bluefighotels.com', '+1-212-555-0132'),
  ('97f68236-6b5c-4223-87c1-75f84361ff6d', :company, 'WRG-DEMO-02', 'WR/26/0302', '0708eba2-f3c4-4330-881e-02cdb1cbb5a9', 'DW60-26-0051', 'Hood Type Dishwasher', CURRENT_DATE - 150 + TIME '10:00', 'Standard Warranty', CURRENT_DATE - 140 + TIME '10:00', CURRENT_DATE + 225 + TIME '10:00', 12, 'comprehensive', 5, 0, 150000, CURRENT_DATE - 139 + TIME '10:00', 'Meera Nair', (SELECT id FROM "items" WHERE "companyId" = :company AND "itemCode" = 'FG-MTR-001' LIMIT 1)::text, 'FG-MTR-001', (SELECT id FROM "crm_customers" WHERE "companyId" = :company AND "customerName" = 'Campus Dining Co-op' LIMIT 1)::text, 'Campus Dining Co-op', 'Raj Patel', 'raj@campusdining.edu', '+1-617-555-0155'),
  ('a75f9fb3-11e1-40af-8817-3bff2e6a2873', :company, 'WRG-DEMO-03', 'WR/26/0303', 'a211db06-3c39-47ca-80c4-79b458a6b797', 'GR4B-26-0230', 'Four Burner Gas Range', CURRENT_DATE - 95 + TIME '10:00', 'Standard Warranty', CURRENT_DATE - 90 + TIME '10:00', CURRENT_DATE + 275 + TIME '10:00', 12, 'comprehensive', 5, 0, 100000, CURRENT_DATE - 88 + TIME '10:00', 'Suresh Patel', (SELECT id FROM "items" WHERE "companyId" = :company AND "itemCode" = 'SP-BRG-001' LIMIT 1)::text, 'SP-BRG-001', (SELECT id FROM "crm_customers" WHERE "companyId" = :company AND "customerName" = 'Golden Spoon Franchises' LIMIT 1)::text, 'Golden Spoon Franchises', 'Priya Shah', 'priya@goldenspoon.com', '+1-480-555-0214')
ON CONFLICT DO NOTHING;

INSERT INTO "warranty_claims"
  ("id", "companyId", "claimCode", "claimNumber", "claimDate", "warrantyId", "warrantyNumber", "serialNumber", "productName", "issueDescription", "defectType", "partsCost", "laborCost", "totalClaimValue", "status", "submittedAt", "customerId", "customerName", "customerContact")
VALUES
  ('b8cc5290-a275-4f45-85a4-b4f6c61df3d1', :company, 'WCL-DEMO-01', 'WC/26/0061', CURRENT_DATE - 1 + TIME '10:00', '2954aef5-9425-4631-823d-b72d3142ebd0', 'WR/26/0301', 'CO10-26-0114', 'Combi Oven 10 Tray', 'Heating element failed within warranty', 'component_failure', 7800, 1300, 9100, 'submitted', CURRENT_DATE - 1 + TIME '10:00', (SELECT id FROM "crm_customers" WHERE "companyId" = :company AND "customerName" = 'Blue Fig Hotels Group' LIMIT 1)::text, 'Blue Fig Hotels Group', 'Amelia Torres'),
  ('45f3b693-e3fa-4920-87a7-cc7425e96f19', :company, 'WCL-DEMO-02', 'WC/26/0062', CURRENT_DATE - 11 + TIME '10:00', 'a75f9fb3-11e1-40af-8817-3bff2e6a2873', 'WR/26/0303', 'GR4B-26-0230', 'Four Burner Gas Range', 'Burner valve sticking', 'manufacturing_defect', 1450, 650, 2100, 'submitted', CURRENT_DATE - 11 + TIME '10:00', (SELECT id FROM "crm_customers" WHERE "companyId" = :company AND "customerName" = 'Campus Dining Co-op' LIMIT 1)::text, 'Campus Dining Co-op', 'Raj Patel')
ON CONFLICT DO NOTHING;

INSERT INTO "service_invoices"
  ("id", "companyId", "invoiceCode", "invoiceNumber", "invoiceDate", "dueDate", "invoiceType", "contractId", "items", "laborCharges", "partsCharges", "travelCharges", "subtotal", "taxableAmount", "cgst", "sgst", "totalTax", "totalAmount", "grandTotal", "balanceDue", "taxRate", "billingAddress", "customerId", "customerName")
VALUES
  ('9145f527-9bdd-4f30-8749-c1c0625b5f2b', :company, 'SIN-DEMO-01', 'SI/26/0211', CURRENT_DATE - 20 + TIME '10:00', CURRENT_DATE + 10 + TIME '10:00', 'contract', '8df56df4-1da8-4955-81e5-cc916a2dc5bb', '[{"description":"Quarterly AMC charge","quantity":1,"unitPrice":90000,"amount":90000}]', 90000, 0, 0, 90000, 90000, 8100, 8100, 16200, 106200, 106200, 106200, 18, '500 Seventh Avenue, New York', (SELECT id FROM "crm_customers" WHERE "companyId" = :company AND "customerName" = 'Blue Fig Hotels Group' LIMIT 1)::text, 'Blue Fig Hotels Group'),
  ('765c7448-5d38-4e94-8fb5-d17307d30d05', :company, 'SIN-DEMO-02', 'SI/26/0212', CURRENT_DATE - 7 + TIME '10:00', CURRENT_DATE + 23 + TIME '10:00', 'service', '9a8e7a36-ec65-4959-8e4a-1b17b16e9be7', '[{"description":"Compressor R290 1/3 HP","quantity":1,"unitPrice":11200,"amount":11200},{"description":"Labour","quantity":3,"unitPrice":650,"amount":1950}]', 1950, 11200, 500, 13650, 13650, 1228.5, 1228.5, 2457, 16107, 16107, 16107, 18, '77 Campus Road, Boston', (SELECT id FROM "crm_customers" WHERE "companyId" = :company AND "customerName" = 'Campus Dining Co-op' LIMIT 1)::text, 'Campus Dining Co-op')
ON CONFLICT DO NOTHING;

INSERT INTO "service_payments"
  ("id", "companyId", "paymentCode", "paymentNumber", "paymentDate", "invoiceId", "invoiceNumber", "paymentMode", "amount", "referenceNumber", "bankName", "customerId", "customerName", "currency", "updatedAt")
VALUES
  ('54c6beab-09a3-4b02-8983-e2b8468b7621', :company, 'SPY-DEMO-01', 'SP/26/0131', CURRENT_DATE - 2 + TIME '10:00', '9145f527-9bdd-4f30-8749-c1c0625b5f2b', 'SI/26/0211', 'bank_transfer', 50000, 'NEFT-88120114', 'HDFC Bank', (SELECT id FROM "crm_customers" WHERE "companyId" = :company AND "customerName" = 'Blue Fig Hotels Group' LIMIT 1)::text, 'Blue Fig Hotels Group', 'INR', now())
ON CONFLICT DO NOTHING;

INSERT INTO "installations"
  ("id", "companyId", "installationCode", "installationNumber", "installationAddress", "city", "state", "equipmentItems", "totalItems", "requestedDate", "scheduledDate", "scheduledTimeSlot", "estimatedDuration", "leadTechnicianId", "leadTechnician", "status", "salesOrderId", "salesOrderNumber", "customerId", "customerName", "customerContact", "customerEmail", "customerPhone", "siteContactPerson", "siteContactPhone")
VALUES
  ('eff71711-7c70-4842-880e-e10a6752ed77', :company, 'INS-DEMO-01', 'IN/26/0071', '145 Harbour Street', 'San Francisco', 'CA', '[{"productName":"Combi Oven 10 Tray","quantity":2},{"productName":"Ventilation Hood 3 m","quantity":1}]', 3, CURRENT_DATE + 5 + TIME '10:00', CURRENT_DATE + 8 + TIME '09:00', '10:00-12:00', 960, 'afa4d053-6890-43c6-80d0-7affda1416ef', 'Deepa Menon', 'pending', (SELECT id FROM "sales_orders" WHERE "companyId" = :company AND "orderNumber" = 'SO-DEMO-0001' LIMIT 1)::text, 'SO-DEMO-0001', (SELECT id FROM "crm_customers" WHERE "companyId" = :company AND "customerName" = 'Blue Fig Hotels Group' LIMIT 1)::text, 'Blue Fig Hotels Group', 'Amelia Torres', 'amelia@bluefighotels.com', '+1-212-555-0132', 'Amelia Torres', '+1-212-555-0132'),
  ('9c4f115f-5beb-4ec7-8062-3c94e276c109', :company, 'INS-DEMO-02', 'IN/26/0072', '220 Camelback Road', 'Phoenix', 'AZ', '[{"productName":"Four Burner Gas Range","quantity":4}]', 4, CURRENT_DATE + 12 + TIME '10:00', DEFAULT, DEFAULT, 480, DEFAULT, DEFAULT, 'pending', (SELECT id FROM "sales_orders" WHERE "companyId" = :company AND "orderNumber" = 'SO-DEMO-0002' LIMIT 1)::text, 'SO-DEMO-0002', (SELECT id FROM "crm_customers" WHERE "companyId" = :company AND "customerName" = 'Campus Dining Co-op' LIMIT 1)::text, 'Campus Dining Co-op', 'Raj Patel', 'raj@campusdining.edu', '+1-617-555-0155', 'Raj Patel', '+1-617-555-0155')
ON CONFLICT DO NOTHING;

INSERT INTO "parts_requisitions"
  ("id", "companyId", "requisitionCode", "requisitionNumber", "requisitionDate", "serviceRequestId", "technicianId", "technicianName", "requestType", "priority", "requiredDate", "items", "totalItems", "estimatedValue", "updatedAt")
VALUES
  ('469d98d4-d5af-4fd6-8bb7-d106c5fbbced', :company, 'PRQ-DEMO-01', 'PRQ/26/0091', CURRENT_DATE - 1 + TIME '10:00', '825d3a91-6b87-4352-8a81-0ac02c269ce8', 'afa4d053-6890-43c6-80d0-7affda1416ef', 'Deepa Menon', 'breakdown', 'high', CURRENT_DATE + 1 + TIME '10:00', '[{"partCode":"DM-SP-02","partName":"Heating Element 9 kW","quantity":1,"unitPrice":7800}]', 1, 7800, now()),
  ('1928c82f-6ed7-4086-884e-e7d3d740ca75', :company, 'PRQ-DEMO-02', 'PRQ/26/0092', CURRENT_DATE + TIME '10:00', '9cdf7eac-54be-4670-84dc-783168e1e957', '56f50422-cb3d-4fc8-8ef1-7110a12cdf9c', 'Arun Prakash', 'breakdown', 'high', CURRENT_DATE + 1 + TIME '10:00', '[{"partCode":"DM-SP-03","partName":"Compressor R290 1/3 HP","quantity":1,"unitPrice":11200}]', 1, 11200, now())
ON CONFLICT DO NOTHING;

INSERT INTO "parts_consumption"
  ("id", "companyId", "consumptionCode", "consumptionDate", "serviceRequestId", "technicianId", "technicianName", "partId", "partCode", "partName", "quantity", "unit", "unitPrice", "totalValue", "isWarrantyClaim", "customerId", "customerName", "updatedAt")
VALUES
  ('45549fa4-b4d7-42a2-857b-52416061ba05', :company, 'PCN-DEMO-01', CURRENT_DATE - 9 + TIME '10:00', '8b42e172-f5f0-4f0b-8db2-9801a40eae7b', '045c6f14-5a5b-4340-83d9-71269f14e2a2', 'Imran Sheikh', '0ec91255-a8c6-4d00-8802-e0a6e3743951', 'DM-SP-01', 'Door Gasket, 10 tray oven', 1, 'nos', 3200, 3200, false, (SELECT id FROM "crm_customers" WHERE "companyId" = :company AND "customerName" = 'Blue Fig Hotels Group' LIMIT 1)::text, 'Blue Fig Hotels Group', now()),
  ('dc933cb0-337e-49ab-8e35-ff54ccac20e4', :company, 'PCN-DEMO-02', CURRENT_DATE - 9 + TIME '10:00', '8b42e172-f5f0-4f0b-8db2-9801a40eae7b', '045c6f14-5a5b-4340-83d9-71269f14e2a2', 'Imran Sheikh', '7869b1a6-c673-4dc4-8c56-6e97c5606439', 'DM-SP-04', 'Thermocouple Type K', 2, 'nos', 950, 1900, false, (SELECT id FROM "crm_customers" WHERE "companyId" = :company AND "customerName" = 'Campus Dining Co-op' LIMIT 1)::text, 'Campus Dining Co-op', now())
ON CONFLICT DO NOTHING;

INSERT INTO "parts_returns"
  ("id", "companyId", "returnCode", "returnNumber", "returnDate", "consumptionId", "technicianId", "technicianName", "partId", "partCode", "partName", "quantity", "unit", "returnValue", "returnReason", "conditionOnReturn", "updatedAt")
VALUES
  ('afd099e8-9d44-4fa5-85e1-46a9ff0dd1aa', :company, 'PRT-DEMO-01', 'PRT/26/0021', CURRENT_DATE - 8 + TIME '10:00', 'dc933cb0-337e-49ab-8e35-ff54ccac20e4', '045c6f14-5a5b-4340-83d9-71269f14e2a2', 'Imran Sheikh', '7869b1a6-c673-4dc4-8c56-6e97c5606439', 'DM-SP-04', 'Thermocouple Type K', 1, 'nos', 950, 'Not used on site', 'good', now())
ON CONFLICT DO NOTHING;

INSERT INTO "knowledge_articles"
  ("id", "companyId", "articleCode", "title", "slug", "category", "summary", "content", "tags", "visibleToCustomers", "visibleToTechnicians", "viewCount", "helpfulCount", "status", "publishedAt", "author", "updatedAt")
VALUES
  ('e4859b5b-2833-49a9-8c5e-702f4012c04d', :company, 'KNA-DEMO-01', 'E12 on combi ovens', 'e12-on-combi-ovens', 'Troubleshooting', 'Steam generator overheating', 'E12 means the steam generator went over its limit. Check the water supply, descale the generator and test the limit switch for continuity.', ARRAY['oven', 'E12']::text[], false, true, 87, 29, 'published', CURRENT_DATE - 50 + TIME '10:00', 'Deepa Menon', now()),
  ('5e0f9fcc-fca9-4d42-82f1-04364486e2ca', :company, 'KNA-DEMO-02', 'Cleaning the chiller condenser', 'cleaning-the-chiller-condenser', 'Maintenance', 'Monthly cleaning', 'Switch off the unit, remove the front grille and brush the fins from top to bottom. Vacuum the dust and refit the grille.', ARRAY['chiller']::text[], true, true, 142, 55, 'published', CURRENT_DATE - 35 + TIME '10:00', 'Arun Prakash', now())
ON CONFLICT DO NOTHING;

INSERT INTO "troubleshooting_guides"
  ("id", "companyId", "guideCode", "title", "problemDescription", "symptoms", "errorCodes", "productCategories", "diagnosticSteps", "solutionSteps", "toolsRequired", "estimatedTime", "skillLevel", "usageCount", "successRate", "author", "updatedAt")
VALUES
  ('3dc33e4b-3c89-46ad-84a2-4b34d91daea5', :company, 'TSG-DEMO-01', 'Chiller does not cool', 'Cabinet stays warm although the light is on', ARRAY['Warm cabinet', 'Compressor hums']::text[], ARRAY['E03']::text[], ARRAY['Refrigeration']::text[], '["Check the condenser fan","Measure the compressor current","Look for ice on the evaporator"]', '["Clean the condenser","Replace the start relay","Defrost and test the door seal"]', ARRAY['Multimeter', 'Brush']::text[], 60, 'intermediate', 34, 86, 'Arun Prakash', now()),
  ('959d88a8-5288-4d51-842c-c99556353937', :company, 'TSG-DEMO-02', 'Dishwasher leaves spots', 'Glasses show white spots after the rinse', ARRAY['White spots', 'Cloudy glass']::text[], DEFAULT, ARRAY['Dishwashing']::text[], '["Check the salt level","Measure the rinse temperature"]', '["Fill salt and run a softener cycle","Set the rinse aid to level 4"]', ARRAY['Thermometer']::text[], 30, 'basic', 21, 92, 'Imran Sheikh', now())
ON CONFLICT DO NOTHING;

INSERT INTO "product_manuals"
  ("id", "companyId", "manualCode", "title", "manualType", "productCode", "productName", "productModel", "fileUrl", "fileName", "fileType", "releaseDate", "language", "keywords", "isPublic", "downloadCount", "productId", "updatedAt")
VALUES
  ('f1dd3a70-c007-4b22-81fd-c85b9ae9d05e', :company, 'MAN-DEMO-01', 'Combi Oven 10 Tray user manual', 'user_manual', 'DM-ITM-001', 'Combi Oven 10 Tray', 'CO-10E', 'https://example.com/manuals/co-10e-user.pdf', 'co-10e-user.pdf', 'pdf', CURRENT_DATE - 300 + TIME '10:00', 'English', ARRAY['oven', 'steam']::text[], true, 64, (SELECT id FROM "items" WHERE "companyId" = :company AND "itemCode" = 'FG-GBX-001' LIMIT 1)::text, now()),
  ('5055f207-dfc2-4c0d-8d6d-2d1082c7a898', :company, 'MAN-DEMO-02', 'Undercounter Chiller service manual', 'service_manual', 'DM-ITM-003', 'Undercounter Chiller 250 L', 'UC-250', 'https://example.com/manuals/uc-250-service.pdf', 'uc-250-service.pdf', 'pdf', CURRENT_DATE - 260 + TIME '10:00', 'English', ARRAY['chiller', 'R290']::text[], false, 38, (SELECT id FROM "items" WHERE "companyId" = :company AND "itemCode" = 'FG-MTR-001' LIMIT 1)::text, now())
ON CONFLICT DO NOTHING;

INSERT INTO "service_faqs"
  ("id", "companyId", "faqCode", "question", "answer", "category", "viewCount", "helpfulCount", "displayOrder", "updatedAt")
VALUES
  ('f5526785-598e-4d90-890c-d87c8247b0e9', :company, 'FAQ-DEMO-01', 'How often should the oven be descaled?', 'Once a month, or when the display asks for it.', 'Maintenance', 188, 71, 1, now()),
  ('95b98825-2aad-4491-8d7b-60cb3c66ae9f', :company, 'FAQ-DEMO-02', 'Is the door gasket covered by the warranty?', 'Gaskets are wear parts and are covered for 90 days.', 'Warranty', 95, 31, 2, now()),
  ('4b08e57b-8822-4d25-8c68-26274c225cab', :company, 'FAQ-DEMO-03', 'How do I book a service visit?', 'Open the portal, choose the equipment and pick a time slot.', 'Service', 143, 52, 3, now())
ON CONFLICT DO NOTHING;

INSERT INTO "service_ratings"
  ("id", "companyId", "ratingCode", "ratingDate", "technicianId", "technicianName", "overallRating", "technicalSkill", "professionalism", "timeliness", "communication", "cleanliness", "npsScore", "npsCategory", "feedback", "wouldRecommend", "customerId", "customerName", "updatedAt")
VALUES
  ('4e153c58-2bdf-474b-87ef-06fbc8d30068', :company, 'RTG-DEMO-01', CURRENT_DATE - 14 + TIME '10:00', 'afa4d053-6890-43c6-80d0-7affda1416ef', 'Deepa Menon', 5, 5, 5, 4, 5, 5, 10, 'promoter', 'Fixed the oven before the lunch service', true, (SELECT id FROM "crm_customers" WHERE "companyId" = :company AND "customerName" = 'Blue Fig Hotels Group' LIMIT 1)::text, 'Blue Fig Hotels Group', now()),
  ('3b690f5b-d4ed-4848-80d8-c3b82bdeafec', :company, 'RTG-DEMO-02', CURRENT_DATE - 22 + TIME '10:00', '56f50422-cb3d-4fc8-8ef1-7110a12cdf9c', 'Arun Prakash', 4, 5, 4, 3, 4, 4, 8, 'passive', 'Good work, arrived a little late', true, (SELECT id FROM "crm_customers" WHERE "companyId" = :company AND "customerName" = 'Campus Dining Co-op' LIMIT 1)::text, 'Campus Dining Co-op', now()),
  ('bc22cb09-3293-4017-8dd0-8b35a528fc37', :company, 'RTG-DEMO-03', CURRENT_DATE - 30 + TIME '10:00', '045c6f14-5a5b-4340-83d9-71269f14e2a2', 'Imran Sheikh', 3, 4, 3, 2, 3, 3, 6, 'detractor', 'Had to come twice for one part', false, (SELECT id FROM "crm_customers" WHERE "companyId" = :company AND "customerName" = 'Golden Spoon Franchises' LIMIT 1)::text, 'Golden Spoon Franchises', now())
ON CONFLICT DO NOTHING;

INSERT INTO "customer_complaints"
  ("id", "companyId", "complaintCode", "complaintNumber", "complaintDate", "category", "subject", "description", "priority", "severity", "assignedTo", "status", "source", "customerId", "customerName", "customerContact", "customerEmail", "customerPhone", "technicianId", "updatedAt")
VALUES
  ('a73e535d-a063-411d-84f5-4686b54b216a', :company, 'CMP-DEMO-01', 'CC/26/0031', CURRENT_DATE - 4 + TIME '10:00', 'service_delay', 'Technician arrived a day late', 'The visit was planned for Monday but took place on Tuesday', 'high', 'major', 'Meera Nair', 'open', 'phone', (SELECT id FROM "crm_customers" WHERE "companyId" = :company AND "customerName" = 'Blue Fig Hotels Group' LIMIT 1)::text, 'Blue Fig Hotels Group', 'Amelia Torres', 'amelia@bluefighotels.com', '+1-212-555-0132', '56f50422-cb3d-4fc8-8ef1-7110a12cdf9c', now()),
  ('ab38bdcd-915b-40a0-8105-532a09d6d307', :company, 'CMP-DEMO-02', 'CC/26/0032', CURRENT_DATE - 10 + TIME '10:00', 'product_quality', 'Scratches on the worktop', 'Two scratches near the sink after unpacking', 'medium', 'minor', 'Vikram Singh', 'open', 'email', (SELECT id FROM "crm_customers" WHERE "companyId" = :company AND "customerName" = 'Campus Dining Co-op' LIMIT 1)::text, 'Campus Dining Co-op', 'Raj Patel', 'raj@campusdining.edu', '+1-617-555-0155', 'afa4d053-6890-43c6-80d0-7affda1416ef', now())
ON CONFLICT DO NOTHING;

INSERT INTO "feedback_surveys"
  ("id", "companyId", "surveyCode", "surveyName", "description", "surveyType", "questions", "triggerEvent", "autoSend", "totalSent", "totalResponses", "responseRate", "updatedAt")
VALUES
  ('295c2945-da80-4d66-83a0-826357c919b7', :company, 'SVY-DEMO-01', 'After the service visit', 'Three short questions', 'csat', '[{"id":"q1","question":"How happy are you with the visit?","type":"rating"},{"id":"q2","question":"Was the work area left clean?","type":"text"}]', 'job_completed', false, 64, 41, 64.1, now()),
  ('7aed68f0-71ba-4377-811c-2f87ab3a8742', :company, 'SVY-DEMO-02', 'Yearly customer survey', 'Would you recommend us?', 'nps', '[{"id":"q1","question":"How likely are you to recommend us?","type":"rating"}]', 'manual', false, 120, 52, 43.3, now())
ON CONFLICT DO NOTHING;

INSERT INTO "survey_responses"
  ("id", "companyId", "responseCode", "surveyId", "responses", "overallRating", "npsScore", "comments", "responseDate", "customerId", "customerName", "customerEmail", "technicianId", "updatedAt")
VALUES
  ('75355e7c-8665-41bc-856a-e03ee688ba9d', :company, 'SVR-DEMO-01', '295c2945-da80-4d66-83a0-826357c919b7', '{"q1":5,"q2":"Yes, very clean"}', 5, 10, 'Quick and tidy', CURRENT_DATE - 13 + TIME '10:00', (SELECT id FROM "crm_customers" WHERE "companyId" = :company AND "customerName" = 'Blue Fig Hotels Group' LIMIT 1)::text, 'Blue Fig Hotels Group', 'amelia@bluefighotels.com', '56f50422-cb3d-4fc8-8ef1-7110a12cdf9c', now()),
  ('9369cb7a-edd1-4372-8072-c826ea0ca7f4', :company, 'SVR-DEMO-02', '295c2945-da80-4d66-83a0-826357c919b7', '{"q1":4,"q2":"Yes"}', 4, 8, 'Please call before arriving', CURRENT_DATE - 21 + TIME '10:00', (SELECT id FROM "crm_customers" WHERE "companyId" = :company AND "customerName" = 'Campus Dining Co-op' LIMIT 1)::text, 'Campus Dining Co-op', 'raj@campusdining.edu', 'afa4d053-6890-43c6-80d0-7affda1416ef', now()),
  ('892466fa-2d3e-4e0f-8fc0-a7df541946c9', :company, 'SVR-DEMO-03', '7aed68f0-71ba-4377-811c-2f87ab3a8742', '{"q1":9}', 5, 9, 'Reliable equipment', CURRENT_DATE - 40 + TIME '10:00', (SELECT id FROM "crm_customers" WHERE "companyId" = :company AND "customerName" = 'Golden Spoon Franchises' LIMIT 1)::text, 'Golden Spoon Franchises', 'priya@goldenspoon.com', '045c6f14-5a5b-4340-83d9-71269f14e2a2', now())
ON CONFLICT DO NOTHING;

-- ============================================================================
-- SUPPORT DESK
-- ============================================================================

INSERT INTO "support_sla_policies"
  ("id", "companyId", "slaCode", "slaName", "description", "priority", "firstResponseMinutes", "resolutionMinutes", "businessHoursStart", "businessHoursEnd", "businessDays", "timezone", "isDefault", "updatedAt")
VALUES
  ('086a6283-c799-40c7-8f09-b7d7e7125ca9', :company, 'DM-SP-URG', 'Urgent tickets', 'Business stopped', 'urgent', 30, 240, '00:00', '23:59', ARRAY['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']::text[], 'Asia/Kolkata', false, now()),
  ('f4b0cbb2-850c-4d35-8557-c1f773b2bbd9', :company, 'DM-SP-HI', 'High priority tickets', 'Main function not working', 'high', 60, 480, '09:00', '18:00', ARRAY['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']::text[], 'Asia/Kolkata', false, now()),
  ('918e3988-d631-406d-866e-21dde5624dc0', :company, 'DM-SP-STD', 'Standard tickets', 'All other tickets', 'medium', 240, 1440, '09:00', '18:00', ARRAY['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']::text[], 'Asia/Kolkata', true, now())
ON CONFLICT DO NOTHING;

INSERT INTO "support_tickets"
  ("id", "companyId", "ticketCode", "ticketNumber", "channel", "subject", "description", "priority", "ticketType", "slaId", "status", "firstResponseDue", "resolutionDue", "tags", "customerId", "customerName", "customerEmail", "customerPhone", "categoryId", "assignedAgentId", "updatedAt", "resolution", "resolvedAt")
VALUES
  ('30942036-4747-403a-8ee9-25246eea3cd7', :company, 'TKT-DEMO-01', 'TK/26/1201', 'email', 'Cannot open the invoice PDF', 'The download from the portal stops at 50 percent', 'medium', 'incident', '918e3988-d631-406d-866e-21dde5624dc0', 'open', CURRENT_DATE + 0 + TIME '14:00', CURRENT_DATE + 1 + TIME '14:00', ARRAY['portal', 'invoice']::text[], (SELECT id FROM "crm_customers" WHERE "companyId" = :company AND "customerName" = 'Blue Fig Hotels Group' LIMIT 1)::text, 'Blue Fig Hotels Group', 'amelia@bluefighotels.com', '+1-212-555-0132', (SELECT id FROM "support_ticket_categories" WHERE "companyId" = :company ORDER BY "createdAt", id OFFSET 0 LIMIT 1), (SELECT id FROM "support_agents" WHERE "companyId" = :company ORDER BY "createdAt", id OFFSET 0 LIMIT 1), now(), DEFAULT, DEFAULT),
  ('6521bf71-5fb7-452a-80ff-df7bb3804a16', :company, 'TKT-DEMO-02', 'TK/26/1202', 'phone', 'Chiller alarm during the night', 'High temperature alarm at 2 am, food moved to another unit', 'urgent', 'incident', '086a6283-c799-40c7-8f09-b7d7e7125ca9', 'in_progress', CURRENT_DATE - 1 + TIME '03:00', CURRENT_DATE - 1 + TIME '07:00', ARRAY['chiller', 'alarm']::text[], (SELECT id FROM "crm_customers" WHERE "companyId" = :company AND "customerName" = 'Campus Dining Co-op' LIMIT 1)::text, 'Campus Dining Co-op', 'raj@campusdining.edu', '+1-617-555-0155', (SELECT id FROM "support_ticket_categories" WHERE "companyId" = :company ORDER BY "createdAt", id OFFSET 1 LIMIT 1), (SELECT id FROM "support_agents" WHERE "companyId" = :company ORDER BY "createdAt", id OFFSET 1 LIMIT 1), now(), DEFAULT, DEFAULT),
  ('d0d6f611-9abb-4536-8a17-a890c51deccd', :company, 'TKT-DEMO-03', 'TK/26/1203', 'portal', 'Request for a second portal user', 'Please add our store manager', 'low', 'request', '918e3988-d631-406d-866e-21dde5624dc0', 'open', CURRENT_DATE + 1 + TIME '10:00', CURRENT_DATE + 2 + TIME '10:00', ARRAY['access']::text[], (SELECT id FROM "crm_customers" WHERE "companyId" = :company AND "customerName" = 'Golden Spoon Franchises' LIMIT 1)::text, 'Golden Spoon Franchises', 'priya@goldenspoon.com', '+1-480-555-0214', (SELECT id FROM "support_ticket_categories" WHERE "companyId" = :company ORDER BY "createdAt", id OFFSET 2 LIMIT 1), (SELECT id FROM "support_agents" WHERE "companyId" = :company ORDER BY "createdAt", id OFFSET 2 LIMIT 1), now(), DEFAULT, DEFAULT),
  ('0aa47909-c88b-4660-8cdf-6d7fad788cd6', :company, 'TKT-DEMO-04', 'TK/26/1204', 'chat', 'Wrong part number on the label', 'Label shows GSK-CO20 on a CO10 gasket', 'high', 'incident', 'f4b0cbb2-850c-4d35-8557-c1f773b2bbd9', 'resolved', CURRENT_DATE - 6 + TIME '11:00', CURRENT_DATE - 5 + TIME '10:00', ARRAY['spares']::text[], (SELECT id FROM "crm_customers" WHERE "companyId" = :company AND "customerName" = 'Harbour Grill Restaurants' LIMIT 1)::text, 'Harbour Grill Restaurants', 'marcus@harbourgrill.com', '+1-415-555-0110', (SELECT id FROM "support_ticket_categories" WHERE "companyId" = :company ORDER BY "createdAt", id OFFSET 3 LIMIT 1), (SELECT id FROM "support_agents" WHERE "companyId" = :company ORDER BY "createdAt", id OFFSET 3 LIMIT 1), now(), 'Correct label sent, stock checked', CURRENT_DATE - 5 + TIME '09:00')
ON CONFLICT DO NOTHING;

INSERT INTO "support_ticket_comments"
  ("id", "companyId", "ticketId", "commentType", "content", "authorType", "authorName", "isPublic", "updatedAt")
VALUES
  ('6b9efba6-7124-4795-878d-29960618b069', :company, '6521bf71-5fb7-452a-80ff-df7bb3804a16', 'reply', 'A technician will reach you by 10 am. Please keep the door closed.', 'agent', 'Kiran Reddy', true, now()),
  ('2964fe9d-3c93-4db9-8515-6fab0aac5846', :company, '6521bf71-5fb7-452a-80ff-df7bb3804a16', 'note', 'Condenser fan is the likely cause, carry a spare.', 'agent', 'Kiran Reddy', false, now()),
  ('ff7a1357-1e6e-4f19-8cba-306a5fb4fca6', :company, '0aa47909-c88b-4660-8cdf-6d7fad788cd6', 'reply', 'Thank you, the new label has arrived.', 'customer', 'Marcus Lee', true, now())
ON CONFLICT DO NOTHING;

INSERT INTO "support_ticket_history"
  ("id", "companyId", "ticketId", "action", "fieldChanged", "oldValue", "newValue", "performedBy", "performedByType")
VALUES
  ('6722d238-e021-4b1b-8861-3a3a17499c2d', :company, '6521bf71-5fb7-452a-80ff-df7bb3804a16', 'status_changed', 'status', 'open', 'in_progress', 'Kiran Reddy', 'agent'),
  ('39be47a5-c9b7-4b11-8610-02906b9abe62', :company, '0aa47909-c88b-4660-8cdf-6d7fad788cd6', 'status_changed', 'status', 'in_progress', 'resolved', 'Meera Nair', 'agent')
ON CONFLICT DO NOTHING;

INSERT INTO "support_sla_breaches"
  ("id", "companyId", "breachCode", "ticketId", "slaId", "breachType", "targetMinutes", "actualMinutes", "breachedAt", "breachDuration", "impactLevel", "rootCause", "updatedAt")
VALUES
  ('a27b4704-c9e4-437b-8311-ab3e357b04d6', :company, 'BRC-DEMO-01', '6521bf71-5fb7-452a-80ff-df7bb3804a16', '086a6283-c799-40c7-8f09-b7d7e7125ca9', 'resolution', 240, 520, CURRENT_DATE - 1 + TIME '07:00', 280, 'high', 'Spare fan had to come from Kochi', now())
ON CONFLICT DO NOTHING;

INSERT INTO "support_workload_distribution"
  ("id", "companyId", "distributionDate", "agentId", "agentName", "maxCapacity", "assignedCount", "availableCapacity", "openTickets", "pendingTickets", "resolvedToday", "utilizationPercent", "updatedAt")
VALUES
  ('a0d10251-639e-4759-8f94-1380720b11c3', :company, CURRENT_DATE + TIME '10:00', 'EMP0005', 'Suresh Patel', 12, 9, 3, 7, 2, 4, 75, now()),
  ('ef79313f-4485-442b-85a1-40bbf382679c', :company, CURRENT_DATE + TIME '10:00', 'EMP0006', 'Meera Nair', 12, 6, 6, 5, 1, 3, 50, now()),
  ('d86be85a-2e97-4ae4-8834-4e36d2314094', :company, CURRENT_DATE + TIME '10:00', 'EMP0004', 'Vikram Singh', 10, 10, 0, 8, 2, 5, 100, now())
ON CONFLICT DO NOTHING;

INSERT INTO "support_software_licenses"
  ("id", "companyId", "licenseCode", "softwareName", "publisher", "licenseType", "licensedUnits", "usedUnits", "availableUnits", "purchaseDate", "expirationDate", "renewalDate", "annualCost", "costPerUnit", "vendorId", "vendorName", "updatedAt")
VALUES
  ('8b90f474-9ffd-47a7-863f-75727804f1f5', :company, 'LCN-DEMO-01', 'AutoCAD LT', 'Autodesk', 'subscription', 12, 10, 2, CURRENT_DATE - 210 + TIME '10:00', CURRENT_DATE + 155 + TIME '10:00', CURRENT_DATE + 140 + TIME '10:00', 396000, 33000, (SELECT id FROM "vendors" WHERE "companyId" = :company AND "vendorCode" = 'VND-001' LIMIT 1)::text, 'Prime Steel Suppliers', now()),
  ('3cd94035-897e-4141-85b3-0cb053eabb5a', :company, 'LCN-DEMO-02', 'Office Suite Business', 'Microsoft', 'subscription', 60, 52, 8, CURRENT_DATE - 340 + TIME '10:00', CURRENT_DATE + 25 + TIME '10:00', CURRENT_DATE + 15 + TIME '10:00', 540000, 9000, (SELECT id FROM "vendors" WHERE "companyId" = :company AND "vendorCode" = 'VND-002' LIMIT 1)::text, 'Industrial Components Ltd.', now()),
  ('0d3092e2-b2ae-4151-8861-e38ca02452fa', :company, 'LCN-DEMO-03', 'Nesting Software', 'SheetCut', 'perpetual', 3, 3, 0, CURRENT_DATE - 800 + TIME '10:00', DEFAULT, DEFAULT, 180000, 60000, (SELECT id FROM "vendors" WHERE "companyId" = :company AND "vendorCode" = 'VND-003' LIMIT 1)::text, 'ElectroTech Supplies', now())
ON CONFLICT DO NOTHING;

INSERT INTO "support_canned_responses"
  ("id", "companyId", "responseCode", "title", "content", "category", "keywords", "usageCount", "updatedAt")
VALUES
  ('5670845c-8d10-466e-856a-18592fc2aab1', :company, 'CAN-R-01', 'Ticket received', 'Thank you for writing to us. Your ticket is registered and we will reply within the promised time.', 'General', ARRAY['received', 'ticket']::text[], 212, now()),
  ('4015a3c1-3d71-4c02-83f2-e974eb18e18d', :company, 'CAN-R-02', 'Visit planned', 'Our technician will visit you on the agreed date. Please keep the area around the equipment free.', 'Service', ARRAY['visit']::text[], 148, now()),
  ('b47bb4f5-b496-482c-8b6a-c7e4a54f065d', :company, 'CAN-R-03', 'Ask for the serial number', 'Please send a photo of the label on the back of the unit so that we can check the serial number.', 'Service', ARRAY['serial']::text[], 97, now())
ON CONFLICT DO NOTHING;

INSERT INTO "support_root_cause_analysis"
  ("id", "companyId", "rcaCode", "rcaNumber", "referenceType", "referenceId", "referenceNumber", "eventDescription", "eventDateTime", "businessImpact", "downtimeMinutes", "financialImpact", "contributingFactors", "rootCauses", "fiveWhys", "findings", "correctiveActions", "preventiveActions", "leadAnalyst", "updatedAt")
VALUES
  ('dcf6341a-9461-4796-87d1-c1184a2fe1e1', :company, 'RCA-DEMO-01', 'RCA/26/0011', 'incident', '6521bf71-5fb7-452a-80ff-df7bb3804a16', 'TK/26/1202', 'Chiller alarm during the night', CURRENT_DATE - 2 + TIME '02:00', 'Food moved, breakfast delayed', 520, 42000, ARRAY['Dust on the condenser', 'Fan bearing worn']::text[], '["Condenser fan bearing failed"]', '["Why did it alarm? Cabinet was warm","Why warm? No air over the condenser","Why no air? Fan stopped","Why stopped? Bearing seized","Why seized? Not checked in the last service"]', 'Fan bearing check was missing in the service checklist', '["Replace the fan motor"]', '["Add a fan bearing check to the quarterly checklist"]', 'Kiran Reddy', now())
ON CONFLICT DO NOTHING;

INSERT INTO "support_it_assets"
  ("id", "companyId", "assetCode", "assetTag", "assetType", "assetCategory", "name", "manufacturer", "model", "serialNumber", "assignedToName", "departmentName", "locationName", "purchaseDate", "purchasePrice", "warrantyEndDate", "usefulLifeYears", "currentValue", "hostname", "status", "condition", "departmentId", "vendorId", "vendorName", "updatedAt")
VALUES
  ('507e72cb-145f-4eb8-8c0f-d80d8fc32f7d', :company, 'ITA-DEMO-01', 'IT-2001', 'hardware', 'Server', 'Application Server', 'Dell', 'PowerEdge R550', 'SVR55021', 'Kiran Reddy', 'Information Technology', 'Coimbatore', CURRENT_DATE - 500 + TIME '10:00', 685000, CURRENT_DATE + 595 + TIME '10:00', 5, 495000, 'cbe-app-01', 'in_use', 'good', (SELECT id FROM "hr_departments" WHERE "companyId" = :company AND "name" = 'Management' LIMIT 1)::text, (SELECT id FROM "vendors" WHERE "companyId" = :company AND "vendorCode" = 'VND-001' LIMIT 1)::text, 'Prime Steel Suppliers', now()),
  ('b118ec6e-e140-41df-8469-5777f8435091', :company, 'ITA-DEMO-02', 'IT-2002', 'network', 'Switch', 'Core Switch 48 port', 'Cisco', 'C9300', 'CSW48011', 'Kiran Reddy', 'Information Technology', 'Coimbatore', CURRENT_DATE - 480 + TIME '10:00', 410000, CURRENT_DATE + 615 + TIME '10:00', 5, 302000, 'cbe-sw-01', 'in_use', 'good', (SELECT id FROM "hr_departments" WHERE "companyId" = :company AND "name" = 'Finance & Accounts' LIMIT 1)::text, (SELECT id FROM "vendors" WHERE "companyId" = :company AND "vendorCode" = 'VND-002' LIMIT 1)::text, 'Industrial Components Ltd.', now()),
  ('2050c4d6-bcdc-48a4-805b-23b55f640167', :company, 'ITA-DEMO-03', 'IT-2003', 'peripheral', 'Printer', 'Label Printer', 'Zebra', 'ZT411', 'ZBR41177', DEFAULT, 'Stores & Inventory', 'Coimbatore', CURRENT_DATE - 200 + TIME '10:00', 128000, CURRENT_DATE + 165 + TIME '10:00', 4, 100000, DEFAULT, 'in_stock', 'good', (SELECT id FROM "hr_departments" WHERE "companyId" = :company AND "name" = 'Finance & Accounts' LIMIT 1)::text, (SELECT id FROM "vendors" WHERE "companyId" = :company AND "vendorCode" = 'VND-003' LIMIT 1)::text, 'ElectroTech Supplies', now()),
  ('a29f1571-00e4-4b7a-851d-1da266712305', :company, 'ITA-DEMO-04', 'IT-2004', 'mobile', 'Tablet', 'Shop Floor Tablet', 'Samsung', 'Tab Active', 'TAB90021', 'Suresh Patel', 'Production', 'Bay 5', CURRENT_DATE - 150 + TIME '10:00', 46000, CURRENT_DATE + 215 + TIME '10:00', 3, 39000, DEFAULT, 'in_use', 'fair', (SELECT id FROM "hr_departments" WHERE "companyId" = :company AND "name" = 'Human Resources' LIMIT 1)::text, (SELECT id FROM "vendors" WHERE "companyId" = :company AND "vendorCode" = 'VND-005' LIMIT 1)::text, 'ProTool Equipment Inc.', now())
ON CONFLICT DO NOTHING;

INSERT INTO "support_asset_maintenance"
  ("id", "companyId", "recordCode", "assetId", "maintenanceType", "scheduledDate", "actualDate", "description", "cost", "nextMaintenanceDate", "status", "technicianId", "technicianName", "vendorId", "vendorName", "updatedAt")
VALUES
  ('2b90f8bc-ca09-4236-8bd8-95aec5c391c4', :company, 'IAM-DEMO-01', '507e72cb-145f-4eb8-8c0f-d80d8fc32f7d', 'preventive', CURRENT_DATE - 20 + TIME '10:00', CURRENT_DATE - 20 + TIME '10:00', 'Firmware update and fan cleaning', 4500, CURRENT_DATE + 160 + TIME '10:00', 'completed', '56f50422-cb3d-4fc8-8ef1-7110a12cdf9c', 'Arun Prakash', (SELECT id FROM "vendors" WHERE "companyId" = :company AND "vendorCode" = 'VND-001' LIMIT 1)::text, 'Prime Steel Suppliers', now()),
  ('2e999626-7a31-4fb2-88fc-fcdef4614bf6', :company, 'IAM-DEMO-02', '2050c4d6-bcdc-48a4-805b-23b55f640167', 'corrective', CURRENT_DATE + 4 + TIME '10:00', DEFAULT, 'Print head replacement', 9800, DEFAULT, 'scheduled', 'afa4d053-6890-43c6-80d0-7affda1416ef', 'Deepa Menon', (SELECT id FROM "vendors" WHERE "companyId" = :company AND "vendorCode" = 'VND-002' LIMIT 1)::text, 'Industrial Components Ltd.', now())
ON CONFLICT DO NOTHING;

INSERT INTO "support_asset_depreciation"
  ("id", "companyId", "assetId", "periodStart", "periodEnd", "openingValue", "depreciationAmount", "closingValue", "accumulatedDepreciation", "method", "rate", "updatedAt")
VALUES
  ('bd1a700d-097d-412e-86f3-0c14cacadf7d', :company, '507e72cb-145f-4eb8-8c0f-d80d8fc32f7d', CURRENT_DATE - 51 + TIME '10:00', CURRENT_DATE - 22 + TIME '10:00', 506417, 11417, 495000, 190000, 'straight_line', 20, now()),
  ('5b54c26f-41da-4647-858a-7dc12eae431b', :company, 'b118ec6e-e140-41df-8469-5777f8435091', CURRENT_DATE - 51 + TIME '10:00', CURRENT_DATE - 22 + TIME '10:00', 308833, 6833, 302000, 108000, 'straight_line', 20, now())
ON CONFLICT DO NOTHING;

INSERT INTO "support_omnichannel_conversations"
  ("id", "companyId", "conversationCode", "channel", "subject", "lastMessageAt", "lastMessageBy", "messageCount", "status", "queueName", "sessionStartedAt", "assignedAgentName", "customerId", "customerName", "customerEmail", "customerPhone", "updatedAt")
VALUES
  ('95a99bfe-4060-4a5b-8f3f-cb4999869e8d', :company, 'CNV-DEMO-01', 'whatsapp', 'Delivery time of the gas range', CURRENT_DATE + 0 + TIME '10:00', 'customer', 2, 'active', 'Sales', CURRENT_DATE + 0 + TIME '09:00', 'Meera Nair', (SELECT id FROM "crm_customers" WHERE "companyId" = :company AND "customerName" = 'Blue Fig Hotels Group' LIMIT 1)::text, 'Blue Fig Hotels Group', 'amelia@bluefighotels.com', '+1-212-555-0132', now()),
  ('dbea07da-be96-4f01-8ae6-7c1d98271013', :company, 'CNV-DEMO-02', 'chat', 'Oven demo booking', CURRENT_DATE - 1 + TIME '15:00', 'agent', 2, 'closed', 'Sales', CURRENT_DATE - 1 + TIME '14:00', 'Suresh Patel', (SELECT id FROM "crm_customers" WHERE "companyId" = :company AND "customerName" = 'Campus Dining Co-op' LIMIT 1)::text, 'Campus Dining Co-op', 'raj@campusdining.edu', '+1-617-555-0155', now()),
  ('19f10213-8688-4791-8122-c6c73cb0745b', :company, 'CNV-DEMO-03', 'email', 'Spare parts price list', CURRENT_DATE - 2 + TIME '11:00', 'customer', 1, 'active', 'Spares', CURRENT_DATE - 2 + TIME '11:00', DEFAULT, (SELECT id FROM "crm_customers" WHERE "companyId" = :company AND "customerName" = 'Golden Spoon Franchises' LIMIT 1)::text, 'Golden Spoon Franchises', 'priya@goldenspoon.com', '+1-480-555-0214', now())
ON CONFLICT DO NOTHING;

INSERT INTO "support_omnichannel_messages"
  ("id", "companyId", "conversationId", "senderType", "senderName", "messageType", "content", "sentAt")
VALUES
  ('a4648de9-aa32-4a9e-8f5b-250b69b339b8', :company, '95a99bfe-4060-4a5b-8f3f-cb4999869e8d', 'customer', 'Amelia Torres', 'text', 'Hello, when will the two gas ranges reach us?', CURRENT_DATE + 0 + TIME '09:00'),
  ('81172f14-b1e2-4b5f-8524-95ba46d9d89a', :company, '95a99bfe-4060-4a5b-8f3f-cb4999869e8d', 'agent', 'Meera Nair', 'text', 'They leave the works tomorrow and reach you on Friday.', CURRENT_DATE + 0 + TIME '10:00'),
  ('24978518-5d69-43f6-88ac-a8d7b2e0582d', :company, 'dbea07da-be96-4f01-8ae6-7c1d98271013', 'customer', 'Raj Patel', 'text', 'Can we see the combi oven in action?', CURRENT_DATE - 1 + TIME '14:00'),
  ('afd52357-cc28-4bd1-80d4-664e2a35e341', :company, 'dbea07da-be96-4f01-8ae6-7c1d98271013', 'agent', 'Suresh Patel', 'text', 'Yes, the demo kitchen is free on Thursday at 11 am.', CURRENT_DATE - 1 + TIME '15:00'),
  ('e1564bd9-d254-480b-817d-ce32f607a8d6', :company, '19f10213-8688-4791-8122-c6c73cb0745b', 'customer', 'Priya Shah', 'text', 'Please send the spare parts price list.', CURRENT_DATE - 2 + TIME '11:00')
ON CONFLICT DO NOTHING;

INSERT INTO "support_csat_surveys"
  ("id", "companyId", "surveyCode", "surveyName", "description", "surveyType", "questions", "triggerEvent", "totalSent", "totalResponses", "responseRate", "avgScore", "updatedAt")
VALUES
  ('154bfaf3-1bed-4a3e-8c7d-5e372ae59627', :company, 'CSS-DEMO-01', 'Ticket closed survey', 'One question after each ticket', 'csat', '[{"id":"q1","question":"How was our support?","type":"rating"}]', 'ticket_closed', 186, 97, 52.2, 4.5, now())
ON CONFLICT DO NOTHING;

INSERT INTO "support_csat_responses"
  ("id", "companyId", "responseCode", "surveyId", "responses", "overallScore", "npsCategory", "comments", "responseDate", "responseChannel", "customerId", "customerName", "customerEmail")
VALUES
  ('c33374d4-4724-4546-8f56-034ba7f78d60', :company, 'CSR-DEMO-01', '154bfaf3-1bed-4a3e-8c7d-5e372ae59627', '{"q1":5}', 5, 'promoter', 'Very fast reply', CURRENT_DATE - 5 + TIME '10:00', 'email', (SELECT id FROM "crm_customers" WHERE "companyId" = :company AND "customerName" = 'Blue Fig Hotels Group' LIMIT 1)::text, 'Blue Fig Hotels Group', 'amelia@bluefighotels.com'),
  ('d8d5d688-f69f-40fc-82e4-512f4db79ce8', :company, 'CSR-DEMO-02', '154bfaf3-1bed-4a3e-8c7d-5e372ae59627', '{"q1":4}', 4, 'passive', 'Solved on the second call', CURRENT_DATE - 9 + TIME '10:00', 'email', (SELECT id FROM "crm_customers" WHERE "companyId" = :company AND "customerName" = 'Campus Dining Co-op' LIMIT 1)::text, 'Campus Dining Co-op', 'raj@campusdining.edu'),
  ('be3aaf9f-1e31-4323-8cec-82c4c80d88a7', :company, 'CSR-DEMO-03', '154bfaf3-1bed-4a3e-8c7d-5e372ae59627', '{"q1":2}', 2, 'detractor', 'Had to repeat the problem twice', CURRENT_DATE - 17 + TIME '10:00', 'email', (SELECT id FROM "crm_customers" WHERE "companyId" = :company AND "customerName" = 'Golden Spoon Franchises' LIMIT 1)::text, 'Golden Spoon Franchises', 'priya@goldenspoon.com')
ON CONFLICT DO NOTHING;

INSERT INTO "csat_survey_responses"
  ("id", "companyId", "surveyId", "ticketId", "responses", "overallRating", "npsScore", "sentAt", "completedAt", "followUpRequired", "customerId", "customerEmail", "customerName", "updatedAt")
VALUES
  ('886c88c4-777b-4877-84bd-4bb9ef0741ad', :company, (SELECT id FROM "csat_survey_templates" WHERE "companyId" = :company AND "code" = 'DEFAULT' LIMIT 1)::text, 'TK/26/1204', '{"q1":5}', 5, 10, CURRENT_DATE - 5 + TIME '10:00', CURRENT_DATE - 4 + TIME '10:00', false, (SELECT id FROM "crm_customers" WHERE "companyId" = :company AND "customerName" = 'Blue Fig Hotels Group' LIMIT 1)::text, 'amelia@bluefighotels.com', 'Blue Fig Hotels Group', now()),
  ('9ffc6b47-6948-4794-80e9-73aaaf6532a2', :company, (SELECT id FROM "csat_survey_templates" WHERE "companyId" = :company AND "code" = 'DEFAULT' LIMIT 1)::text, 'TK/26/1188', '{"q1":3}', 3, 6, CURRENT_DATE - 12 + TIME '10:00', CURRENT_DATE - 11 + TIME '10:00', true, (SELECT id FROM "crm_customers" WHERE "companyId" = :company AND "customerName" = 'Campus Dining Co-op' LIMIT 1)::text, 'raj@campusdining.edu', 'Campus Dining Co-op', now())
ON CONFLICT DO NOTHING;

INSERT INTO "support_faqs"
  ("id", "companyId", "question", "answer", "category", "views", "helpful", "notHelpful", "author", "featured")
VALUES
  ('a6a75b26-2336-4b05-8e39-f29307776a6f', :company, 'How do I reset my portal password?', 'Choose Forgot password on the sign-in page and follow the mail.', 'Access', 240, 88, 6, 'Kiran Reddy', true),
  ('6f8df7fc-0936-4ac7-85f9-be64aaa5b324', :company, 'Which hours does the support desk work?', 'Monday to Saturday from 9 am to 6 pm. Urgent calls are taken at all hours.', 'General', 175, 69, 3, 'Meera Nair', false)
ON CONFLICT DO NOTHING;

INSERT INTO "support_onboarding_tasks"
  ("id", "companyId", "title", "description", "category", "estimatedTime", "sortOrder")
VALUES
  ('b75af03e-0d0a-4329-8a24-6905e01481f4', :company, 'Add your support agents', 'Invite the team and choose their shifts', 'setup', '10 min', 1),
  ('3fc91581-76f0-4570-87a1-088b6b1343a6', :company, 'Set the SLA policies', 'Choose response and resolution times', 'setup', '15 min', 2),
  ('4182b39e-8dec-415c-8f62-59cad6f4eb2a', :company, 'Write three canned responses', 'Save time on common questions', 'setup', '10 min', 3)
ON CONFLICT DO NOTHING;

INSERT INTO "support_hw_maintenance_jobs"
  ("id", "companyId", "maintenanceNumber", "assetId", "assetTag", "assetName", "assetCategory", "maintenanceType", "priority", "dueDate", "description", "estimatedDuration", "estimatedCost", "technician", "team", "contactEmail")
VALUES
  ('0c96f662-8965-48fe-8215-4e2a70654e5d', :company, 'HWM-DEMO-01', '507e72cb-145f-4eb8-8c0f-d80d8fc32f7d', 'IT-2001', 'Application Server', 'Server', 'Preventive', 'High', CURRENT_DATE + 11, 'Disk health check and dust cleaning', '2 hours', 3500, 'Kiran Reddy', 'IT Operations', 'amelia@bluefighotels.com'),
  ('3c562f88-a141-4ecf-8f81-27df36ade694', :company, 'HWM-DEMO-02', '2050c4d6-bcdc-48a4-805b-23b55f640167', 'IT-2003', 'Label Printer', 'Printer', 'Corrective', 'Medium', CURRENT_DATE + 4, 'Replace the print head', '1 hour', 9800, 'Kiran Reddy', 'IT Operations', 'raj@campusdining.edu')
ON CONFLICT DO NOTHING;

INSERT INTO "support_hw_movements"
  ("id", "companyId", "movementNumber", "assetId", "assetTag", "assetName", "fromPlace", "toPlace", "requestedBy", "requestedByDepartment", "scheduledDate", "notes")
VALUES
  ('2760c652-7a98-466f-8007-49197c23f9f7', :company, 'HWV-DEMO-01', 'a29f1571-00e4-4b7a-851d-1da266712305', 'IT-2004', 'Shop Floor Tablet', '{"location":"Bay 5","department":"Production"}', '{"location":"Bay 6","department":"Quality Control"}', 'Suresh Patel', 'Production', CURRENT_DATE + 2, 'For the final test checklist')
ON CONFLICT DO NOTHING;

INSERT INTO "support_skill_requirements"
  ("id", "companyId", "skill", "category", "requiredAgents")
VALUES
  ('c7487a21-8466-492e-81fb-ad1dae0403ed', :company, 'Refrigeration basics', 'Technical', 4),
  ('ba13a255-ff2a-4adc-8f10-83351bd9859e', :company, 'Gas safety', 'Technical', 3),
  ('b7a04d65-82d0-4ee2-8420-0631464798e6', :company, 'Customer communication', 'Soft Skills', 6)
ON CONFLICT DO NOTHING;

INSERT INTO "support_training_plans"
  ("id", "companyId", "agentId", "agentName", "skill", "category", "targetLevel", "dueDate", "notes")
VALUES
  ('43f812ba-4996-4951-890e-59c095604ab4', :company, (SELECT id FROM "support_agents" WHERE "companyId" = :company AND "name" = 'Rajesh Kumar' LIMIT 1)::text, 'Rajesh Kumar', 'Refrigeration basics', 'Technical', 'Advanced', CURRENT_DATE + 40, 'Two day course at the Pune plant'),
  ('d76dff72-c438-4bdd-814a-615dd87f8b6f', :company, (SELECT id FROM "support_agents" WHERE "companyId" = :company AND "name" = 'Priya Sharma' LIMIT 1)::text, 'Priya Sharma', 'Gas safety', 'Technical', 'Intermediate', CURRENT_DATE + 55, 'Certificate needed for site visits')
ON CONFLICT DO NOTHING;

-- ============================================================================
-- REPORTS AND DOCUMENTATION
-- ============================================================================

INSERT INTO "report_templates"
  ("id", "companyId", "templateCode", "templateName", "description", "category", "reportType", "dataSource", "defaultFormat", "outputFormats", "isPublic", "updatedAt")
VALUES
  ('b7e5cbd6-216d-4312-898b-e725ce200160', :company, 'RTP-DEMO-01', 'Monthly sales by customer', 'Order value and count for each customer', 'sales', 'tabular', 'sales_orders', 'pdf', ARRAY['pdf', 'excel']::text[], true, now()),
  ('493960d1-07fc-4f41-8040-28e181a4e0f0', :company, 'RTP-DEMO-02', 'Stock below reorder level', 'Items to be bought this week', 'inventory', 'tabular', 'items', 'excel', ARRAY['excel', 'csv']::text[], true, now()),
  ('89f83ffc-fdb3-4596-8059-93ae9e6d4719', :company, 'RTP-DEMO-03', 'Work order status', 'Open and late work orders', 'production', 'tabular', 'work_orders', 'pdf', ARRAY['pdf', 'excel']::text[], true, now())
ON CONFLICT DO NOTHING;

INSERT INTO "saved_reports"
  ("id", "companyId", "reportCode", "reportName", "description", "templateId", "category", "outputFormat", "createdById", "createdByName", "lastRunAt", "runCount", "isFavorite", "updatedAt")
VALUES
  ('c801ce4b-797c-4029-8791-8a1833344d12', :company, 'SRP-DEMO-01', 'Sales, last quarter', 'Top customers by order value', 'b7e5cbd6-216d-4312-898b-e725ce200160', 'sales', 'pdf', 'EMP0004', 'Vikram Singh', CURRENT_DATE - 3 + TIME '10:00', 14, true, now()),
  ('477183df-822e-4300-8637-64e708dc1a2d', :company, 'SRP-DEMO-02', 'Steel to reorder', 'Sheets and coils only', '493960d1-07fc-4f41-8040-28e181a4e0f0', 'inventory', 'excel', 'EMP0005', 'Suresh Patel', CURRENT_DATE - 1 + TIME '10:00', 32, false, now())
ON CONFLICT DO NOTHING;

INSERT INTO "report_schedules"
  ("id", "companyId", "scheduleCode", "scheduleName", "description", "savedReportId", "frequency", "hour", "minute", "timezone", "deliveryMethod", "recipients", "outputFormat", "retentionDays", "status", "templateId", "updatedAt")
VALUES
  ('2cae0eeb-9aa4-4dbd-8d3f-3d16a09310bc', :company, 'RSC-DEMO-01', 'Monday sales report', 'Paused until mail is set up', 'c801ce4b-797c-4029-8791-8a1833344d12', 'weekly', 8, 0, 'Asia/Kolkata', 'email', '["reports@example.com"]', 'pdf', 90, 'paused', 'b7e5cbd6-216d-4312-898b-e725ce200160', now())
ON CONFLICT DO NOTHING;

INSERT INTO "analytics_dashboards"
  ("id", "companyId", "dashboardCode", "dashboardName", "description", "category", "createdById", "createdByName", "viewCount", "isPublic", "layout", "widgets", "updatedAt")
VALUES
  ('01c25c17-ad6c-44a4-83f0-b7060044ca5e', :company, 'ADB-DEMO-01', 'Plant overview', 'Orders, output and quality on one page', 'operations', 'EMP0002', 'Priya Sharma', 96, true, '[]', '[]', now()),
  ('c288ee42-f88e-41ae-879a-c46a248ac959', :company, 'ADB-DEMO-02', 'Service performance', 'Calls, response time and ratings', 'service', 'EMP0006', 'Meera Nair', 41, true, '[]', '[]', now())
ON CONFLICT DO NOTHING;

INSERT INTO "doc_articles"
  ("id", "company_id", "category", "title", "slug", "body", "tags")
VALUES
  ('4ff7fc7d-94ef-44e2-8cce-286a306cd136', :company, 'Getting Started', 'Create your first sales order', 'create-your-first-sales-order', 'Open Sales, choose Orders and press New Order. Pick the customer, add the items and save. Submit the order when the prices are final.', 'sales,orders'),
  ('42ae2faf-7fbc-4c71-8a8d-aa4593d38fef', :company, 'Getting Started', 'Receive goods against an order', 'receive-goods-against-an-order', 'Open Procurement, choose Goods Receipt and pick the purchase order. Enter the accepted and rejected quantity of each line and submit.', 'procurement,receipt'),
  ('5f8cc544-9fbf-4bfc-8e79-a571a963941b', :company, 'Administration', 'Add a user and give a role', 'add-a-user-and-give-a-role', 'Open IT Admin, choose Users and press Create User. Fill the name and email, choose the role and save.', 'users,roles')
ON CONFLICT DO NOTHING;

-- Shape repairs for rows loaded by earlier files (tiers and predicted failures the screens read by other names).
-- Each touches only rows still in the old shape.
UPDATE cpq_volume_discounts v SET tiers = (
  SELECT jsonb_agg(jsonb_strip_nulls(jsonb_build_object(
    'minQuantity', COALESCE(t->'minQty', t->'minValue', t->'minWeightKg'),
    'maxQuantity', COALESCE(t->'maxQty', t->'maxValue', t->'maxWeightKg'),
    'discountPercentage', t->'discountPercent')) ORDER BY o)
  FROM jsonb_array_elements(v.tiers::jsonb) WITH ORDINALITY AS x(t, o))
WHERE v."companyId" = :company AND v.tiers::text LIKE '%"discountPercent"%';

UPDATE production_equipment_health h SET "predictedFailures" = (
  SELECT jsonb_agg(p || jsonb_build_object(
    'failureType', 'wear beyond limit',
    'estimatedTimeToFailure', (p->>'window_days')::int * 24,
    'impact', CASE WHEN (p->>'probability')::numeric >= 0.8 THEN 'high' ELSE 'medium' END,
    'recommendedAction', 'Inspect and replace the ' || (p->>'component') || ' at the next planned stop'))
  FROM jsonb_array_elements(h."predictedFailures"::jsonb) p)
WHERE h.company_id = :company AND h."predictedFailures"::text LIKE '%"window_days"%' AND h."predictedFailures"::text NOT LIKE '%"failureType"%';

-- The visitor of a demo deployment (DEMO_MODE, DEMO_ADMIN_ID in demo-mode.ts). Screens such
-- as Users and Roles read the caller's own record. '!' matches no password, so nobody signs in with it.
INSERT INTO it_users (id, "companyId", username, email, "firstName", "lastName", "fullName", "passwordHash",
  "employeeId", status, "isSystemAdmin")
VALUES ('b3000000-0000-4000-8000-0000000000ad', :company, 'demo-visitor', 'demo.visitor@example.com', 'Demo', 'Visitor',
  'Demo Visitor', '!', 'EMP-ADMIN-001', 'Active', true)
ON CONFLICT DO NOTHING;

-- That employee, for databases loaded before 46_demo_users.sql created it.
INSERT INTO hr_employees ("companyId", "employeeCode", "firstName", "lastName", "fullName", gender, "companyEmail",
  "departmentId", "joiningDate", "confirmationDate", status, "basicSalary", "grossSalary", ctc)
SELECT :company, 'EMP-ADMIN-001', 'Demo', 'Administrator', 'Demo Administrator', 'Other', 'demo.administrator@example.com',
  (SELECT id FROM hr_departments WHERE code = 'IT' AND "companyId" = :company), '2024-04-01', '2024-10-01', 'Active', 60000, 84000, 96000
WHERE NOT EXISTS (SELECT 1 FROM hr_employees WHERE "employeeCode" = 'EMP-ADMIN-001' AND "companyId" = :company);
