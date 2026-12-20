-- Demo seed — Finance AR/AP: invoices + invoice_lines, payments + invoice_payments.
-- companyId anchors to core_companies row b3000000-0000-4000-8000-000000000001.
-- Idempotent: clears rows with INV-DEMO-/PAY-DEMO- number prefixes, then re-inserts.
-- NOTE: invoice_payments.invoiceId FK-references sales_invoices(id) (Prisma sales module),
-- so paid AR invoices are mirrored into sales_invoices to keep allocations valid; the
-- 3 pre-existing INV-PRJ-* rows in invoices are left untouched.
\set company '''b3000000-0000-4000-8000-000000000001'''

-- Prisma-owned tables generate text ids in the client and have no DB default;
-- give them one for this load (dropped again at the end of the file).
ALTER TABLE "invoice_payments" ALTER COLUMN id SET DEFAULT gen_random_uuid()::text;

-- Rows below are the anchor company's: inserts that leave out companyId get it
-- from a default set for this load only (dropped again at the end of the file).
ALTER TABLE "invoice_lines" ALTER COLUMN "companyId" SET DEFAULT 'b3000000-0000-4000-8000-000000000001';
ALTER TABLE "payments" ALTER COLUMN "companyId" SET DEFAULT 'b3000000-0000-4000-8000-000000000001';

DELETE FROM invoice_payments WHERE "companyId" = :company AND "paymentNumber" LIKE 'PAY-DEMO-%';
DELETE FROM invoice_lines USING invoices i WHERE invoice_lines."invoiceId" = i.id AND i."invoiceNumber" LIKE 'INV-DEMO-%';
DELETE FROM payments WHERE "paymentNumber" LIKE 'PAY-DEMO-%';
DELETE FROM invoices WHERE "invoiceNumber" LIKE 'INV-DEMO-%';
DELETE FROM sales_invoices WHERE "companyId" = :company AND "invoiceNumber" LIKE 'INV-DEMO-%';

-- 40 invoices: 22 Paid, 6 Partially Paid, 7 Sent (current), 5 Overdue; 37 AR + 3 AP.
INSERT INTO invoices
  (id, "invoiceNumber", "invoiceType", "invoiceDate", "dueDate", "partyId", "partyName", "partyType",
   "companyId", subtotal, "taxAmount", "totalAmount", "paidAmount", "balanceAmount", "paymentTerms",
   "creditDays", currency, status, "isPosted", "taxBreakup", "createdBy", "createdAt", "updatedAt")
SELECT v.id::uuid, v.num, v.itype::invoices_invoicetype_enum, v.idate::date, v.ddate::date,
       COALESCE(c.id::text, 'demo-party-' || v.num), v.party, v.ptype, :company,
       v.sub, v.tax, v.total, v.paid, v.bal, v.terms, v.cdays, 'USD',
       v.status::invoices_status_enum, true,
       json_build_array(json_build_object('taxName','GST 18%','taxRate',18,'taxableAmount',v.sub,'taxAmount',v.tax)),
       'demo-seed', v.created::timestamp, v.updated::timestamp
FROM (VALUES
  ('f1de0000-0000-4000-8000-000000000001','INV-DEMO-001','Sales Invoice','2025-10-06','2025-10-21','Summit Catering Services','Customer',11550,2079.00,13629.00,13629.00,0.00,'Net 15',15,'Paid','2025-10-06 09:30:00','2025-10-20 15:00:00'),
  ('f1de0000-0000-4000-8000-000000000002','INV-DEMO-002','Sales Invoice','2025-10-21','2025-11-20','Harbour Grill Restaurants','Customer',28500,5130.00,33630.00,33630.00,0.00,'Net 30',30,'Paid','2025-10-21 09:30:00','2025-11-18 15:00:00'),
  ('f1de0000-0000-4000-8000-000000000003','INV-DEMO-003','Sales Invoice','2025-11-05','2025-12-05','Campus Dining Co-op','Customer',22500,4050.00,26550.00,26550.00,0.00,'Net 30',30,'Paid','2025-11-05 09:30:00','2025-12-03 15:00:00'),
  ('f1de0000-0000-4000-8000-000000000004','INV-DEMO-004','Sales Invoice','2025-11-18','2025-12-18','Lakeside Resort & Spa','Customer',43100,7758.00,50858.00,50858.00,0.00,'Net 30',30,'Paid','2025-11-18 09:30:00','2025-12-16 15:00:00'),
  ('f1de0000-0000-4000-8000-000000000005','INV-DEMO-005','Sales Invoice','2025-12-02','2026-01-01','Riverside Bistro Chain','Customer',14500,2610.00,17110.00,17110.00,0.00,'Net 30',30,'Paid','2025-12-02 09:30:00','2026-01-02 15:00:00'),
  ('f1de0000-0000-4000-8000-000000000006','INV-DEMO-006','Purchase Invoice','2025-12-10','2026-01-09','SteelCraft Metals Inc','Vendor',10800,1944.00,12744.00,12744.00,0.00,'Net 30',30,'Paid','2025-12-10 09:30:00','2026-01-08 15:00:00'),
  ('f1de0000-0000-4000-8000-000000000007','INV-DEMO-007','Sales Invoice','2025-12-15','2026-01-29','Blue Fig Hotels Group','Customer',67000,12060.00,79060.00,79060.00,0.00,'Net 45',45,'Paid','2025-12-15 09:30:00','2026-01-27 15:00:00'),
  ('f1de0000-0000-4000-8000-000000000008','INV-DEMO-008','Sales Invoice','2026-01-08','2026-03-09','Metro Hospital Kitchens','Customer',34300,6174.00,40474.00,40474.00,0.00,'Net 60',60,'Paid','2026-01-08 09:30:00','2026-03-06 15:00:00'),
  ('f1de0000-0000-4000-8000-000000000009','INV-DEMO-009','Sales Invoice','2026-01-14','2026-02-28','Golden Spoon Franchises','Customer',70200,12636.00,82836.00,82836.00,0.00,'Net 45',45,'Paid','2026-01-14 09:30:00','2026-02-27 15:00:00'),
  ('f1de0000-0000-4000-8000-000000000010','INV-DEMO-010','Sales Invoice','2026-01-27','2026-03-13','Blue Fig Hotels Group','Customer',105800,19044.00,124844.00,124844.00,0.00,'Net 45',45,'Paid','2026-01-27 09:30:00','2026-04-10 15:00:00'),
  ('f1de0000-0000-4000-8000-000000000011','INV-DEMO-011','Sales Invoice','2026-02-04','2026-02-19','Summit Catering Services','Customer',32900,5922.00,38822.00,38822.00,0.00,'Net 15',15,'Paid','2026-02-04 09:30:00','2026-02-18 15:00:00'),
  ('f1de0000-0000-4000-8000-000000000012','INV-DEMO-012','Sales Invoice','2026-02-12','2026-03-14','Harbour Grill Restaurants','Customer',88800,15984.00,104784.00,104784.00,0.00,'Net 30',30,'Paid','2026-02-12 09:30:00','2026-03-13 15:00:00'),
  ('f1de0000-0000-4000-8000-000000000013','INV-DEMO-013','Sales Invoice','2026-02-20','2026-03-15','Golden Spoon Franchises','Customer',124000,22320.00,146320.00,0,146320.00,'Net 45',45,'Overdue','2026-02-20 09:30:00','2026-02-20 09:30:00'),
  ('f1de0000-0000-4000-8000-000000000014','INV-DEMO-014','Purchase Invoice','2026-03-05','2026-04-04','NordFrost Compressors','Vendor',30000,5400.00,35400.00,35400.00,0.00,'Net 30',30,'Paid','2026-03-05 09:30:00','2026-04-02 15:00:00'),
  ('f1de0000-0000-4000-8000-000000000015','INV-DEMO-015','Sales Invoice','2026-03-12','2026-04-11','Lakeside Resort & Spa','Customer',94700,17046.00,111746.00,111746.00,0.00,'Net 30',30,'Paid','2026-03-12 09:30:00','2026-04-09 15:00:00'),
  ('f1de0000-0000-4000-8000-000000000016','INV-DEMO-016','Sales Invoice','2026-03-24','2026-05-08','Blue Fig Hotels Group','Customer',154800,27864.00,182664.00,182664.00,0.00,'Net 45',45,'Paid','2026-03-24 09:30:00','2026-05-06 15:00:00'),
  ('f1de0000-0000-4000-8000-000000000017','INV-DEMO-017','Sales Invoice','2026-04-07','2026-05-07','Campus Dining Co-op','Customer',61600,11088.00,72688.00,72688.00,0.00,'Net 30',30,'Paid','2026-04-07 09:30:00','2026-05-05 15:00:00'),
  ('f1de0000-0000-4000-8000-000000000018','INV-DEMO-018','Sales Invoice','2026-04-15','2026-06-14','Metro Hospital Kitchens','Customer',139200,25056.00,164256.00,164256.00,0.00,'Net 60',60,'Paid','2026-04-15 09:30:00','2026-06-12 15:00:00'),
  ('f1de0000-0000-4000-8000-000000000019','INV-DEMO-019','Sales Invoice','2026-04-22','2026-06-06','Golden Spoon Franchises','Customer',167400,30132.00,197532.00,197532.00,0.00,'Net 45',45,'Paid','2026-04-22 09:30:00','2026-07-06 15:00:00'),
  ('f1de0000-0000-4000-8000-000000000020','INV-DEMO-020','Sales Invoice','2026-05-06','2026-06-05','Riverside Bistro Chain','Customer',28600,5148.00,33748.00,33748.00,0.00,'Net 30',30,'Paid','2026-05-06 09:30:00','2026-06-04 15:00:00'),
  ('f1de0000-0000-4000-8000-000000000021','INV-DEMO-021','Sales Invoice','2026-05-13','2026-06-12','Harbour Grill Restaurants','Customer',84200,15156.00,99356.00,99356.00,0.00,'Net 30',30,'Paid','2026-05-13 09:30:00','2026-06-11 15:00:00'),
  ('f1de0000-0000-4000-8000-000000000022','INV-DEMO-022','Sales Invoice','2026-05-19','2026-05-20','Metro Hospital Kitchens','Customer',155700,28026.00,183726.00,0,183726.00,'Net 60',60,'Overdue','2026-05-19 09:30:00','2026-05-19 09:30:00'),
  ('f1de0000-0000-4000-8000-000000000023','INV-DEMO-023','Sales Invoice','2026-05-27','2026-07-11','Blue Fig Hotels Group','Customer',201200,36216.00,237416.00,237416.00,0.00,'Net 45',45,'Paid','2026-05-27 09:30:00','2026-07-10 15:00:00'),
  ('f1de0000-0000-4000-8000-000000000024','INV-DEMO-024','Purchase Invoice','2026-06-03','2026-07-03','PolyChem Coatings','Vendor',27000,4860.00,31860.00,31860.00,0.00,'Net 30',30,'Paid','2026-06-03 09:30:00','2026-07-01 15:00:00'),
  ('f1de0000-0000-4000-8000-000000000025','INV-DEMO-025','Sales Invoice','2026-06-10','2026-06-25','Summit Catering Services','Customer',63300,11394.00,74694.00,37347.00,37347.00,'Net 15',15,'Partially Paid','2026-06-10 09:30:00','2026-06-24 15:00:00'),
  ('f1de0000-0000-4000-8000-000000000026','INV-DEMO-026','Sales Invoice','2026-06-17','2026-07-17','Lakeside Resort & Spa','Customer',94200,16956.00,111156.00,66693.60,44462.40,'Net 30',30,'Partially Paid','2026-06-17 09:30:00','2026-07-16 15:00:00'),
  ('f1de0000-0000-4000-8000-000000000027','INV-DEMO-027','Sales Invoice','2026-06-24','2026-08-08','Golden Spoon Franchises','Customer',161100,28998.00,190098.00,95049.00,95049.00,'Net 45',45,'Partially Paid','2026-06-24 09:30:00','2026-08-07 15:00:00'),
  ('f1de0000-0000-4000-8000-000000000028','INV-DEMO-028','Sales Invoice','2026-07-01','2026-07-05','Campus Dining Co-op','Customer',42400,7632.00,50032.00,0,50032.00,'Net 30',30,'Overdue','2026-07-01 09:30:00','2026-07-01 09:30:00'),
  ('f1de0000-0000-4000-8000-000000000029','INV-DEMO-029','Sales Invoice','2026-07-08','2026-08-07','Harbour Grill Restaurants','Customer',141700,25506.00,167206.00,66882.40,100323.60,'Net 30',30,'Partially Paid','2026-07-08 09:30:00','2026-08-05 15:00:00'),
  ('f1de0000-0000-4000-8000-000000000030','INV-DEMO-030','Sales Invoice','2026-07-15','2026-09-13','Metro Hospital Kitchens','Customer',143100,25758.00,168858.00,0,168858.00,'Net 60',60,'Sent','2026-07-15 09:30:00','2026-07-15 09:30:00'),
  ('f1de0000-0000-4000-8000-000000000031','INV-DEMO-031','Sales Invoice','2026-07-22','2026-07-28','Blue Fig Hotels Group','Customer',171100,30798.00,201898.00,0,201898.00,'Net 45',45,'Overdue','2026-07-22 09:30:00','2026-07-22 09:30:00'),
  ('f1de0000-0000-4000-8000-000000000032','INV-DEMO-032','Sales Invoice','2026-08-04','2026-09-18','Golden Spoon Franchises','Customer',345600,62208.00,407808.00,244684.80,163123.20,'Net 45',45,'Partially Paid','2026-08-04 09:30:00','2026-09-01 15:00:00'),
  ('f1de0000-0000-4000-8000-000000000033','INV-DEMO-033','Sales Invoice','2026-08-06','2026-08-25','Riverside Bistro Chain','Customer',19800,3564.00,23364.00,0,23364.00,'Net 30',30,'Overdue','2026-08-06 09:30:00','2026-08-06 09:30:00'),
  ('f1de0000-0000-4000-8000-000000000034','INV-DEMO-034','Sales Invoice','2026-08-12','2026-08-27','Summit Catering Services','Customer',49300,8874.00,58174.00,29087.00,29087.00,'Net 15',15,'Partially Paid','2026-08-12 09:30:00','2026-08-26 15:00:00'),
  ('f1de0000-0000-4000-8000-000000000035','INV-DEMO-035','Sales Invoice','2026-08-20','2026-09-19','Lakeside Resort & Spa','Customer',95500,17190.00,112690.00,0,112690.00,'Net 30',30,'Sent','2026-08-20 09:30:00','2026-08-20 09:30:00'),
  ('f1de0000-0000-4000-8000-000000000036','INV-DEMO-036','Sales Invoice','2026-08-26','2026-10-10','Blue Fig Hotels Group','Customer',225500,40590.00,266090.00,0,266090.00,'Net 45',45,'Sent','2026-08-26 09:30:00','2026-08-26 09:30:00'),
  ('f1de0000-0000-4000-8000-000000000037','INV-DEMO-037','Sales Invoice','2026-09-01','2026-10-01','Harbour Grill Restaurants','Customer',163200,29376.00,192576.00,0,192576.00,'Net 30',30,'Sent','2026-09-01 09:30:00','2026-09-01 09:30:00'),
  ('f1de0000-0000-4000-8000-000000000038','INV-DEMO-038','Sales Invoice','2026-09-03','2026-10-03','Campus Dining Co-op','Customer',31600,5688.00,37288.00,0,37288.00,'Net 30',30,'Sent','2026-09-03 09:30:00','2026-09-03 09:30:00'),
  ('f1de0000-0000-4000-8000-000000000039','INV-DEMO-039','Sales Invoice','2026-09-05','2026-10-20','Golden Spoon Franchises','Customer',310300,55854.00,366154.00,0,366154.00,'Net 45',45,'Sent','2026-09-05 09:30:00','2026-09-05 09:30:00'),
  ('f1de0000-0000-4000-8000-000000000040','INV-DEMO-040','Sales Invoice','2026-09-08','2026-11-07','Metro Hospital Kitchens','Customer',73600,13248.00,86848.00,0,86848.00,'Net 60',60,'Sent','2026-09-08 09:30:00','2026-09-08 09:30:00')
) AS v(id, num, itype, idate, ddate, party, ptype, sub, tax, total, paid, bal, terms, cdays, status, created, updated)
LEFT JOIN crm_customers c ON c."customerName" = v.party AND c."companyId" = :company;

-- Invoice lines (1-4 per invoice); line amounts sum exactly to each header subtotal, tax 18%.
INSERT INTO invoice_lines
  ("invoiceId", "lineNumber", "productId", "productName", "productCode", quantity, unit,
   "unitPrice", amount, "taxRate", "taxAmount", "totalAmount", "createdAt", "updatedAt")
SELECT v.inv::uuid, v.ln, i.id::text, v.pname, v.pcode, v.qty, v.unit, v.price, v.amt,
       18.00, v.tax, v.tot, v.created::timestamp, v.created::timestamp
FROM (VALUES
  ('f1de0000-0000-4000-8000-000000000001',1,'Deep Fryer Twin-Tank','KE-FRY-022',2,'Nos',3600,7200,1296.00,8496.00,'2025-10-06 09:30:00'),
  ('f1de0000-0000-4000-8000-000000000001',2,'SS Prep Table 1800mm','KE-TBL-180',3,'Nos',1450,4350,783.00,5133.00,'2025-10-06 09:30:00'),
  ('f1de0000-0000-4000-8000-000000000002',1,'Combi Oven 10-Tray Electric','KE-OVN-010',1,'Nos',18500,18500,3330.00,21830.00,'2025-10-21 09:30:00'),
  ('f1de0000-0000-4000-8000-000000000002',2,'SS Prep Table 1800mm','KE-TBL-180',4,'Nos',1450,5800,1044.00,6844.00,'2025-10-21 09:30:00'),
  ('f1de0000-0000-4000-8000-000000000002',3,'Salamander Grill 600mm','KE-GRL-060',2,'Nos',2100,4200,756.00,4956.00,'2025-10-21 09:30:00'),
  ('f1de0000-0000-4000-8000-000000000003',1,'Commercial Dishwasher Hood-Type','KE-DSH-210',2,'Nos',9800,19600,3528.00,23128.00,'2025-11-05 09:30:00'),
  ('f1de0000-0000-4000-8000-000000000003',2,'SS Prep Table 1800mm','KE-TBL-180',2,'Nos',1450,2900,522.00,3422.00,'2025-11-05 09:30:00'),
  ('f1de0000-0000-4000-8000-000000000004',1,'Walk-in Cold Room 3x3m','KE-CLD-330',1,'Set',24500,24500,4410.00,28910.00,'2025-11-18 09:30:00'),
  ('f1de0000-0000-4000-8000-000000000004',2,'Blast Chiller BC-300','KE-CHL-300',1,'Nos',12800,12800,2304.00,15104.00,'2025-11-18 09:30:00'),
  ('f1de0000-0000-4000-8000-000000000004',3,'SS Prep Table 1800mm','KE-TBL-180',4,'Nos',1450,5800,1044.00,6844.00,'2025-11-18 09:30:00'),
  ('f1de0000-0000-4000-8000-000000000005',1,'Espresso Station Twin-Group','KE-ESP-002',1,'Set',7400,7400,1332.00,8732.00,'2025-12-02 09:30:00'),
  ('f1de0000-0000-4000-8000-000000000005',2,'Salamander Grill 600mm','KE-GRL-060',2,'Nos',2100,4200,756.00,4956.00,'2025-12-02 09:30:00'),
  ('f1de0000-0000-4000-8000-000000000005',3,'SS Prep Table 1800mm','KE-TBL-180',2,'Nos',1450,2900,522.00,3422.00,'2025-12-02 09:30:00'),
  ('f1de0000-0000-4000-8000-000000000006',1,'Steel Sheet 2mm','RM-STL-001',1500,'KG',4,6000,1080.00,7080.00,'2025-12-10 09:30:00'),
  ('f1de0000-0000-4000-8000-000000000006',2,'Aluminum Rod 20mm','RM-ALM-001',800,'KG',6,4800,864.00,5664.00,'2025-12-10 09:30:00'),
  ('f1de0000-0000-4000-8000-000000000007',1,'Combi Oven 10-Tray Electric','KE-OVN-010',2,'Nos',18500,37000,6660.00,43660.00,'2025-12-15 09:30:00'),
  ('f1de0000-0000-4000-8000-000000000007',2,'Exhaust Hood 2400mm with Filters','KE-HOD-240',2,'Set',5200,10400,1872.00,12272.00,'2025-12-15 09:30:00'),
  ('f1de0000-0000-4000-8000-000000000007',3,'Commercial Dishwasher Hood-Type','KE-DSH-210',2,'Nos',9800,19600,3528.00,23128.00,'2025-12-15 09:30:00'),
  ('f1de0000-0000-4000-8000-000000000008',1,'Blast Chiller BC-300','KE-CHL-300',2,'Nos',12800,25600,4608.00,30208.00,'2026-01-08 09:30:00'),
  ('f1de0000-0000-4000-8000-000000000008',2,'SS Prep Table 1800mm','KE-TBL-180',6,'Nos',1450,8700,1566.00,10266.00,'2026-01-08 09:30:00'),
  ('f1de0000-0000-4000-8000-000000000009',1,'Combi Oven 10-Tray Electric','KE-OVN-010',2,'Nos',18500,37000,6660.00,43660.00,'2026-01-14 09:30:00'),
  ('f1de0000-0000-4000-8000-000000000009',2,'Walk-in Cold Room 3x3m','KE-CLD-330',1,'Set',24500,24500,4410.00,28910.00,'2026-01-14 09:30:00'),
  ('f1de0000-0000-4000-8000-000000000009',3,'SS Prep Table 1800mm','KE-TBL-180',6,'Nos',1450,8700,1566.00,10266.00,'2026-01-14 09:30:00'),
  ('f1de0000-0000-4000-8000-000000000010',1,'Banquet Kitchen Line Custom Fabrication','KE-CUS-001',1,'Lot',85000,85000,15300.00,100300.00,'2026-01-27 09:30:00'),
  ('f1de0000-0000-4000-8000-000000000010',2,'Exhaust Hood 2400mm with Filters','KE-HOD-240',4,'Set',5200,20800,3744.00,24544.00,'2026-01-27 09:30:00'),
  ('f1de0000-0000-4000-8000-000000000011',1,'Ice Machine 120kg/day','KE-ICE-120',2,'Nos',4900,9800,1764.00,11564.00,'2026-02-04 09:30:00'),
  ('f1de0000-0000-4000-8000-000000000011',2,'Deep Fryer Twin-Tank','KE-FRY-022',4,'Nos',3600,14400,2592.00,16992.00,'2026-02-04 09:30:00'),
  ('f1de0000-0000-4000-8000-000000000011',3,'SS Prep Table 1800mm','KE-TBL-180',6,'Nos',1450,8700,1566.00,10266.00,'2026-02-04 09:30:00'),
  ('f1de0000-0000-4000-8000-000000000012',1,'Walk-in Cold Room 3x3m','KE-CLD-330',2,'Set',24500,49000,8820.00,57820.00,'2026-02-12 09:30:00'),
  ('f1de0000-0000-4000-8000-000000000012',2,'Commercial Dishwasher Hood-Type','KE-DSH-210',3,'Nos',9800,29400,5292.00,34692.00,'2026-02-12 09:30:00'),
  ('f1de0000-0000-4000-8000-000000000012',3,'Exhaust Hood 2400mm with Filters','KE-HOD-240',2,'Set',5200,10400,1872.00,12272.00,'2026-02-12 09:30:00'),
  ('f1de0000-0000-4000-8000-000000000013',1,'Combi Oven 10-Tray Electric','KE-OVN-010',4,'Nos',18500,74000,13320.00,87320.00,'2026-02-20 09:30:00'),
  ('f1de0000-0000-4000-8000-000000000013',2,'Blast Chiller BC-300','KE-CHL-300',3,'Nos',12800,38400,6912.00,45312.00,'2026-02-20 09:30:00'),
  ('f1de0000-0000-4000-8000-000000000013',3,'SS Prep Table 1800mm','KE-TBL-180',8,'Nos',1450,11600,2088.00,13688.00,'2026-02-20 09:30:00'),
  ('f1de0000-0000-4000-8000-000000000014',1,'Aluminum Rod 20mm','RM-ALM-001',5000,'KG',6,30000,5400.00,35400.00,'2026-03-05 09:30:00'),
  ('f1de0000-0000-4000-8000-000000000015',1,'Combi Oven 10-Tray Electric','KE-OVN-010',3,'Nos',18500,55500,9990.00,65490.00,'2026-03-12 09:30:00'),
  ('f1de0000-0000-4000-8000-000000000015',2,'Commercial Dishwasher Hood-Type','KE-DSH-210',3,'Nos',9800,29400,5292.00,34692.00,'2026-03-12 09:30:00'),
  ('f1de0000-0000-4000-8000-000000000015',3,'Ice Machine 120kg/day','KE-ICE-120',2,'Nos',4900,9800,1764.00,11564.00,'2026-03-12 09:30:00'),
  ('f1de0000-0000-4000-8000-000000000016',1,'Banquet Kitchen Line Custom Fabrication','KE-CUS-001',1,'Lot',85000,85000,15300.00,100300.00,'2026-03-24 09:30:00'),
  ('f1de0000-0000-4000-8000-000000000016',2,'Walk-in Cold Room 3x3m','KE-CLD-330',2,'Set',24500,49000,8820.00,57820.00,'2026-03-24 09:30:00'),
  ('f1de0000-0000-4000-8000-000000000016',3,'Exhaust Hood 2400mm with Filters','KE-HOD-240',4,'Set',5200,20800,3744.00,24544.00,'2026-03-24 09:30:00'),
  ('f1de0000-0000-4000-8000-000000000017',1,'Commercial Dishwasher Hood-Type','KE-DSH-210',4,'Nos',9800,39200,7056.00,46256.00,'2026-04-07 09:30:00'),
  ('f1de0000-0000-4000-8000-000000000017',2,'SS Prep Table 1800mm','KE-TBL-180',8,'Nos',1450,11600,2088.00,13688.00,'2026-04-07 09:30:00'),
  ('f1de0000-0000-4000-8000-000000000017',3,'Deep Fryer Twin-Tank','KE-FRY-022',3,'Nos',3600,10800,1944.00,12744.00,'2026-04-07 09:30:00'),
  ('f1de0000-0000-4000-8000-000000000018',1,'Walk-in Cold Room 3x3m','KE-CLD-330',3,'Set',24500,73500,13230.00,86730.00,'2026-04-15 09:30:00'),
  ('f1de0000-0000-4000-8000-000000000018',2,'Blast Chiller BC-300','KE-CHL-300',4,'Nos',12800,51200,9216.00,60416.00,'2026-04-15 09:30:00'),
  ('f1de0000-0000-4000-8000-000000000018',3,'SS Prep Table 1800mm','KE-TBL-180',10,'Nos',1450,14500,2610.00,17110.00,'2026-04-15 09:30:00'),
  ('f1de0000-0000-4000-8000-000000000019',1,'Banquet Kitchen Line Custom Fabrication','KE-CUS-001',1,'Lot',85000,85000,15300.00,100300.00,'2026-04-22 09:30:00'),
  ('f1de0000-0000-4000-8000-000000000019',2,'Combi Oven 10-Tray Electric','KE-OVN-010',4,'Nos',18500,74000,13320.00,87320.00,'2026-04-22 09:30:00'),
  ('f1de0000-0000-4000-8000-000000000019',3,'Salamander Grill 600mm','KE-GRL-060',4,'Nos',2100,8400,1512.00,9912.00,'2026-04-22 09:30:00'),
  ('f1de0000-0000-4000-8000-000000000020',1,'Refrigerated Display Counter 2.4m','KE-RFD-240',2,'Nos',6800,13600,2448.00,16048.00,'2026-05-06 09:30:00'),
  ('f1de0000-0000-4000-8000-000000000020',2,'Salamander Grill 600mm','KE-GRL-060',3,'Nos',2100,6300,1134.00,7434.00,'2026-05-06 09:30:00'),
  ('f1de0000-0000-4000-8000-000000000020',3,'SS Prep Table 1800mm','KE-TBL-180',6,'Nos',1450,8700,1566.00,10266.00,'2026-05-06 09:30:00'),
  ('f1de0000-0000-4000-8000-000000000021',1,'Walk-in Cold Room 3x3m','KE-CLD-330',2,'Set',24500,49000,8820.00,57820.00,'2026-05-13 09:30:00'),
  ('f1de0000-0000-4000-8000-000000000021',2,'Deep Fryer Twin-Tank','KE-FRY-022',4,'Nos',3600,14400,2592.00,16992.00,'2026-05-13 09:30:00'),
  ('f1de0000-0000-4000-8000-000000000021',3,'Exhaust Hood 2400mm with Filters','KE-HOD-240',4,'Set',5200,20800,3744.00,24544.00,'2026-05-13 09:30:00'),
  ('f1de0000-0000-4000-8000-000000000022',1,'Combi Oven 10-Tray Electric','KE-OVN-010',3,'Nos',18500,55500,9990.00,65490.00,'2026-05-19 09:30:00'),
  ('f1de0000-0000-4000-8000-000000000022',2,'Blast Chiller BC-300','KE-CHL-300',4,'Nos',12800,51200,9216.00,60416.00,'2026-05-19 09:30:00'),
  ('f1de0000-0000-4000-8000-000000000022',3,'Commercial Dishwasher Hood-Type','KE-DSH-210',5,'Nos',9800,49000,8820.00,57820.00,'2026-05-19 09:30:00'),
  ('f1de0000-0000-4000-8000-000000000023',1,'Banquet Kitchen Line Custom Fabrication','KE-CUS-001',2,'Lot',85000,170000,30600.00,200600.00,'2026-05-27 09:30:00'),
  ('f1de0000-0000-4000-8000-000000000023',2,'Exhaust Hood 2400mm with Filters','KE-HOD-240',6,'Set',5200,31200,5616.00,36816.00,'2026-05-27 09:30:00'),
  ('f1de0000-0000-4000-8000-000000000024',1,'Copper Wire 2.5mm','RM-COP-001',9000,'MTR',3,27000,4860.00,31860.00,'2026-06-03 09:30:00'),
  ('f1de0000-0000-4000-8000-000000000025',1,'Combi Oven 10-Tray Electric','KE-OVN-010',2,'Nos',18500,37000,6660.00,43660.00,'2026-06-10 09:30:00'),
  ('f1de0000-0000-4000-8000-000000000025',2,'Ice Machine 120kg/day','KE-ICE-120',3,'Nos',4900,14700,2646.00,17346.00,'2026-06-10 09:30:00'),
  ('f1de0000-0000-4000-8000-000000000025',3,'SS Prep Table 1800mm','KE-TBL-180',8,'Nos',1450,11600,2088.00,13688.00,'2026-06-10 09:30:00'),
  ('f1de0000-0000-4000-8000-000000000026',1,'Walk-in Cold Room 3x3m','KE-CLD-330',2,'Set',24500,49000,8820.00,57820.00,'2026-06-17 09:30:00'),
  ('f1de0000-0000-4000-8000-000000000026',2,'Refrigerated Display Counter 2.4m','KE-RFD-240',4,'Nos',6800,27200,4896.00,32096.00,'2026-06-17 09:30:00'),
  ('f1de0000-0000-4000-8000-000000000026',3,'Deep Fryer Twin-Tank','KE-FRY-022',5,'Nos',3600,18000,3240.00,21240.00,'2026-06-17 09:30:00'),
  ('f1de0000-0000-4000-8000-000000000027',1,'Combi Oven 10-Tray Electric','KE-OVN-010',5,'Nos',18500,92500,16650.00,109150.00,'2026-06-24 09:30:00'),
  ('f1de0000-0000-4000-8000-000000000027',2,'Blast Chiller BC-300','KE-CHL-300',4,'Nos',12800,51200,9216.00,60416.00,'2026-06-24 09:30:00'),
  ('f1de0000-0000-4000-8000-000000000027',3,'SS Prep Table 1800mm','KE-TBL-180',12,'Nos',1450,17400,3132.00,20532.00,'2026-06-24 09:30:00'),
  ('f1de0000-0000-4000-8000-000000000028',1,'Commercial Dishwasher Hood-Type','KE-DSH-210',3,'Nos',9800,29400,5292.00,34692.00,'2026-07-01 09:30:00'),
  ('f1de0000-0000-4000-8000-000000000028',2,'Deep Fryer Twin-Tank','KE-FRY-022',2,'Nos',3600,7200,1296.00,8496.00,'2026-07-01 09:30:00'),
  ('f1de0000-0000-4000-8000-000000000028',3,'SS Prep Table 1800mm','KE-TBL-180',4,'Nos',1450,5800,1044.00,6844.00,'2026-07-01 09:30:00'),
  ('f1de0000-0000-4000-8000-000000000029',1,'Walk-in Cold Room 3x3m','KE-CLD-330',3,'Set',24500,73500,13230.00,86730.00,'2026-07-08 09:30:00'),
  ('f1de0000-0000-4000-8000-000000000029',2,'Combi Oven 10-Tray Electric','KE-OVN-010',2,'Nos',18500,37000,6660.00,43660.00,'2026-07-08 09:30:00'),
  ('f1de0000-0000-4000-8000-000000000029',3,'Exhaust Hood 2400mm with Filters','KE-HOD-240',6,'Set',5200,31200,5616.00,36816.00,'2026-07-08 09:30:00'),
  ('f1de0000-0000-4000-8000-000000000030',1,'Blast Chiller BC-300','KE-CHL-300',5,'Nos',12800,64000,11520.00,75520.00,'2026-07-15 09:30:00'),
  ('f1de0000-0000-4000-8000-000000000030',2,'Commercial Dishwasher Hood-Type','KE-DSH-210',6,'Nos',9800,58800,10584.00,69384.00,'2026-07-15 09:30:00'),
  ('f1de0000-0000-4000-8000-000000000030',3,'SS Prep Table 1800mm','KE-TBL-180',14,'Nos',1450,20300,3654.00,23954.00,'2026-07-15 09:30:00'),
  ('f1de0000-0000-4000-8000-000000000031',1,'Banquet Kitchen Line Custom Fabrication','KE-CUS-001',1,'Lot',85000,85000,15300.00,100300.00,'2026-07-22 09:30:00'),
  ('f1de0000-0000-4000-8000-000000000031',2,'Walk-in Cold Room 3x3m','KE-CLD-330',3,'Set',24500,73500,13230.00,86730.00,'2026-07-22 09:30:00'),
  ('f1de0000-0000-4000-8000-000000000031',3,'Salamander Grill 600mm','KE-GRL-060',6,'Nos',2100,12600,2268.00,14868.00,'2026-07-22 09:30:00'),
  ('f1de0000-0000-4000-8000-000000000032',1,'Banquet Kitchen Line Custom Fabrication','KE-CUS-001',3,'Lot',85000,255000,45900.00,300900.00,'2026-08-04 09:30:00'),
  ('f1de0000-0000-4000-8000-000000000032',2,'Walk-in Cold Room 3x3m','KE-CLD-330',2,'Set',24500,49000,8820.00,57820.00,'2026-08-04 09:30:00'),
  ('f1de0000-0000-4000-8000-000000000032',3,'Exhaust Hood 2400mm with Filters','KE-HOD-240',8,'Set',5200,41600,7488.00,49088.00,'2026-08-04 09:30:00'),
  ('f1de0000-0000-4000-8000-000000000033',1,'Ice Machine 120kg/day','KE-ICE-120',2,'Nos',4900,9800,1764.00,11564.00,'2026-08-06 09:30:00'),
  ('f1de0000-0000-4000-8000-000000000033',2,'Salamander Grill 600mm','KE-GRL-060',2,'Nos',2100,4200,756.00,4956.00,'2026-08-06 09:30:00'),
  ('f1de0000-0000-4000-8000-000000000033',3,'SS Prep Table 1800mm','KE-TBL-180',4,'Nos',1450,5800,1044.00,6844.00,'2026-08-06 09:30:00'),
  ('f1de0000-0000-4000-8000-000000000034',1,'Deep Fryer Twin-Tank','KE-FRY-022',4,'Nos',3600,14400,2592.00,16992.00,'2026-08-12 09:30:00'),
  ('f1de0000-0000-4000-8000-000000000034',2,'Refrigerated Display Counter 2.4m','KE-RFD-240',3,'Nos',6800,20400,3672.00,24072.00,'2026-08-12 09:30:00'),
  ('f1de0000-0000-4000-8000-000000000034',3,'SS Prep Table 1800mm','KE-TBL-180',10,'Nos',1450,14500,2610.00,17110.00,'2026-08-12 09:30:00'),
  ('f1de0000-0000-4000-8000-000000000035',1,'Combi Oven 10-Tray Electric','KE-OVN-010',3,'Nos',18500,55500,9990.00,65490.00,'2026-08-20 09:30:00'),
  ('f1de0000-0000-4000-8000-000000000035',2,'Blast Chiller BC-300','KE-CHL-300',2,'Nos',12800,25600,4608.00,30208.00,'2026-08-20 09:30:00'),
  ('f1de0000-0000-4000-8000-000000000035',3,'Deep Fryer Twin-Tank','KE-FRY-022',4,'Nos',3600,14400,2592.00,16992.00,'2026-08-20 09:30:00'),
  ('f1de0000-0000-4000-8000-000000000036',1,'Banquet Kitchen Line Custom Fabrication','KE-CUS-001',2,'Lot',85000,170000,30600.00,200600.00,'2026-08-26 09:30:00'),
  ('f1de0000-0000-4000-8000-000000000036',2,'Combi Oven 10-Tray Electric','KE-OVN-010',3,'Nos',18500,55500,9990.00,65490.00,'2026-08-26 09:30:00'),
  ('f1de0000-0000-4000-8000-000000000037',1,'Walk-in Cold Room 3x3m','KE-CLD-330',4,'Set',24500,98000,17640.00,115640.00,'2026-09-01 09:30:00'),
  ('f1de0000-0000-4000-8000-000000000037',2,'Commercial Dishwasher Hood-Type','KE-DSH-210',4,'Nos',9800,39200,7056.00,46256.00,'2026-09-01 09:30:00'),
  ('f1de0000-0000-4000-8000-000000000037',3,'Exhaust Hood 2400mm with Filters','KE-HOD-240',5,'Set',5200,26000,4680.00,30680.00,'2026-09-01 09:30:00'),
  ('f1de0000-0000-4000-8000-000000000038',1,'SS Prep Table 1800mm','KE-TBL-180',10,'Nos',1450,14500,2610.00,17110.00,'2026-09-03 09:30:00'),
  ('f1de0000-0000-4000-8000-000000000038',2,'Deep Fryer Twin-Tank','KE-FRY-022',3,'Nos',3600,10800,1944.00,12744.00,'2026-09-03 09:30:00'),
  ('f1de0000-0000-4000-8000-000000000038',3,'Salamander Grill 600mm','KE-GRL-060',3,'Nos',2100,6300,1134.00,7434.00,'2026-09-03 09:30:00'),
  ('f1de0000-0000-4000-8000-000000000039',1,'Banquet Kitchen Line Custom Fabrication','KE-CUS-001',3,'Lot',85000,255000,45900.00,300900.00,'2026-09-05 09:30:00'),
  ('f1de0000-0000-4000-8000-000000000039',2,'Refrigerated Display Counter 2.4m','KE-RFD-240',6,'Nos',6800,40800,7344.00,48144.00,'2026-09-05 09:30:00'),
  ('f1de0000-0000-4000-8000-000000000039',3,'SS Prep Table 1800mm','KE-TBL-180',10,'Nos',1450,14500,2610.00,17110.00,'2026-09-05 09:30:00'),
  ('f1de0000-0000-4000-8000-000000000040',1,'Blast Chiller BC-300','KE-CHL-300',3,'Nos',12800,38400,6912.00,45312.00,'2026-09-08 09:30:00'),
  ('f1de0000-0000-4000-8000-000000000040',2,'Ice Machine 120kg/day','KE-ICE-120',4,'Nos',4900,19600,3528.00,23128.00,'2026-09-08 09:30:00'),
  ('f1de0000-0000-4000-8000-000000000040',3,'Exhaust Hood 2400mm with Filters','KE-HOD-240',3,'Set',5200,15600,2808.00,18408.00,'2026-09-08 09:30:00')
) AS v(inv, ln, pname, pcode, qty, unit, price, amt, tax, tot, created)
LEFT JOIN items i ON i."itemCode" = v.pcode;

-- 30 payments (27 AR receipts incl. 2 two-installment invoices, 3 AP payments).
INSERT INTO payments
  (id, "paymentNumber", "paymentType", "paymentDate", "partyId", "partyName", "partyType",
   "paymentMethod", amount, currency, "baseCurrencyAmount", "transactionReference", status,
   "invoiceAllocations", "isPosted", "isReconciled", "reconciledDate", "createdBy", "createdAt", "updatedAt")
SELECT v.id::uuid, v.num, v.ptype::payments_paymenttype_enum, v.pdate::date,
       COALESCE(c.id::text, 'demo-party-' || v.num), v.party, v.partytype,
       v.method::payments_paymentmethod_enum, v.amount, 'USD', v.amount, v.ref,
       v.status::payments_status_enum, v.alloc::json, true, v.reconciled,
       CASE WHEN v.reconciled THEN (v.pdate::date + 3) END,
       'demo-seed', v.pdate::timestamp + interval '14 hours', v.pdate::timestamp + interval '14 hours'
FROM (VALUES
  ('f2de0000-0000-4000-8000-000000000001','PAY-DEMO-001','Receipt','2025-10-20','Summit Catering Services','Customer','Bank Transfer',13629.00,'TXN-001-251020','Reconciled','[{"invoiceId":"f1de0000-0000-4000-8000-000000000001","invoiceNumber":"INV-DEMO-001","invoiceAmount":13629.00,"allocatedAmount":13629.00}]',true),
  ('f2de0000-0000-4000-8000-000000000002','PAY-DEMO-002','Receipt','2025-11-18','Harbour Grill Restaurants','Customer','Cheque',33630.00,'TXN-002-251118','Reconciled','[{"invoiceId":"f1de0000-0000-4000-8000-000000000002","invoiceNumber":"INV-DEMO-002","invoiceAmount":33630.00,"allocatedAmount":33630.00}]',true),
  ('f2de0000-0000-4000-8000-000000000003','PAY-DEMO-003','Receipt','2025-12-03','Campus Dining Co-op','Customer','Bank Transfer',26550.00,'TXN-003-251203','Reconciled','[{"invoiceId":"f1de0000-0000-4000-8000-000000000003","invoiceNumber":"INV-DEMO-003","invoiceAmount":26550.00,"allocatedAmount":26550.00}]',true),
  ('f2de0000-0000-4000-8000-000000000004','PAY-DEMO-004','Receipt','2025-12-16','Lakeside Resort & Spa','Customer','NEFT',50858.00,'TXN-004-251216','Reconciled','[{"invoiceId":"f1de0000-0000-4000-8000-000000000004","invoiceNumber":"INV-DEMO-004","invoiceAmount":50858.00,"allocatedAmount":50858.00}]',true),
  ('f2de0000-0000-4000-8000-000000000005','PAY-DEMO-005','Receipt','2026-01-02','Riverside Bistro Chain','Customer','Credit Card',17110.00,'TXN-005-260102','Reconciled','[{"invoiceId":"f1de0000-0000-4000-8000-000000000005","invoiceNumber":"INV-DEMO-005","invoiceAmount":17110.00,"allocatedAmount":17110.00}]',true),
  ('f2de0000-0000-4000-8000-000000000006','PAY-DEMO-006','Payment','2026-01-08','SteelCraft Metals Inc','Vendor','Bank Transfer',12744.00,'TXN-006-260108','Reconciled','[{"invoiceId":"f1de0000-0000-4000-8000-000000000006","invoiceNumber":"INV-DEMO-006","invoiceAmount":12744.00,"allocatedAmount":12744.00}]',true),
  ('f2de0000-0000-4000-8000-000000000007','PAY-DEMO-007','Receipt','2026-01-27','Blue Fig Hotels Group','Customer','RTGS',79060.00,'TXN-007-260127','Reconciled','[{"invoiceId":"f1de0000-0000-4000-8000-000000000007","invoiceNumber":"INV-DEMO-007","invoiceAmount":79060.00,"allocatedAmount":79060.00}]',true),
  ('f2de0000-0000-4000-8000-000000000008','PAY-DEMO-008','Receipt','2026-03-06','Metro Hospital Kitchens','Customer','Bank Transfer',40474.00,'TXN-008-260306','Reconciled','[{"invoiceId":"f1de0000-0000-4000-8000-000000000008","invoiceNumber":"INV-DEMO-008","invoiceAmount":40474.00,"allocatedAmount":40474.00}]',true),
  ('f2de0000-0000-4000-8000-000000000009','PAY-DEMO-009','Receipt','2026-02-27','Golden Spoon Franchises','Customer','RTGS',82836.00,'TXN-009-260227','Reconciled','[{"invoiceId":"f1de0000-0000-4000-8000-000000000009","invoiceNumber":"INV-DEMO-009","invoiceAmount":82836.00,"allocatedAmount":82836.00}]',true),
  ('f2de0000-0000-4000-8000-000000000010','PAY-DEMO-010','Receipt','2026-03-12','Blue Fig Hotels Group','Customer','Bank Transfer',62422.00,'TXN-010-260312','Reconciled','[{"invoiceId":"f1de0000-0000-4000-8000-000000000010","invoiceNumber":"INV-DEMO-010","invoiceAmount":124844.00,"allocatedAmount":62422.00}]',true),
  ('f2de0000-0000-4000-8000-000000000011','PAY-DEMO-011','Receipt','2026-04-10','Blue Fig Hotels Group','Customer','Bank Transfer',62422.00,'TXN-011-260410','Reconciled','[{"invoiceId":"f1de0000-0000-4000-8000-000000000010","invoiceNumber":"INV-DEMO-010","invoiceAmount":124844.00,"allocatedAmount":62422.00}]',true),
  ('f2de0000-0000-4000-8000-000000000012','PAY-DEMO-012','Receipt','2026-02-18','Summit Catering Services','Customer','Bank Transfer',38822.00,'TXN-012-260218','Reconciled','[{"invoiceId":"f1de0000-0000-4000-8000-000000000011","invoiceNumber":"INV-DEMO-011","invoiceAmount":38822.00,"allocatedAmount":38822.00}]',true),
  ('f2de0000-0000-4000-8000-000000000013','PAY-DEMO-013','Receipt','2026-03-13','Harbour Grill Restaurants','Customer','Cheque',104784.00,'TXN-013-260313','Reconciled','[{"invoiceId":"f1de0000-0000-4000-8000-000000000012","invoiceNumber":"INV-DEMO-012","invoiceAmount":104784.00,"allocatedAmount":104784.00}]',true),
  ('f2de0000-0000-4000-8000-000000000014','PAY-DEMO-014','Payment','2026-04-02','NordFrost Compressors','Vendor','Bank Transfer',35400.00,'TXN-014-260402','Reconciled','[{"invoiceId":"f1de0000-0000-4000-8000-000000000014","invoiceNumber":"INV-DEMO-014","invoiceAmount":35400.00,"allocatedAmount":35400.00}]',true),
  ('f2de0000-0000-4000-8000-000000000015','PAY-DEMO-015','Receipt','2026-04-09','Lakeside Resort & Spa','Customer','NEFT',111746.00,'TXN-015-260409','Reconciled','[{"invoiceId":"f1de0000-0000-4000-8000-000000000015","invoiceNumber":"INV-DEMO-015","invoiceAmount":111746.00,"allocatedAmount":111746.00}]',true),
  ('f2de0000-0000-4000-8000-000000000016','PAY-DEMO-016','Receipt','2026-05-06','Blue Fig Hotels Group','Customer','RTGS',182664.00,'TXN-016-260506','Reconciled','[{"invoiceId":"f1de0000-0000-4000-8000-000000000016","invoiceNumber":"INV-DEMO-016","invoiceAmount":182664.00,"allocatedAmount":182664.00}]',true),
  ('f2de0000-0000-4000-8000-000000000017','PAY-DEMO-017','Receipt','2026-05-05','Campus Dining Co-op','Customer','Bank Transfer',72688.00,'TXN-017-260505','Reconciled','[{"invoiceId":"f1de0000-0000-4000-8000-000000000017","invoiceNumber":"INV-DEMO-017","invoiceAmount":72688.00,"allocatedAmount":72688.00}]',true),
  ('f2de0000-0000-4000-8000-000000000018','PAY-DEMO-018','Receipt','2026-06-12','Metro Hospital Kitchens','Customer','Bank Transfer',164256.00,'TXN-018-260612','Reconciled','[{"invoiceId":"f1de0000-0000-4000-8000-000000000018","invoiceNumber":"INV-DEMO-018","invoiceAmount":164256.00,"allocatedAmount":164256.00}]',true),
  ('f2de0000-0000-4000-8000-000000000019','PAY-DEMO-019','Receipt','2026-06-05','Golden Spoon Franchises','Customer','RTGS',118519.20,'TXN-019-260605','Reconciled','[{"invoiceId":"f1de0000-0000-4000-8000-000000000019","invoiceNumber":"INV-DEMO-019","invoiceAmount":197532.00,"allocatedAmount":118519.20}]',true),
  ('f2de0000-0000-4000-8000-000000000020','PAY-DEMO-020','Receipt','2026-07-06','Golden Spoon Franchises','Customer','RTGS',79012.80,'TXN-020-260706','Reconciled','[{"invoiceId":"f1de0000-0000-4000-8000-000000000019","invoiceNumber":"INV-DEMO-019","invoiceAmount":197532.00,"allocatedAmount":79012.80}]',true),
  ('f2de0000-0000-4000-8000-000000000021','PAY-DEMO-021','Receipt','2026-06-04','Riverside Bistro Chain','Customer','Credit Card',33748.00,'TXN-021-260604','Reconciled','[{"invoiceId":"f1de0000-0000-4000-8000-000000000020","invoiceNumber":"INV-DEMO-020","invoiceAmount":33748.00,"allocatedAmount":33748.00}]',true),
  ('f2de0000-0000-4000-8000-000000000022','PAY-DEMO-022','Receipt','2026-06-11','Harbour Grill Restaurants','Customer','Bank Transfer',99356.00,'TXN-022-260611','Reconciled','[{"invoiceId":"f1de0000-0000-4000-8000-000000000021","invoiceNumber":"INV-DEMO-021","invoiceAmount":99356.00,"allocatedAmount":99356.00}]',true),
  ('f2de0000-0000-4000-8000-000000000023','PAY-DEMO-023','Receipt','2026-07-10','Blue Fig Hotels Group','Customer','RTGS',237416.00,'TXN-023-260710','Reconciled','[{"invoiceId":"f1de0000-0000-4000-8000-000000000023","invoiceNumber":"INV-DEMO-023","invoiceAmount":237416.00,"allocatedAmount":237416.00}]',true),
  ('f2de0000-0000-4000-8000-000000000024','PAY-DEMO-024','Payment','2026-07-01','PolyChem Coatings','Vendor','Bank Transfer',31860.00,'TXN-024-260701','Reconciled','[{"invoiceId":"f1de0000-0000-4000-8000-000000000024","invoiceNumber":"INV-DEMO-024","invoiceAmount":31860.00,"allocatedAmount":31860.00}]',true),
  ('f2de0000-0000-4000-8000-000000000025','PAY-DEMO-025','Receipt','2026-06-24','Summit Catering Services','Customer','Bank Transfer',37347.00,'TXN-025-260624','Reconciled','[{"invoiceId":"f1de0000-0000-4000-8000-000000000025","invoiceNumber":"INV-DEMO-025","invoiceAmount":74694.00,"allocatedAmount":37347.00}]',true),
  ('f2de0000-0000-4000-8000-000000000026','PAY-DEMO-026','Receipt','2026-07-16','Lakeside Resort & Spa','Customer','Bank Transfer',66693.60,'TXN-026-260716','Reconciled','[{"invoiceId":"f1de0000-0000-4000-8000-000000000026","invoiceNumber":"INV-DEMO-026","invoiceAmount":111156.00,"allocatedAmount":66693.60}]',true),
  ('f2de0000-0000-4000-8000-000000000027','PAY-DEMO-027','Receipt','2026-08-07','Golden Spoon Franchises','Customer','RTGS',95049.00,'TXN-027-260807','Processed','[{"invoiceId":"f1de0000-0000-4000-8000-000000000027","invoiceNumber":"INV-DEMO-027","invoiceAmount":190098.00,"allocatedAmount":95049.00}]',false),
  ('f2de0000-0000-4000-8000-000000000028','PAY-DEMO-028','Receipt','2026-08-05','Harbour Grill Restaurants','Customer','Bank Transfer',66882.40,'TXN-028-260805','Processed','[{"invoiceId":"f1de0000-0000-4000-8000-000000000029","invoiceNumber":"INV-DEMO-029","invoiceAmount":167206.00,"allocatedAmount":66882.40}]',false),
  ('f2de0000-0000-4000-8000-000000000029','PAY-DEMO-029','Receipt','2026-09-01','Golden Spoon Franchises','Customer','RTGS',244684.80,'TXN-029-260901','Processed','[{"invoiceId":"f1de0000-0000-4000-8000-000000000032","invoiceNumber":"INV-DEMO-032","invoiceAmount":407808.00,"allocatedAmount":244684.80}]',false),
  ('f2de0000-0000-4000-8000-000000000030','PAY-DEMO-030','Receipt','2026-08-26','Summit Catering Services','Customer','Bank Transfer',29087.00,'TXN-030-260826','Processed','[{"invoiceId":"f1de0000-0000-4000-8000-000000000034","invoiceNumber":"INV-DEMO-034","invoiceAmount":58174.00,"allocatedAmount":29087.00}]',false)
) AS v(id, num, ptype, pdate, party, partytype, method, amount, ref, status, alloc, reconciled)
LEFT JOIN crm_customers c ON c."customerName" = v.party AND c."companyId" = :company;

-- sales_invoices mirrors for the 37 AR invoices (invoice_payments FK targets sales_invoices).
INSERT INTO sales_invoices
  (id, "invoiceNumber", "invoiceType", "customerId", "customerName", "invoiceDate", "dueDate",
   currency, subtotal, "totalTax", "totalAmount", "amountPaid", "amountDue", status, "paidAt",
   "companyId", "createdBy", "createdAt", "updatedAt")
SELECT v.id::uuid, v.num, 'sales', c.id::text, v.party, v.idate::timestamp, v.ddate::timestamp,
       'USD', v.sub, v.tax, v.total, v.paid, v.bal, v.status, v.paidat::timestamp,
       :company, 'demo-seed', v.created::timestamp, v.updated::timestamp
FROM (VALUES
  ('f3de0000-0000-4000-8000-000000000001','INV-DEMO-001','Summit Catering Services','2025-10-06','2025-10-21',11550,2079.00,13629.00,13629.00,0.00,'paid','2025-10-20 15:00:00','2025-10-06 09:30:00','2025-10-20 15:00:00'),
  ('f3de0000-0000-4000-8000-000000000002','INV-DEMO-002','Harbour Grill Restaurants','2025-10-21','2025-11-20',28500,5130.00,33630.00,33630.00,0.00,'paid','2025-11-18 15:00:00','2025-10-21 09:30:00','2025-11-18 15:00:00'),
  ('f3de0000-0000-4000-8000-000000000003','INV-DEMO-003','Campus Dining Co-op','2025-11-05','2025-12-05',22500,4050.00,26550.00,26550.00,0.00,'paid','2025-12-03 15:00:00','2025-11-05 09:30:00','2025-12-03 15:00:00'),
  ('f3de0000-0000-4000-8000-000000000004','INV-DEMO-004','Lakeside Resort & Spa','2025-11-18','2025-12-18',43100,7758.00,50858.00,50858.00,0.00,'paid','2025-12-16 15:00:00','2025-11-18 09:30:00','2025-12-16 15:00:00'),
  ('f3de0000-0000-4000-8000-000000000005','INV-DEMO-005','Riverside Bistro Chain','2025-12-02','2026-01-01',14500,2610.00,17110.00,17110.00,0.00,'paid','2026-01-02 15:00:00','2025-12-02 09:30:00','2026-01-02 15:00:00'),
  ('f3de0000-0000-4000-8000-000000000007','INV-DEMO-007','Blue Fig Hotels Group','2025-12-15','2026-01-29',67000,12060.00,79060.00,79060.00,0.00,'paid','2026-01-27 15:00:00','2025-12-15 09:30:00','2026-01-27 15:00:00'),
  ('f3de0000-0000-4000-8000-000000000008','INV-DEMO-008','Metro Hospital Kitchens','2026-01-08','2026-03-09',34300,6174.00,40474.00,40474.00,0.00,'paid','2026-03-06 15:00:00','2026-01-08 09:30:00','2026-03-06 15:00:00'),
  ('f3de0000-0000-4000-8000-000000000009','INV-DEMO-009','Golden Spoon Franchises','2026-01-14','2026-02-28',70200,12636.00,82836.00,82836.00,0.00,'paid','2026-02-27 15:00:00','2026-01-14 09:30:00','2026-02-27 15:00:00'),
  ('f3de0000-0000-4000-8000-000000000010','INV-DEMO-010','Blue Fig Hotels Group','2026-01-27','2026-03-13',105800,19044.00,124844.00,124844.00,0.00,'paid','2026-04-10 15:00:00','2026-01-27 09:30:00','2026-04-10 15:00:00'),
  ('f3de0000-0000-4000-8000-000000000011','INV-DEMO-011','Summit Catering Services','2026-02-04','2026-02-19',32900,5922.00,38822.00,38822.00,0.00,'paid','2026-02-18 15:00:00','2026-02-04 09:30:00','2026-02-18 15:00:00'),
  ('f3de0000-0000-4000-8000-000000000012','INV-DEMO-012','Harbour Grill Restaurants','2026-02-12','2026-03-14',88800,15984.00,104784.00,104784.00,0.00,'paid','2026-03-13 15:00:00','2026-02-12 09:30:00','2026-03-13 15:00:00'),
  ('f3de0000-0000-4000-8000-000000000013','INV-DEMO-013','Golden Spoon Franchises','2026-02-20','2026-03-15',124000,22320.00,146320.00,0,146320.00,'overdue',NULL,'2026-02-20 09:30:00','2026-02-20 09:30:00'),
  ('f3de0000-0000-4000-8000-000000000015','INV-DEMO-015','Lakeside Resort & Spa','2026-03-12','2026-04-11',94700,17046.00,111746.00,111746.00,0.00,'paid','2026-04-09 15:00:00','2026-03-12 09:30:00','2026-04-09 15:00:00'),
  ('f3de0000-0000-4000-8000-000000000016','INV-DEMO-016','Blue Fig Hotels Group','2026-03-24','2026-05-08',154800,27864.00,182664.00,182664.00,0.00,'paid','2026-05-06 15:00:00','2026-03-24 09:30:00','2026-05-06 15:00:00'),
  ('f3de0000-0000-4000-8000-000000000017','INV-DEMO-017','Campus Dining Co-op','2026-04-07','2026-05-07',61600,11088.00,72688.00,72688.00,0.00,'paid','2026-05-05 15:00:00','2026-04-07 09:30:00','2026-05-05 15:00:00'),
  ('f3de0000-0000-4000-8000-000000000018','INV-DEMO-018','Metro Hospital Kitchens','2026-04-15','2026-06-14',139200,25056.00,164256.00,164256.00,0.00,'paid','2026-06-12 15:00:00','2026-04-15 09:30:00','2026-06-12 15:00:00'),
  ('f3de0000-0000-4000-8000-000000000019','INV-DEMO-019','Golden Spoon Franchises','2026-04-22','2026-06-06',167400,30132.00,197532.00,197532.00,0.00,'paid','2026-07-06 15:00:00','2026-04-22 09:30:00','2026-07-06 15:00:00'),
  ('f3de0000-0000-4000-8000-000000000020','INV-DEMO-020','Riverside Bistro Chain','2026-05-06','2026-06-05',28600,5148.00,33748.00,33748.00,0.00,'paid','2026-06-04 15:00:00','2026-05-06 09:30:00','2026-06-04 15:00:00'),
  ('f3de0000-0000-4000-8000-000000000021','INV-DEMO-021','Harbour Grill Restaurants','2026-05-13','2026-06-12',84200,15156.00,99356.00,99356.00,0.00,'paid','2026-06-11 15:00:00','2026-05-13 09:30:00','2026-06-11 15:00:00'),
  ('f3de0000-0000-4000-8000-000000000022','INV-DEMO-022','Metro Hospital Kitchens','2026-05-19','2026-05-20',155700,28026.00,183726.00,0,183726.00,'overdue',NULL,'2026-05-19 09:30:00','2026-05-19 09:30:00'),
  ('f3de0000-0000-4000-8000-000000000023','INV-DEMO-023','Blue Fig Hotels Group','2026-05-27','2026-07-11',201200,36216.00,237416.00,237416.00,0.00,'paid','2026-07-10 15:00:00','2026-05-27 09:30:00','2026-07-10 15:00:00'),
  ('f3de0000-0000-4000-8000-000000000025','INV-DEMO-025','Summit Catering Services','2026-06-10','2026-06-25',63300,11394.00,74694.00,37347.00,37347.00,'partially_paid',NULL,'2026-06-10 09:30:00','2026-06-24 15:00:00'),
  ('f3de0000-0000-4000-8000-000000000026','INV-DEMO-026','Lakeside Resort & Spa','2026-06-17','2026-07-17',94200,16956.00,111156.00,66693.60,44462.40,'partially_paid',NULL,'2026-06-17 09:30:00','2026-07-16 15:00:00'),
  ('f3de0000-0000-4000-8000-000000000027','INV-DEMO-027','Golden Spoon Franchises','2026-06-24','2026-08-08',161100,28998.00,190098.00,95049.00,95049.00,'partially_paid',NULL,'2026-06-24 09:30:00','2026-08-07 15:00:00'),
  ('f3de0000-0000-4000-8000-000000000028','INV-DEMO-028','Campus Dining Co-op','2026-07-01','2026-07-05',42400,7632.00,50032.00,0,50032.00,'overdue',NULL,'2026-07-01 09:30:00','2026-07-01 09:30:00'),
  ('f3de0000-0000-4000-8000-000000000029','INV-DEMO-029','Harbour Grill Restaurants','2026-07-08','2026-08-07',141700,25506.00,167206.00,66882.40,100323.60,'partially_paid',NULL,'2026-07-08 09:30:00','2026-08-05 15:00:00'),
  ('f3de0000-0000-4000-8000-000000000030','INV-DEMO-030','Metro Hospital Kitchens','2026-07-15','2026-09-13',143100,25758.00,168858.00,0,168858.00,'posted',NULL,'2026-07-15 09:30:00','2026-07-15 09:30:00'),
  ('f3de0000-0000-4000-8000-000000000031','INV-DEMO-031','Blue Fig Hotels Group','2026-07-22','2026-07-28',171100,30798.00,201898.00,0,201898.00,'overdue',NULL,'2026-07-22 09:30:00','2026-07-22 09:30:00'),
  ('f3de0000-0000-4000-8000-000000000032','INV-DEMO-032','Golden Spoon Franchises','2026-08-04','2026-09-18',345600,62208.00,407808.00,244684.80,163123.20,'partially_paid',NULL,'2026-08-04 09:30:00','2026-09-01 15:00:00'),
  ('f3de0000-0000-4000-8000-000000000033','INV-DEMO-033','Riverside Bistro Chain','2026-08-06','2026-08-25',19800,3564.00,23364.00,0,23364.00,'overdue',NULL,'2026-08-06 09:30:00','2026-08-06 09:30:00'),
  ('f3de0000-0000-4000-8000-000000000034','INV-DEMO-034','Summit Catering Services','2026-08-12','2026-08-27',49300,8874.00,58174.00,29087.00,29087.00,'partially_paid',NULL,'2026-08-12 09:30:00','2026-08-26 15:00:00'),
  ('f3de0000-0000-4000-8000-000000000035','INV-DEMO-035','Lakeside Resort & Spa','2026-08-20','2026-09-19',95500,17190.00,112690.00,0,112690.00,'posted',NULL,'2026-08-20 09:30:00','2026-08-20 09:30:00'),
  ('f3de0000-0000-4000-8000-000000000036','INV-DEMO-036','Blue Fig Hotels Group','2026-08-26','2026-10-10',225500,40590.00,266090.00,0,266090.00,'posted',NULL,'2026-08-26 09:30:00','2026-08-26 09:30:00'),
  ('f3de0000-0000-4000-8000-000000000037','INV-DEMO-037','Harbour Grill Restaurants','2026-09-01','2026-10-01',163200,29376.00,192576.00,0,192576.00,'posted',NULL,'2026-09-01 09:30:00','2026-09-01 09:30:00'),
  ('f3de0000-0000-4000-8000-000000000038','INV-DEMO-038','Campus Dining Co-op','2026-09-03','2026-10-03',31600,5688.00,37288.00,0,37288.00,'posted',NULL,'2026-09-03 09:30:00','2026-09-03 09:30:00'),
  ('f3de0000-0000-4000-8000-000000000039','INV-DEMO-039','Golden Spoon Franchises','2026-09-05','2026-10-20',310300,55854.00,366154.00,0,366154.00,'posted',NULL,'2026-09-05 09:30:00','2026-09-05 09:30:00'),
  ('f3de0000-0000-4000-8000-000000000040','INV-DEMO-040','Metro Hospital Kitchens','2026-09-08','2026-11-07',73600,13248.00,86848.00,0,86848.00,'posted',NULL,'2026-09-08 09:30:00','2026-09-08 09:30:00')
) AS v(id, num, party, idate, ddate, sub, tax, total, paid, bal, status, paidat, created, updated)
LEFT JOIN crm_customers c ON c."customerName" = v.party AND c."companyId" = :company;

-- invoice_payments allocations (AR receipts only); amounts equal the payments rows above.
INSERT INTO invoice_payments
  ("paymentNumber", "invoiceId", "paymentDate", amount, "paymentMethod", "referenceNumber",
   status, "companyId", "createdBy", "createdAt", "updatedAt")
VALUES
  ('PAY-DEMO-001','f3de0000-0000-4000-8000-000000000001','2025-10-20 14:00:00',13629.00,'bank_transfer','TXN-001-251020','completed',:company,'demo-seed','2025-10-20 14:00:00','2025-10-20 14:00:00'),
  ('PAY-DEMO-002','f3de0000-0000-4000-8000-000000000002','2025-11-18 14:00:00',33630.00,'cheque','TXN-002-251118','completed',:company,'demo-seed','2025-11-18 14:00:00','2025-11-18 14:00:00'),
  ('PAY-DEMO-003','f3de0000-0000-4000-8000-000000000003','2025-12-03 14:00:00',26550.00,'bank_transfer','TXN-003-251203','completed',:company,'demo-seed','2025-12-03 14:00:00','2025-12-03 14:00:00'),
  ('PAY-DEMO-004','f3de0000-0000-4000-8000-000000000004','2025-12-16 14:00:00',50858.00,'neft','TXN-004-251216','completed',:company,'demo-seed','2025-12-16 14:00:00','2025-12-16 14:00:00'),
  ('PAY-DEMO-005','f3de0000-0000-4000-8000-000000000005','2026-01-02 14:00:00',17110.00,'credit_card','TXN-005-260102','completed',:company,'demo-seed','2026-01-02 14:00:00','2026-01-02 14:00:00'),
  ('PAY-DEMO-007','f3de0000-0000-4000-8000-000000000007','2026-01-27 14:00:00',79060.00,'rtgs','TXN-007-260127','completed',:company,'demo-seed','2026-01-27 14:00:00','2026-01-27 14:00:00'),
  ('PAY-DEMO-008','f3de0000-0000-4000-8000-000000000008','2026-03-06 14:00:00',40474.00,'bank_transfer','TXN-008-260306','completed',:company,'demo-seed','2026-03-06 14:00:00','2026-03-06 14:00:00'),
  ('PAY-DEMO-009','f3de0000-0000-4000-8000-000000000009','2026-02-27 14:00:00',82836.00,'rtgs','TXN-009-260227','completed',:company,'demo-seed','2026-02-27 14:00:00','2026-02-27 14:00:00'),
  ('PAY-DEMO-010','f3de0000-0000-4000-8000-000000000010','2026-03-12 14:00:00',62422.00,'bank_transfer','TXN-010-260312','completed',:company,'demo-seed','2026-03-12 14:00:00','2026-03-12 14:00:00'),
  ('PAY-DEMO-011','f3de0000-0000-4000-8000-000000000010','2026-04-10 14:00:00',62422.00,'bank_transfer','TXN-011-260410','completed',:company,'demo-seed','2026-04-10 14:00:00','2026-04-10 14:00:00'),
  ('PAY-DEMO-012','f3de0000-0000-4000-8000-000000000011','2026-02-18 14:00:00',38822.00,'bank_transfer','TXN-012-260218','completed',:company,'demo-seed','2026-02-18 14:00:00','2026-02-18 14:00:00'),
  ('PAY-DEMO-013','f3de0000-0000-4000-8000-000000000012','2026-03-13 14:00:00',104784.00,'cheque','TXN-013-260313','completed',:company,'demo-seed','2026-03-13 14:00:00','2026-03-13 14:00:00'),
  ('PAY-DEMO-015','f3de0000-0000-4000-8000-000000000015','2026-04-09 14:00:00',111746.00,'neft','TXN-015-260409','completed',:company,'demo-seed','2026-04-09 14:00:00','2026-04-09 14:00:00'),
  ('PAY-DEMO-016','f3de0000-0000-4000-8000-000000000016','2026-05-06 14:00:00',182664.00,'rtgs','TXN-016-260506','completed',:company,'demo-seed','2026-05-06 14:00:00','2026-05-06 14:00:00'),
  ('PAY-DEMO-017','f3de0000-0000-4000-8000-000000000017','2026-05-05 14:00:00',72688.00,'bank_transfer','TXN-017-260505','completed',:company,'demo-seed','2026-05-05 14:00:00','2026-05-05 14:00:00'),
  ('PAY-DEMO-018','f3de0000-0000-4000-8000-000000000018','2026-06-12 14:00:00',164256.00,'bank_transfer','TXN-018-260612','completed',:company,'demo-seed','2026-06-12 14:00:00','2026-06-12 14:00:00'),
  ('PAY-DEMO-019','f3de0000-0000-4000-8000-000000000019','2026-06-05 14:00:00',118519.20,'rtgs','TXN-019-260605','completed',:company,'demo-seed','2026-06-05 14:00:00','2026-06-05 14:00:00'),
  ('PAY-DEMO-020','f3de0000-0000-4000-8000-000000000019','2026-07-06 14:00:00',79012.80,'rtgs','TXN-020-260706','completed',:company,'demo-seed','2026-07-06 14:00:00','2026-07-06 14:00:00'),
  ('PAY-DEMO-021','f3de0000-0000-4000-8000-000000000020','2026-06-04 14:00:00',33748.00,'credit_card','TXN-021-260604','completed',:company,'demo-seed','2026-06-04 14:00:00','2026-06-04 14:00:00'),
  ('PAY-DEMO-022','f3de0000-0000-4000-8000-000000000021','2026-06-11 14:00:00',99356.00,'bank_transfer','TXN-022-260611','completed',:company,'demo-seed','2026-06-11 14:00:00','2026-06-11 14:00:00'),
  ('PAY-DEMO-023','f3de0000-0000-4000-8000-000000000023','2026-07-10 14:00:00',237416.00,'rtgs','TXN-023-260710','completed',:company,'demo-seed','2026-07-10 14:00:00','2026-07-10 14:00:00'),
  ('PAY-DEMO-025','f3de0000-0000-4000-8000-000000000025','2026-06-24 14:00:00',37347.00,'bank_transfer','TXN-025-260624','completed',:company,'demo-seed','2026-06-24 14:00:00','2026-06-24 14:00:00'),
  ('PAY-DEMO-026','f3de0000-0000-4000-8000-000000000026','2026-07-16 14:00:00',66693.60,'bank_transfer','TXN-026-260716','completed',:company,'demo-seed','2026-07-16 14:00:00','2026-07-16 14:00:00'),
  ('PAY-DEMO-027','f3de0000-0000-4000-8000-000000000027','2026-08-07 14:00:00',95049.00,'rtgs','TXN-027-260807','completed',:company,'demo-seed','2026-08-07 14:00:00','2026-08-07 14:00:00'),
  ('PAY-DEMO-028','f3de0000-0000-4000-8000-000000000029','2026-08-05 14:00:00',66882.40,'bank_transfer','TXN-028-260805','completed',:company,'demo-seed','2026-08-05 14:00:00','2026-08-05 14:00:00'),
  ('PAY-DEMO-029','f3de0000-0000-4000-8000-000000000032','2026-09-01 14:00:00',244684.80,'rtgs','TXN-029-260901','completed',:company,'demo-seed','2026-09-01 14:00:00','2026-09-01 14:00:00'),
  ('PAY-DEMO-030','f3de0000-0000-4000-8000-000000000034','2026-08-26 14:00:00',29087.00,'bank_transfer','TXN-030-260826','completed',:company,'demo-seed','2026-08-26 14:00:00','2026-08-26 14:00:00');

-- Restore the Prisma schema (no DB default on these ids).
ALTER TABLE "invoice_payments" ALTER COLUMN id DROP DEFAULT;

-- Restore the schema (no default company).
ALTER TABLE "invoice_lines" ALTER COLUMN "companyId" DROP DEFAULT;
ALTER TABLE "payments" ALTER COLUMN "companyId" DROP DEFAULT;

