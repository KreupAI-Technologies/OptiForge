-- Demo seed — Quality (inspections, NCR, CAPA, audits, alerts, rework) + Logistics
-- (drivers, routes, trips, shipments, tracking, delivery, fuel, freight) for B3 MACBIS.
-- Idempotent: DELETE-then-INSERT keyed on DEMO- prefixed numbers:
--   INS-DEMO- (inspections; inspection_results deleted via inspectionId)
--   AUD-DEMO- (audit_plans; audit_findings deleted via auditPlanId)
--   NCR-DEMO- (ncrs + non_conformances), CAPA-DEMO-, CA-DEMO-, PA-DEMO-,
--   ALERT-DEMO- (quality_alerts), RWK-DEMO- (quality_rework_items),
--   DRV-DEMO-, RT-DEMO-, TRIP-DEMO-, SHP-DEMO- (shipment_items deleted via shipmentId),
--   EVT-DEMO- (tracking events), DN-DEMO- (delivery notes), FUEL-DEMO-, FRC-DEMO- (freight referenceNumber)
--   CAR-DEMO- (logistics_carriers), LCC-DEMO- (carrier contracts), RATE-DEMO- (carrier rates), TC-DEMO- (transport companies)
--   logistics_delivery_coordinations: woNumber LIKE 'WO-DEMO-%' AND createdBy='demo-seed'
--   logistics_notification_logs: createdBy='demo-seed'
-- All cross-table references resolved via subselects (no hardcoded UUIDs).
-- NOTE: none of these 22 tables carry a companyId column.

-- Rows below are the anchor company's: inserts that leave out companyId get it
-- from a default set for this load only (dropped again at the end of the file).
ALTER TABLE "audit_plans" ALTER COLUMN "companyId" SET DEFAULT 'b3000000-0000-4000-8000-000000000001';
ALTER TABLE "audit_findings" ALTER COLUMN "companyId" SET DEFAULT 'b3000000-0000-4000-8000-000000000001';
ALTER TABLE "inspections" ALTER COLUMN "companyId" SET DEFAULT 'b3000000-0000-4000-8000-000000000001';
ALTER TABLE "inspection_results" ALTER COLUMN "companyId" SET DEFAULT 'b3000000-0000-4000-8000-000000000001';
ALTER TABLE "ncrs" ALTER COLUMN "companyId" SET DEFAULT 'b3000000-0000-4000-8000-000000000001';
ALTER TABLE "non_conformances" ALTER COLUMN "companyId" SET DEFAULT 'b3000000-0000-4000-8000-000000000001';
ALTER TABLE "capas" ALTER COLUMN "companyId" SET DEFAULT 'b3000000-0000-4000-8000-000000000001';
ALTER TABLE "corrective_actions" ALTER COLUMN "companyId" SET DEFAULT 'b3000000-0000-4000-8000-000000000001';
ALTER TABLE "preventive_actions" ALTER COLUMN "companyId" SET DEFAULT 'b3000000-0000-4000-8000-000000000001';
ALTER TABLE "quality_alerts" ALTER COLUMN "companyId" SET DEFAULT 'b3000000-0000-4000-8000-000000000001';
ALTER TABLE "quality_rework_items" ALTER COLUMN "companyId" SET DEFAULT 'b3000000-0000-4000-8000-000000000001';
ALTER TABLE "logistics_drivers" ALTER COLUMN "companyId" SET DEFAULT 'b3000000-0000-4000-8000-000000000001';
ALTER TABLE "logistics_routes" ALTER COLUMN "companyId" SET DEFAULT 'b3000000-0000-4000-8000-000000000001';
ALTER TABLE "logistics_trips" ALTER COLUMN "companyId" SET DEFAULT 'b3000000-0000-4000-8000-000000000001';
ALTER TABLE "logistics_shipments" ALTER COLUMN "companyId" SET DEFAULT 'b3000000-0000-4000-8000-000000000001';
ALTER TABLE "logistics_shipment_items" ALTER COLUMN "companyId" SET DEFAULT 'b3000000-0000-4000-8000-000000000001';
ALTER TABLE "logistics_tracking_events" ALTER COLUMN "companyId" SET DEFAULT 'b3000000-0000-4000-8000-000000000001';
ALTER TABLE "logistics_delivery_notes" ALTER COLUMN "companyId" SET DEFAULT 'b3000000-0000-4000-8000-000000000001';
ALTER TABLE "logistics_delivery_coordinations" ALTER COLUMN "companyId" SET DEFAULT 'b3000000-0000-4000-8000-000000000001';
ALTER TABLE "logistics_fuel_records" ALTER COLUMN "companyId" SET DEFAULT 'b3000000-0000-4000-8000-000000000001';
ALTER TABLE "logistics_freight_charges" ALTER COLUMN "companyId" SET DEFAULT 'b3000000-0000-4000-8000-000000000001';
ALTER TABLE "logistics_notification_logs" ALTER COLUMN "companyId" SET DEFAULT 'b3000000-0000-4000-8000-000000000001';

-- ============ CLEANUP (children first) ============


DELETE FROM inspection_results WHERE "inspectionId" IN (SELECT id FROM inspections WHERE "inspectionNumber" LIKE 'INS-DEMO-%');
DELETE FROM inspections WHERE "inspectionNumber" LIKE 'INS-DEMO-%';
DELETE FROM audit_findings WHERE "auditPlanId" IN (SELECT id FROM audit_plans WHERE "auditNumber" LIKE 'AUD-DEMO-%');
DELETE FROM audit_plans WHERE "auditNumber" LIKE 'AUD-DEMO-%';
DELETE FROM corrective_actions WHERE "caNumber" LIKE 'CA-DEMO-%';
DELETE FROM preventive_actions WHERE "paNumber" LIKE 'PA-DEMO-%';
DELETE FROM capas WHERE "capaNumber" LIKE 'CAPA-DEMO-%';
DELETE FROM ncrs WHERE "ncrNumber" LIKE 'NCR-DEMO-%';
DELETE FROM non_conformances WHERE "ncrNumber" LIKE 'NCR-DEMO-%';
DELETE FROM quality_alerts WHERE "alertNumber" LIKE 'ALERT-DEMO-%';
DELETE FROM quality_rework_items WHERE "reworkCode" LIKE 'RWK-DEMO-%';
DELETE FROM logistics_tracking_events WHERE "eventNumber" LIKE 'EVT-DEMO-%';
DELETE FROM logistics_freight_charges WHERE "referenceNumber" LIKE 'FRC-DEMO-%';
DELETE FROM logistics_delivery_notes WHERE "deliveryNoteNumber" LIKE 'DN-DEMO-%';
DELETE FROM logistics_shipment_items WHERE "shipmentId" IN (SELECT id FROM logistics_shipments WHERE "shipmentNumber" LIKE 'SHP-DEMO-%');
DELETE FROM logistics_shipments WHERE "shipmentNumber" LIKE 'SHP-DEMO-%';
DELETE FROM logistics_fuel_records WHERE "fuelId" LIKE 'FUEL-DEMO-%';
DELETE FROM logistics_trips WHERE "tripNumber" LIKE 'TRIP-DEMO-%';
DELETE FROM logistics_drivers WHERE "driverCode" LIKE 'DRV-DEMO-%';
DELETE FROM logistics_routes WHERE "routeCode" LIKE 'RT-DEMO-%';
DELETE FROM logistics_notification_logs WHERE "createdBy" = 'demo-seed';
DELETE FROM logistics_delivery_coordinations WHERE "woNumber" LIKE 'WO-DEMO-%' AND "createdBy" = 'demo-seed';

-- ============ QUALITY: AUDIT PLANS (4) ============
INSERT INTO audit_plans
  ("auditNumber","auditTitle",description,"auditType",status,priority,"auditScope","auditObjectives",
   "leadAuditorId","leadAuditorName","plannedStartDate","plannedEndDate","actualStartDate","actualEndDate",
   "totalFindings","criticalFindings","majorFindings","minorFindings",observations,"closedFindings",
   "overallRating","complianceScore","requiresFollowUp","followUpDate","createdBy","createdAt","updatedAt")
VALUES
  ('AUD-DEMO-0001','Internal QMS Audit - Machining and Assembly','Annual internal audit of machining and assembly processes against ISO 9001:2015.',
   'Internal','Approved','High','Machining shop, assembly line, in-process inspection stations.','Verify conformance of production processes to documented QMS procedures.',
   (SELECT id::text FROM hr_employees WHERE "employeeCode"='EMP0009'),'Deepak Joshi','2025-11-10','2025-11-12','2025-11-10','2025-11-12',
   3,0,1,1,1,2,'Satisfactory',87,true,'2026-02-10','demo-seed','2025-10-20 10:00:00','2025-11-25 09:00:00'),
  ('AUD-DEMO-0002','Supplier Audit - Prime Steel Suppliers','On-site supplier quality audit covering incoming material certification and traceability.',
   'Supplier','Completed','Normal','Supplier raw material processing, test certificates, dispatch controls.','Assess supplier capability to consistently meet raw material specifications.',
   (SELECT id::text FROM hr_employees WHERE "employeeCode"='EMP0008'),'Kiran Reddy','2026-01-20','2026-01-21','2026-01-20','2026-01-21',
   3,0,2,0,1,1,'Needs Improvement',72,true,'2026-04-20','demo-seed','2025-12-15 11:00:00','2026-01-28 14:00:00'),
  ('AUD-DEMO-0003','Process Audit - Welding','Focused process audit of welding operations after weld porosity NCR trend.',
   'Process','In Progress','High','Welding stations WS-01 to WS-04, welder qualifications, WPS adherence.','Determine systemic causes behind rising weld defect rate.',
   (SELECT id::text FROM hr_employees WHERE "employeeCode"='EMP0009'),'Deepak Joshi','2026-05-25','2026-05-27','2026-05-25',NULL,
   2,0,1,0,1,0,NULL,NULL,false,NULL,'demo-seed','2026-05-15 09:30:00','2026-05-27 16:00:00'),
  ('AUD-DEMO-0004','ISO 9001 Surveillance Audit 2026','External surveillance audit by certification body.',
   'Certification','Scheduled','Critical','Full QMS scope - all departments and support processes.','Maintain ISO 9001:2015 certification.',
   (SELECT id::text FROM hr_employees WHERE "employeeCode"='EMP0008'),'Kiran Reddy','2026-10-05','2026-10-07',NULL,NULL,
   0,0,0,0,0,0,NULL,NULL,false,NULL,'demo-seed','2026-08-18 10:00:00','2026-08-18 10:00:00');

-- ============ QUALITY: AUDIT FINDINGS (8) ============
INSERT INTO audit_findings
  ("auditPlanId","findingNumber",title,description,"findingType",severity,status,"auditNumber","findingDate",
   "standardReference","clauseNumber","departmentName",process,evidence,"auditorName","assignedToName",
   "targetCompletionDate","requiresCAPA","capaNumber",notes,"createdBy","createdAt","updatedAt")
VALUES
  ((SELECT id FROM audit_plans WHERE "auditNumber"='AUD-DEMO-0001'),'AF-DEMO-0001','Calibration overdue on two micrometers',
   'Two micrometers at assembly station A2 found with expired calibration stickers.','Non-Conformance','Major','CAPA Initiated','AUD-DEMO-0001','2025-11-11',
   'ISO 9001:2015','7.1.5','Quality Control','Measurement Control','Calibration stickers MMC-014 and MMC-019 expired on 2025-09-30.','Deepak Joshi','Kiran Reddy',
   '2025-12-31',true,'CAPA-DEMO-0005','Instruments quarantined immediately.','demo-seed','2025-11-11 14:00:00','2025-12-05 10:00:00'),
  ((SELECT id FROM audit_plans WHERE "auditNumber"='AUD-DEMO-0001'),'AF-DEMO-0002','Operator work instruction outdated at deburring station',
   'Work instruction WI-MC-07 rev B in use while rev D is the released version.','Non-Conformance','Minor','Closed','AUD-DEMO-0001','2025-11-11',
   'ISO 9001:2015','7.5.3','Production','Document Control','Printed WI at station shows rev B dated 2024-06-10.','Deepak Joshi','Ganesh Patil',
   '2025-12-15',false,NULL,'Updated copy issued and old copies destroyed.','demo-seed','2025-11-11 15:00:00','2025-12-12 09:00:00'),
  ((SELECT id FROM audit_plans WHERE "auditNumber"='AUD-DEMO-0001'),'AF-DEMO-0003','Good practice - visual defect boards at assembly',
   'Assembly line maintains excellent visual defect catalog boards updated weekly.','Best Practice',NULL,'Closed','AUD-DEMO-0001','2025-11-12',
   'ISO 9001:2015','7.3','Production','Assembly','Photo evidence of defect boards with weekly review signatures.','Deepak Joshi',NULL,
   NULL,false,NULL,'Recommended to replicate in machining shop.','demo-seed','2025-11-12 11:00:00','2025-11-25 09:00:00'),
  ((SELECT id FROM audit_plans WHERE "auditNumber"='AUD-DEMO-0002'),'AF-DEMO-0004','Mill test certificates missing heat numbers',
   'Three of ten sampled MTCs did not carry traceable heat numbers.','Non-Conformance','Major','In Progress','AUD-DEMO-0002','2026-01-20',
   'ISO 9001:2015','8.4.3','Procurement','Supplier Control','MTC batch PS-2025-1182, PS-2025-1190, PS-2025-1204 lack heat numbers.','Kiran Reddy','Suresh Patel',
   '2026-03-31',false,NULL,'Supplier corrective action request issued.','demo-seed','2026-01-20 16:00:00','2026-02-15 10:00:00'),
  ((SELECT id FROM audit_plans WHERE "auditNumber"='AUD-DEMO-0002'),'AF-DEMO-0005','No documented storage condition control for coated sheets',
   'Coated steel sheets stored outdoors under tarpaulin without humidity control.','Non-Conformance','Major','CAPA Initiated','AUD-DEMO-0002','2026-01-21',
   'ISO 9001:2015','8.5.4','Procurement','Preservation','Observed outdoor storage of 4 pallets of coated sheet stock.','Kiran Reddy','Suresh Patel',
   '2026-04-30',true,'CAPA-DEMO-0006','Risk of surface rust on incoming stock.','demo-seed','2026-01-21 12:00:00','2026-02-20 11:00:00'),
  ((SELECT id FROM audit_plans WHERE "auditNumber"='AUD-DEMO-0002'),'AF-DEMO-0006','Delivery packing list format inconsistent',
   'Packing lists occasionally omit lot quantity per bundle.','Observation','Minor','Acknowledged','AUD-DEMO-0002','2026-01-21',
   'ISO 9001:2015','8.6','Procurement','Receiving','Two packing lists from December lacked per-bundle quantities.','Kiran Reddy','Suresh Patel',
   '2026-05-31',false,NULL,NULL,'demo-seed','2026-01-21 13:30:00','2026-02-01 09:00:00'),
  ((SELECT id FROM audit_plans WHERE "auditNumber"='AUD-DEMO-0003'),'AF-DEMO-0007','Welder qualification records expired for WS-03',
   'One welder operating WS-03 with qualification expired 2026-03-31.','Non-Conformance','Major','Open','AUD-DEMO-0003','2026-05-25',
   'ISO 3834','7.2','Production','Welding','Qualification card W-118 shows expiry 2026-03-31; welder active on shift roster.','Deepak Joshi','Ganesh Patil',
   '2026-07-15',false,NULL,'Welder reassigned pending requalification.','demo-seed','2026-05-25 15:00:00','2026-05-27 16:00:00'),
  ((SELECT id FROM audit_plans WHERE "auditNumber"='AUD-DEMO-0003'),'AF-DEMO-0008','Shielding gas flow meters not verified',
   'Gas flow meters on WS-01 and WS-02 have no verification schedule.','Observation','Minor','Open','AUD-DEMO-0003','2026-05-26',
   'ISO 3834','6.3','Production','Welding','No verification tags on flow meters; not in calibration master list.','Deepak Joshi','Ganesh Patil',
   '2026-08-31',false,NULL,NULL,'demo-seed','2026-05-26 10:30:00','2026-05-27 16:00:00');

-- ============ QUALITY: INSPECTIONS (10) ============
INSERT INTO inspections
  ("inspectionNumber","inspectionName","inspectionType",status,result,priority,
   "qcTemplateId","qcTemplateCode","qcTemplateName",
   "itemId","itemCode","itemName",uom,"batchNumber","lotQuantity","sampleSize",
   "acceptedQuantity","rejectedQuantity","reworkQuantity",
   "grnId","grnNumber","workOrderId","workOrderNumber","supplierId","supplierName",
   "warehouseId","warehouseName","scheduledDate","actualStartTime","actualEndTime","inspectedByName",
   "parametersChecked","parametersPassed","parametersFailed","totalDefects","majorDefects","minorDefects",
   "defectRate","ncrGenerated","ncrNumber",disposition,"createdBy","createdAt","updatedAt")
VALUES
  ('INS-DEMO-0001','Incoming - Steel Sheet 2mm (GR-DEMO-0001)','Incoming','Approved','Passed','Normal',
   (SELECT id::text FROM qc_templates WHERE "templateCode"='TMPL-INCOMING' LIMIT 1),'TMPL-INCOMING','Incoming Inspection',
   (SELECT id::text FROM items WHERE "itemCode"='RM-STL-001'),'RM-STL-001','Steel Sheet 2mm','KG','BATCH-STL-2510',1200,60,1200,0,0,
   (SELECT id::text FROM goods_receipts WHERE "grnNumber"='GR-DEMO-0001'),'GR-DEMO-0001',NULL,NULL,
   (SELECT id::text FROM vendors WHERE "vendorCode"='VND-001'),'Prime Steel Suppliers',
   (SELECT id::text FROM core_warehouses WHERE "warehouseCode"='WH-RM'),'Raw Material Store','2025-10-06','2025-10-06 09:30:00','2025-10-06 11:00:00','Kiran Reddy',
   3,3,0,0,0,0,0,false,NULL,'Accept','demo-seed','2025-10-06 09:00:00','2025-10-07 10:00:00'),
  ('INS-DEMO-0002','Incoming - Ball Bearing 6205 (GR-DEMO-0002)','Incoming','Completed','Failed','High',
   (SELECT id::text FROM qc_templates WHERE "templateCode"='TMPL-INCOMING' LIMIT 1),'TMPL-INCOMING','Incoming Inspection',
   (SELECT id::text FROM items WHERE "itemCode"='SP-BRG-001'),'SP-BRG-001','Ball Bearing 6205','PCS','BATCH-BRG-2511',500,50,0,500,0,
   (SELECT id::text FROM goods_receipts WHERE "grnNumber"='GR-DEMO-0002'),'GR-DEMO-0002',NULL,NULL,
   (SELECT id::text FROM vendors WHERE "vendorCode"='VND-002'),'Industrial Components Ltd.',
   (SELECT id::text FROM core_warehouses WHERE "warehouseCode"='WH-QC'),'QC Hold Area','2025-11-03','2025-11-03 10:00:00','2025-11-03 12:30:00','Deepak Joshi',
   3,1,2,14,9,5,28,true,'NCR-DEMO-0001','Return to Supplier','demo-seed','2025-11-03 09:30:00','2025-11-04 09:00:00'),
  ('INS-DEMO-0003','Incoming - Copper Wire 2.5mm (GR-DEMO-0003)','Incoming','Approved','Passed','Normal',
   (SELECT id::text FROM qc_templates WHERE "templateCode"='TMPL-INCOMING' LIMIT 1),'TMPL-INCOMING','Incoming Inspection',
   (SELECT id::text FROM items WHERE "itemCode"='RM-COP-001'),'RM-COP-001','Copper Wire 2.5mm','MTR','BATCH-COP-2512',3000,120,3000,0,0,
   (SELECT id::text FROM goods_receipts WHERE "grnNumber"='GR-DEMO-0003'),'GR-DEMO-0003',NULL,NULL,
   (SELECT id::text FROM vendors WHERE "vendorCode"='VND-003'),'ElectroTech Supplies',
   (SELECT id::text FROM core_warehouses WHERE "warehouseCode"='WH-RM'),'Raw Material Store','2025-12-01','2025-12-01 09:00:00','2025-12-01 10:30:00','Kiran Reddy',
   3,3,0,0,0,0,0,false,NULL,'Accept','demo-seed','2025-12-01 08:30:00','2025-12-02 09:00:00'),
  ('INS-DEMO-0004','Incoming - Cutting Coolant (GR-DEMO-0004)','Incoming','Completed','Conditionally Accepted','Normal',
   (SELECT id::text FROM qc_templates WHERE "templateCode"='TMPL-INCOMING' LIMIT 1),'TMPL-INCOMING','Incoming Inspection',
   (SELECT id::text FROM items WHERE "itemCode"='CON-CLT-001'),'CON-CLT-001','Cutting Coolant Concentrate','LTR','BATCH-CLT-2602',400,8,400,0,0,
   (SELECT id::text FROM goods_receipts WHERE "grnNumber"='GR-DEMO-0004'),'GR-DEMO-0004',NULL,NULL,
   (SELECT id::text FROM vendors WHERE "vendorCode"='VND-008'),'Chemical Solutions GmbH',
   (SELECT id::text FROM core_warehouses WHERE "warehouseCode"='WH-MAIN'),'Main Warehouse','2026-02-10','2026-02-10 11:00:00','2026-02-10 12:00:00','Kiran Reddy',
   3,2,1,1,0,1,12.5,false,NULL,'Use As Is','demo-seed','2026-02-10 10:30:00','2026-02-10 12:15:00'),
  ('INS-DEMO-0005','Incoming - Aluminum Rod 20mm (GR-DEMO-0005)','Incoming','Approved','Passed','Low',
   (SELECT id::text FROM qc_templates WHERE "templateCode"='TMPL-INCOMING' LIMIT 1),'TMPL-INCOMING','Incoming Inspection',
   (SELECT id::text FROM items WHERE "itemCode"='RM-ALM-001'),'RM-ALM-001','Aluminum Rod 20mm','MTR','BATCH-ALM-2603',800,40,800,0,0,
   (SELECT id::text FROM goods_receipts WHERE "grnNumber"='GR-DEMO-0005'),'GR-DEMO-0005',NULL,NULL,
   (SELECT id::text FROM vendors WHERE "vendorCode"='VND-004'),'Bharat Metal Works Pvt. Ltd.',
   (SELECT id::text FROM core_warehouses WHERE "warehouseCode"='WH-RM'),'Raw Material Store','2026-03-18','2026-03-18 09:00:00','2026-03-18 10:15:00','Deepak Joshi',
   3,3,0,0,0,0,0,false,NULL,'Accept','demo-seed','2026-03-18 08:30:00','2026-03-19 09:00:00'),
  ('INS-DEMO-0006','Final - Industrial Motor 5HP (WO-DEMO-0001)','Final','Approved','Passed','Normal',
   (SELECT id::text FROM qc_templates WHERE "templateCode"='TMPL-FINAL' LIMIT 1),'TMPL-FINAL','Final Inspection',
   (SELECT id::text FROM items WHERE "itemCode"='FG-MTR-001'),'FG-MTR-001','Industrial Motor 5HP','PCS','WO1-FG-LOT1',40,8,40,0,0,
   NULL,NULL,(SELECT id::text FROM work_orders WHERE "workOrderNumber"='WO-DEMO-0001'),'WO-DEMO-0001',NULL,NULL,
   (SELECT id::text FROM core_warehouses WHERE "warehouseCode"='WH-FG'),'Finished Goods Store','2025-11-18','2025-11-18 10:00:00','2025-11-18 12:30:00','Deepak Joshi',
   3,3,0,0,0,0,0,false,NULL,'Accept','demo-seed','2025-11-18 09:30:00','2025-11-19 10:00:00'),
  ('INS-DEMO-0007','Final - Gearbox Housing (WO-DEMO-0003)','Final','Completed','Failed','High',
   (SELECT id::text FROM qc_templates WHERE "templateCode"='TMPL-FINAL' LIMIT 1),'TMPL-FINAL','Final Inspection',
   (SELECT id::text FROM items WHERE "itemCode"='WIP-GBX-001'),'WIP-GBX-001','Gearbox Housing (Machined)','PCS','WO3-LOT1',60,10,52,0,8,
   NULL,NULL,(SELECT id::text FROM work_orders WHERE "workOrderNumber"='WO-DEMO-0003'),'WO-DEMO-0003',NULL,NULL,
   (SELECT id::text FROM core_warehouses WHERE "warehouseCode"='WH-WIP'),'Work in Progress','2026-03-05','2026-03-05 09:00:00','2026-03-05 13:00:00','Kiran Reddy',
   3,2,1,8,8,0,13.33,true,'NCR-DEMO-0002','Rework','demo-seed','2026-03-05 08:30:00','2026-03-05 13:30:00'),
  ('INS-DEMO-0008','In-Process - Drive Shaft Welds (WO-DEMO-0004)','In-Process','Completed','Failed','Urgent',
   (SELECT id::text FROM qc_templates WHERE "templateCode"='TMPL-WELD' LIMIT 1),'TMPL-WELD','Weld Inspection',
   (SELECT id::text FROM items WHERE "itemCode"='WIP-SFT-001'),'WIP-SFT-001','Drive Shaft Assembly (WIP)','PCS','WO4-LOT1',80,16,71,3,6,
   NULL,NULL,(SELECT id::text FROM work_orders WHERE "workOrderNumber"='WO-DEMO-0004'),'WO-DEMO-0004',NULL,NULL,
   (SELECT id::text FROM core_warehouses WHERE "warehouseCode"='WH-WIP'),'Work in Progress','2026-05-14','2026-05-14 08:30:00','2026-05-14 12:00:00','Ganesh Patil',
   3,1,2,9,6,3,11.25,true,'NCR-DEMO-0003','Rework','demo-seed','2026-05-14 08:00:00','2026-05-14 12:30:00'),
  ('INS-DEMO-0009','Final - Precision Gearbox PG-50 (WO-DEMO-0005)','Final','Approved','Passed','High',
   (SELECT id::text FROM qc_templates WHERE "templateCode"='TMPL-FINAL' LIMIT 1),'TMPL-FINAL','Final Inspection',
   (SELECT id::text FROM items WHERE "itemCode"='FG-GBX-001'),'FG-GBX-001','Precision Gearbox PG-50','PCS','WO5-FG-LOT1',15,5,15,0,0,
   NULL,NULL,(SELECT id::text FROM work_orders WHERE "workOrderNumber"='WO-DEMO-0005'),'WO-DEMO-0005',NULL,NULL,
   (SELECT id::text FROM core_warehouses WHERE "warehouseCode"='WH-FG'),'Finished Goods Store','2026-06-20','2026-06-20 09:00:00','2026-06-20 11:30:00','Kiran Reddy',
   3,3,0,0,0,0,0,false,NULL,'Accept','demo-seed','2026-06-20 08:30:00','2026-06-22 09:00:00'),
  ('INS-DEMO-0010','Final - Centrifugal Pump CP-200 (WO-DEMO-0002)','Final','In Progress','Pending','Normal',
   (SELECT id::text FROM qc_templates WHERE "templateCode"='TMPL-FINAL' LIMIT 1),'TMPL-FINAL','Final Inspection',
   (SELECT id::text FROM items WHERE "itemCode"='FG-PMP-001'),'FG-PMP-001','Centrifugal Pump CP-200','PCS','WO2-FG-LOT1',25,5,0,0,0,
   NULL,NULL,(SELECT id::text FROM work_orders WHERE "workOrderNumber"='WO-DEMO-0002'),'WO-DEMO-0002',NULL,NULL,
   (SELECT id::text FROM core_warehouses WHERE "warehouseCode"='WH-FG'),'Finished Goods Store','2026-09-08','2026-09-08 10:00:00',NULL,'Deepak Joshi',
   3,0,0,0,0,0,0,false,NULL,NULL,'demo-seed','2026-09-08 09:30:00','2026-09-08 10:00:00');

-- ============ QUALITY: INSPECTION RESULTS (30 — 3 per inspection) ============
INSERT INTO inspection_results
  ("inspectionId","qcParameterId","parameterCode","parameterName","parameterType",sequence,
   "measuredValue","numericValue",uom,"lowerSpecLimit","upperSpecLimit",status,"isWithinSpec",
   "hasDefect","defectType","measuringInstrument","measuredBy","requiresRework","requiresNCR",
   remarks,"createdBy","createdAt","updatedAt")
VALUES
  ((SELECT id FROM inspections WHERE "inspectionNumber"='INS-DEMO-0001'),(SELECT id::text FROM qc_parameters WHERE "parameterCode"='DIM-THK' LIMIT 1),'DIM-THK','Thickness','Dimensional',1,'2.02',2.02,'MM',1.9,2.1,'Pass',true,false,NULL,'Digital Micrometer','Kiran Reddy',false,false,'Within tolerance.','demo-seed','2025-10-06 10:00:00','2025-10-06 10:00:00'),
  ((SELECT id FROM inspections WHERE "inspectionNumber"='INS-DEMO-0001'),(SELECT id::text FROM qc_parameters WHERE "parameterCode"='DIM-WID' LIMIT 1),'DIM-WID','Width','Dimensional',2,'1250.5',1250.5,'MM',1248,1252,'Pass',true,false,NULL,'Steel Tape','Kiran Reddy',false,false,NULL,'demo-seed','2025-10-06 10:15:00','2025-10-06 10:15:00'),
  ((SELECT id FROM inspections WHERE "inspectionNumber"='INS-DEMO-0001'),(SELECT id::text FROM qc_parameters WHERE "parameterCode"='VIS-SURF' LIMIT 1),'VIS-SURF','Surface Finish','Visual',3,'OK',NULL,NULL,NULL,NULL,'Pass',true,false,NULL,'Visual','Kiran Reddy',false,false,'No rust or scale.','demo-seed','2025-10-06 10:30:00','2025-10-06 10:30:00'),
  ((SELECT id FROM inspections WHERE "inspectionNumber"='INS-DEMO-0002'),(SELECT id::text FROM qc_parameters WHERE "parameterCode"='DIM-DIA' LIMIT 1),'DIM-DIA','Diameter','Dimensional',1,'25.08',25.08,'MM',24.99,25.01,'Fail',false,true,'DEF-DIM','Bore Gauge','Deepak Joshi',false,true,'Bore diameter oversize on 9 of 50 samples.','demo-seed','2025-11-03 10:45:00','2025-11-03 10:45:00'),
  ((SELECT id FROM inspections WHERE "inspectionNumber"='INS-DEMO-0002'),(SELECT id::text FROM qc_parameters WHERE "parameterCode"='VIS-SCRATCH' LIMIT 1),'VIS-SCRATCH','No Scratches','Visual',2,'Corrosion spots',NULL,NULL,NULL,NULL,'Fail',false,true,'DEF-RUST','Visual','Deepak Joshi',false,true,'Surface corrosion on 5 samples.','demo-seed','2025-11-03 11:15:00','2025-11-03 11:15:00'),
  ((SELECT id FROM inspections WHERE "inspectionNumber"='INS-DEMO-0002'),(SELECT id::text FROM qc_parameters WHERE "parameterCode"='FUNC-FIT' LIMIT 1),'FUNC-FIT','Fitment Check','Functional',3,'OK',NULL,NULL,NULL,NULL,'Pass',true,false,NULL,'Test Mandrel','Deepak Joshi',false,false,NULL,'demo-seed','2025-11-03 11:45:00','2025-11-03 11:45:00'),
  ((SELECT id FROM inspections WHERE "inspectionNumber"='INS-DEMO-0003'),(SELECT id::text FROM qc_parameters WHERE "parameterCode"='DIM-DIA' LIMIT 1),'DIM-DIA','Diameter','Dimensional',1,'2.51',2.51,'MM',2.45,2.55,'Pass',true,false,NULL,'Digital Micrometer','Kiran Reddy',false,false,NULL,'demo-seed','2025-12-01 09:30:00','2025-12-01 09:30:00'),
  ((SELECT id FROM inspections WHERE "inspectionNumber"='INS-DEMO-0003'),(SELECT id::text FROM qc_parameters WHERE "parameterCode"='VIS-SURF' LIMIT 1),'VIS-SURF','Surface Finish','Visual',2,'OK',NULL,NULL,NULL,NULL,'Pass',true,false,NULL,'Visual','Kiran Reddy',false,false,'Bright finish, no kinks.','demo-seed','2025-12-01 09:50:00','2025-12-01 09:50:00'),
  ((SELECT id FROM inspections WHERE "inspectionNumber"='INS-DEMO-0003'),(SELECT id::text FROM qc_parameters WHERE "parameterCode"='FUNC-OP' LIMIT 1),'FUNC-OP','Operational Test','Functional',3,'Conductivity OK',NULL,NULL,NULL,NULL,'Pass',true,false,NULL,'Conductivity Meter','Kiran Reddy',false,false,NULL,'demo-seed','2025-12-01 10:10:00','2025-12-01 10:10:00'),
  ((SELECT id FROM inspections WHERE "inspectionNumber"='INS-DEMO-0004'),(SELECT id::text FROM qc_parameters WHERE "parameterCode"='FUNC-OP' LIMIT 1),'FUNC-OP','Operational Test','Functional',1,'Concentration 4.8 pct',4.8,'PCT',4.5,5.5,'Pass',true,false,NULL,'Refractometer','Kiran Reddy',false,false,NULL,'demo-seed','2026-02-10 11:15:00','2026-02-10 11:15:00'),
  ((SELECT id FROM inspections WHERE "inspectionNumber"='INS-DEMO-0004'),(SELECT id::text FROM qc_parameters WHERE "parameterCode"='VIS-COLOR' LIMIT 1),'VIS-COLOR','Color Match','Visual',2,'Slightly darker shade',NULL,NULL,NULL,NULL,'Warning',false,true,'DEF-WRONG','Visual','Kiran Reddy',false,false,'Shade variance vs reference sample; usable.','demo-seed','2026-02-10 11:30:00','2026-02-10 11:30:00'),
  ((SELECT id FROM inspections WHERE "inspectionNumber"='INS-DEMO-0004'),(SELECT id::text FROM qc_parameters WHERE "parameterCode"='VIS-SURF' LIMIT 1),'VIS-SURF','Surface Finish','Visual',3,'No sediment',NULL,NULL,NULL,NULL,'Pass',true,false,NULL,'Visual','Kiran Reddy',false,false,NULL,'demo-seed','2026-02-10 11:45:00','2026-02-10 11:45:00'),
  ((SELECT id FROM inspections WHERE "inspectionNumber"='INS-DEMO-0005'),(SELECT id::text FROM qc_parameters WHERE "parameterCode"='DIM-DIA' LIMIT 1),'DIM-DIA','Diameter','Dimensional',1,'20.01',20.01,'MM',19.95,20.05,'Pass',true,false,NULL,'Digital Vernier','Deepak Joshi',false,false,NULL,'demo-seed','2026-03-18 09:20:00','2026-03-18 09:20:00'),
  ((SELECT id FROM inspections WHERE "inspectionNumber"='INS-DEMO-0005'),(SELECT id::text FROM qc_parameters WHERE "parameterCode"='DIM-LEN' LIMIT 1),'DIM-LEN','Length','Dimensional',2,'3000',3000,'MM',2995,3005,'Pass',true,false,NULL,'Steel Tape','Deepak Joshi',false,false,NULL,'demo-seed','2026-03-18 09:40:00','2026-03-18 09:40:00'),
  ((SELECT id FROM inspections WHERE "inspectionNumber"='INS-DEMO-0005'),(SELECT id::text FROM qc_parameters WHERE "parameterCode"='VIS-SURF' LIMIT 1),'VIS-SURF','Surface Finish','Visual',3,'OK',NULL,NULL,NULL,NULL,'Pass',true,false,NULL,'Visual','Deepak Joshi',false,false,NULL,'demo-seed','2026-03-18 10:00:00','2026-03-18 10:00:00'),
  ((SELECT id FROM inspections WHERE "inspectionNumber"='INS-DEMO-0006'),(SELECT id::text FROM qc_parameters WHERE "parameterCode"='FUNC-OP' LIMIT 1),'FUNC-OP','Operational Test','Functional',1,'No-load current 3.1A',3.1,'A',2.5,3.5,'Pass',true,false,NULL,'Clamp Meter','Deepak Joshi',false,false,'All 8 samples ran quiet.','demo-seed','2025-11-18 10:30:00','2025-11-18 10:30:00'),
  ((SELECT id FROM inspections WHERE "inspectionNumber"='INS-DEMO-0006'),(SELECT id::text FROM qc_parameters WHERE "parameterCode"='FUNC-FIT' LIMIT 1),'FUNC-FIT','Fitment Check','Functional',2,'Base holes OK',NULL,NULL,NULL,NULL,'Pass',true,false,NULL,'Fixture Gauge','Deepak Joshi',false,false,NULL,'demo-seed','2025-11-18 11:00:00','2025-11-18 11:00:00'),
  ((SELECT id FROM inspections WHERE "inspectionNumber"='INS-DEMO-0006'),(SELECT id::text FROM qc_parameters WHERE "parameterCode"='VIS-COLOR' LIMIT 1),'VIS-COLOR','Color Match','Visual',3,'RAL 7035 OK',NULL,NULL,NULL,NULL,'Pass',true,false,NULL,'Visual','Deepak Joshi',false,false,NULL,'demo-seed','2025-11-18 11:30:00','2025-11-18 11:30:00'),
  ((SELECT id FROM inspections WHERE "inspectionNumber"='INS-DEMO-0007'),(SELECT id::text FROM qc_parameters WHERE "parameterCode"='DIM-DIA' LIMIT 1),'DIM-DIA','Diameter','Dimensional',1,'80.14',80.14,'MM',80.00,80.05,'Fail',false,true,'DEF-DIM','CMM','Kiran Reddy',true,true,'Bearing bore oversize on 8 housings.','demo-seed','2026-03-05 10:00:00','2026-03-05 10:00:00'),
  ((SELECT id FROM inspections WHERE "inspectionNumber"='INS-DEMO-0007'),(SELECT id::text FROM qc_parameters WHERE "parameterCode"='VIS-SURF' LIMIT 1),'VIS-SURF','Surface Finish','Visual',2,'Ra 1.4',1.4,'RA',NULL,1.6,'Pass',true,false,NULL,'Surface Tester','Kiran Reddy',false,false,NULL,'demo-seed','2026-03-05 11:00:00','2026-03-05 11:00:00'),
  ((SELECT id FROM inspections WHERE "inspectionNumber"='INS-DEMO-0007'),(SELECT id::text FROM qc_parameters WHERE "parameterCode"='DIM-LEN' LIMIT 1),'DIM-LEN','Length','Dimensional',3,'210.02',210.02,'MM',209.9,210.1,'Pass',true,false,NULL,'Height Gauge','Kiran Reddy',false,false,NULL,'demo-seed','2026-03-05 12:00:00','2026-03-05 12:00:00'),
  ((SELECT id FROM inspections WHERE "inspectionNumber"='INS-DEMO-0008'),(SELECT id::text FROM qc_parameters WHERE "parameterCode"='VIS-SURF' LIMIT 1),'VIS-SURF','Surface Finish','Visual',1,'Porosity clusters',NULL,NULL,NULL,NULL,'Fail',false,true,'DEF-WELD','Visual + DPT','Ganesh Patil',true,true,'Porosity in 6 weld seams.','demo-seed','2026-05-14 09:15:00','2026-05-14 09:15:00'),
  ((SELECT id FROM inspections WHERE "inspectionNumber"='INS-DEMO-0008'),(SELECT id::text FROM qc_parameters WHERE "parameterCode"='DIM-LEN' LIMIT 1),'DIM-LEN','Length','Dimensional',2,'452.6',452.6,'MM',449,451,'Fail',false,true,'DEF-DIM','Steel Rule','Ganesh Patil',true,true,'Weld distortion pushed length over limit on 3 units.','demo-seed','2026-05-14 10:15:00','2026-05-14 10:15:00'),
  ((SELECT id FROM inspections WHERE "inspectionNumber"='INS-DEMO-0008'),(SELECT id::text FROM qc_parameters WHERE "parameterCode"='MAT-HARD' LIMIT 1),'MAT-HARD','Hardness','Mechanical',3,'42',42,'HRC',38,45,'Pass',true,false,NULL,'Hardness Tester','Ganesh Patil',false,false,NULL,'demo-seed','2026-05-14 11:15:00','2026-05-14 11:15:00'),
  ((SELECT id FROM inspections WHERE "inspectionNumber"='INS-DEMO-0009'),(SELECT id::text FROM qc_parameters WHERE "parameterCode"='FUNC-OP' LIMIT 1),'FUNC-OP','Operational Test','Functional',1,'Backlash 0.05mm',0.05,'MM',NULL,0.08,'Pass',true,false,NULL,'Dial Indicator','Kiran Reddy',false,false,'Smooth engagement across ratios.','demo-seed','2026-06-20 09:30:00','2026-06-20 09:30:00'),
  ((SELECT id FROM inspections WHERE "inspectionNumber"='INS-DEMO-0009'),(SELECT id::text FROM qc_parameters WHERE "parameterCode"='MAT-HARD' LIMIT 1),'MAT-HARD','Hardness','Mechanical',2,'58',58,'HRC',55,62,'Pass',true,false,NULL,'Hardness Tester','Kiran Reddy',false,false,NULL,'demo-seed','2026-06-20 10:15:00','2026-06-20 10:15:00'),
  ((SELECT id FROM inspections WHERE "inspectionNumber"='INS-DEMO-0009'),(SELECT id::text FROM qc_parameters WHERE "parameterCode"='VIS-SURF' LIMIT 1),'VIS-SURF','Surface Finish','Visual',3,'OK',NULL,NULL,NULL,NULL,'Pass',true,false,NULL,'Visual','Kiran Reddy',false,false,NULL,'demo-seed','2026-06-20 11:00:00','2026-06-20 11:00:00'),
  ((SELECT id FROM inspections WHERE "inspectionNumber"='INS-DEMO-0010'),(SELECT id::text FROM qc_parameters WHERE "parameterCode"='FUNC-OP' LIMIT 1),'FUNC-OP','Operational Test','Functional',1,NULL,NULL,NULL,NULL,NULL,'Pending',false,false,NULL,'Test Rig','Deepak Joshi',false,false,'Hydro test scheduled.','demo-seed','2026-09-08 10:15:00','2026-09-08 10:15:00'),
  ((SELECT id FROM inspections WHERE "inspectionNumber"='INS-DEMO-0010'),(SELECT id::text FROM qc_parameters WHERE "parameterCode"='DIM-DIA' LIMIT 1),'DIM-DIA','Diameter','Dimensional',2,NULL,NULL,'MM',NULL,NULL,'Pending',false,false,NULL,'Bore Gauge','Deepak Joshi',false,false,NULL,'demo-seed','2026-09-08 10:20:00','2026-09-08 10:20:00'),
  ((SELECT id FROM inspections WHERE "inspectionNumber"='INS-DEMO-0010'),(SELECT id::text FROM qc_parameters WHERE "parameterCode"='VIS-COLOR' LIMIT 1),'VIS-COLOR','Color Match','Visual',3,NULL,NULL,NULL,NULL,NULL,'Pending',false,false,NULL,'Visual','Deepak Joshi',false,false,NULL,'demo-seed','2026-09-08 10:25:00','2026-09-08 10:25:00');

-- ============ QUALITY: NCRS (5 — summary register) ============
INSERT INTO ncrs
  ("ncrNumber",title,source,severity,status,description,"reportedBy","reportedDate","assignedTo",
   "containmentAction","rootCause","correctiveAction","closedDate","closedBy","createdAt","updatedAt")
VALUES
  ('NCR-DEMO-0001','Ball Bearing 6205 lot rejected at incoming','Incoming Inspection','major','closed',
   'Incoming lot BATCH-BRG-2511 (500 pcs) failed bore diameter and showed surface corrosion. Full lot rejected against INS-DEMO-0002.',
   'Deepak Joshi','2025-11-03','Suresh Patel','Lot quarantined in QC Hold Area; production switched to approved alternate stock.',
   'Supplier packaging allowed moisture ingress during monsoon transit; supplier grinding process drifted oversize.',
   'Lot returned to Industrial Components Ltd.; supplier 8D requested; incoming sampling tightened to Level II.',
   '2025-12-19','Deepak Joshi','2025-11-03 13:00:00','2025-12-19 15:00:00'),
  ('NCR-DEMO-0002','Gearbox housing bearing bore oversize','Final Inspection','major','in-progress',
   'Final inspection INS-DEMO-0007 on WO-DEMO-0003 found bearing bore oversize on 8 of 60 housings.',
   'Kiran Reddy','2026-03-05','Ganesh Patil','8 housings segregated and moved to rework queue.',
   'Boring bar insert wear not detected; tool life counter not configured on VMC-850.',
   'Rework by sleeving; enable tool life monitoring on CNC; add in-process bore check every 10 pcs.',
   NULL,NULL,'2026-03-05 14:00:00','2026-06-10 10:00:00'),
  ('NCR-DEMO-0003','Weld porosity on drive shaft assemblies','In-Process Inspection','critical','in-progress',
   'In-process weld inspection INS-DEMO-0008 on WO-DEMO-0004 found porosity clusters in 6 assemblies and distortion in 3.',
   'Ganesh Patil','2026-05-14','Ganesh Patil','Welding on WS-03 halted; affected assemblies tagged and held.',
   'Shielding gas flow inconsistent; expired welder qualification on WS-03 (see AF-DEMO-0007).',
   'Requalify welder; verify gas flow meters; rework porosity by gouging and re-welding per WPS-07.',
   NULL,NULL,'2026-05-14 13:00:00','2026-07-01 09:00:00'),
  ('NCR-DEMO-0004','Paint finish complaint - Golden Spoon order','Customer Complaint','minor','open',
   'Customer reported orange peel and colour mismatch on 2 motor canopies delivered under SO-DEMO-0002.',
   'Priya Sharma','2026-04-08','Kiran Reddy','Replacement canopies offered; photos collected from customer.',
   NULL,NULL,NULL,NULL,'2026-04-08 11:00:00','2026-04-15 10:00:00'),
  ('NCR-DEMO-0005','Missing anchor bolt kits in shipment SHP-DEMO-0003','Dispatch Audit','minor','closed',
   'Two anchor bolt kits missing from crates in shipment SHP-DEMO-0003 against SO-DEMO-0003.',
   'Ravi Menon','2026-01-22','Ajay Pillai','Kits couriered to site within 48 hours.',
   'Packing checklist did not include loose hardware line items.',
   'Packing checklist revised to include hardware kits with photo evidence before crate closure.',
   '2026-02-10','Ravi Menon','2026-01-22 10:00:00','2026-02-10 16:00:00');

-- ============ QUALITY: NON-CONFORMANCES (5 — detailed records, mirror NCR numbers) ============
INSERT INTO non_conformances
  ("ncrNumber",title,description,"ncrType",status,severity,priority,
   "inspectionId","inspectionNumber","workOrderId","workOrderNumber","salesOrderNumber",
   "itemId","itemCode","itemName","batchNumber","affectedQuantity",uom,"quarantinedQuantity","scrapQuantity","reworkQuantity",
   "supplierId","supplierName","reportedByName","reportedDate","detectedDate","departmentName","defectCategory","defectType","defectCount",
   "immediateAction","immediateActionDate","rootCauseAnalysis","rootCauseMethod","isContained",
   disposition,"requiresCAPA","capaNumber","estimatedCost","actualCost","reworkCost","targetCloseDate",
   "closedBy","closedAt","createdBy","createdAt","updatedAt")
VALUES
  ('NCR-DEMO-0001','Ball Bearing 6205 incoming lot rejection',
   'Lot BATCH-BRG-2511 of 500 bearings failed bore diameter (9/50 oversize) and surface corrosion (5/50) at incoming inspection.',
   'Supplier','Closed','Major','High',
   (SELECT id::text FROM inspections WHERE "inspectionNumber"='INS-DEMO-0002'),'INS-DEMO-0002',NULL,NULL,NULL,
   (SELECT id::text FROM items WHERE "itemCode"='SP-BRG-001'),'SP-BRG-001','Ball Bearing 6205','BATCH-BRG-2511',500,'PCS',500,0,0,
   (SELECT id::text FROM vendors WHERE "vendorCode"='VND-002'),'Industrial Components Ltd.','Deepak Joshi','2025-11-03','2025-11-03','Quality Control','Dimensional','DEF-DIM',14,
   'Lot quarantined in QC Hold Area; supplier notified same day.','2025-11-03',
   'Supplier grinding process drift plus moisture ingress during transit.','5-Why',true,
   'Return to Supplier',true,'CAPA-DEMO-0001',85000,72000,0,'2025-12-31',
   'Deepak Joshi','2025-12-19 15:00:00','demo-seed','2025-11-03 13:00:00','2025-12-19 15:00:00'),
  ('NCR-DEMO-0002','Gearbox housing bearing bore oversize',
   '8 of 60 machined housings from WO-DEMO-0003 have bearing bore 80.14mm against limit 80.05mm.',
   'Product','CAPA In Progress','Major','High',
   (SELECT id::text FROM inspections WHERE "inspectionNumber"='INS-DEMO-0007'),'INS-DEMO-0007',
   (SELECT id::text FROM work_orders WHERE "workOrderNumber"='WO-DEMO-0003'),'WO-DEMO-0003',NULL,
   (SELECT id::text FROM items WHERE "itemCode"='WIP-GBX-001'),'WIP-GBX-001','Gearbox Housing (Machined)','WO3-LOT1',8,'PCS',8,0,8,
   NULL,NULL,'Kiran Reddy','2026-03-05','2026-03-05','Production','Dimensional','DEF-DIM',8,
   'Affected housings segregated to rework queue.','2026-03-05',
   'Boring insert wear undetected; tool life counter not configured on VMC-850.','Fishbone',true,
   'Rework',true,'CAPA-DEMO-0002',64000,0,38000,'2026-07-31',
   NULL,NULL,'demo-seed','2026-03-05 14:00:00','2026-06-10 10:00:00'),
  ('NCR-DEMO-0003','Weld porosity and distortion on drive shafts',
   'Porosity clusters in 6 assemblies and length distortion in 3 assemblies from WO-DEMO-0004 weld line.',
   'Process','Under Investigation','Critical','Urgent',
   (SELECT id::text FROM inspections WHERE "inspectionNumber"='INS-DEMO-0008'),'INS-DEMO-0008',
   (SELECT id::text FROM work_orders WHERE "workOrderNumber"='WO-DEMO-0004'),'WO-DEMO-0004',NULL,
   (SELECT id::text FROM items WHERE "itemCode"='WIP-SFT-001'),'WIP-SFT-001','Drive Shaft Assembly (WIP)','WO4-LOT1',9,'PCS',9,3,6,
   NULL,NULL,'Ganesh Patil','2026-05-14','2026-05-14','Production','Welding','DEF-WELD',9,
   'WS-03 stopped; assemblies tagged HOLD.','2026-05-14',
   'Shielding gas flow inconsistency plus expired welder qualification.','5-Why',true,
   'Rework',true,'CAPA-DEMO-0003',95000,0,52000,'2026-08-31',
   NULL,NULL,'demo-seed','2026-05-14 13:00:00','2026-07-01 09:00:00'),
  ('NCR-DEMO-0004','Customer complaint - paint finish on motor canopies',
   'Golden Spoon Franchises reported orange peel and colour mismatch on 2 canopies from SO-DEMO-0002.',
   'Customer Complaint','Submitted','Minor','Medium',
   NULL,NULL,NULL,NULL,'SO-DEMO-0002',
   (SELECT id::text FROM items WHERE "itemCode"='FG-MTR-001'),'FG-MTR-001','Industrial Motor 5HP',NULL,2,'PCS',0,0,2,
   NULL,NULL,'Priya Sharma','2026-04-08','2026-04-06','After Sales','Coating','DEF-PAINT',2,
   'Replacement canopies offered to customer.','2026-04-09',
   NULL,NULL,false,
   NULL,true,'CAPA-DEMO-0004',18000,0,0,'2026-06-30',
   NULL,NULL,'demo-seed','2026-04-08 11:00:00','2026-04-15 10:00:00'),
  ('NCR-DEMO-0005','Missing anchor bolt kits in export crates',
   'Dispatch audit found 2 anchor bolt kits missing from crates for SO-DEMO-0003 (shipment SHP-DEMO-0003).',
   'Documentation','Closed','Minor','Low',
   NULL,NULL,NULL,NULL,'SO-DEMO-0003',
   (SELECT id::text FROM items WHERE "itemCode"='SP-BLT-001'),'SP-BLT-001','V-Belt A68',NULL,2,'PCS',0,0,0,
   NULL,NULL,'Ravi Menon','2026-01-22','2026-01-21','Logistics','Packing','DEF-MISS',2,
   'Kits couriered to customer site within 48 hours.','2026-01-23',
   'Packing checklist missing loose hardware line items.','5-Why',true,
   'Use As Is',false,NULL,6000,5200,0,'2026-02-28',
   'Ravi Menon','2026-02-10 16:00:00','demo-seed','2026-01-22 10:00:00','2026-02-10 16:00:00');

-- ============ QUALITY: CAPAS (6) ============
INSERT INTO capas
  ("capaNumber",title,description,status,priority,"capaType","ncrNumber","sourceType","sourceReference",
   "problemStatement","problemDetectedDate","rootCauseAnalysis","rootCauseMethod","containmentAction","containmentActionDate","isContained",
   "correctiveActionNumber","preventiveActionNumber","actionPlan","ownerName","departmentName",
   "assignedDate","targetDate","actualCompletionDate","isImplemented","isVerified","isEffective",
   "progressPercentage","estimatedCost","actualCost","requiresTraining","createdBy","createdAt","updatedAt")
VALUES
  ('CAPA-DEMO-0001','Supplier bearing quality escape','Eliminate recurrence of oversize and corroded bearings from Industrial Components Ltd.',
   'Closed','High','Combined','NCR-DEMO-0001','NCR','NCR-DEMO-0001',
   'Incoming bearing lot rejected 100 pct for bore oversize and corrosion.','2025-11-03',
   'Supplier grinding drift and inadequate VCI packaging for monsoon transit.','8D',
   'Lot quarantined and returned; alternate stock issued.','2025-11-03',true,
   'CA-DEMO-0001','PA-DEMO-0001','Supplier 8D, VCI packaging mandate, tightened incoming sampling for 3 lots.','Suresh Patel','Procurement',
   '2025-11-05','2025-12-31','2025-12-18',true,true,true,
   100,25000,21000,false,'demo-seed','2025-11-05 10:00:00','2026-01-15 09:00:00'),
  ('CAPA-DEMO-0002','CNC tool wear detection gap','Prevent bore oversize caused by undetected boring insert wear on VMC-850.',
   'In Progress','High','Corrective','NCR-DEMO-0002','NCR','NCR-DEMO-0002',
   '8 of 60 gearbox housings machined oversize before detection at final inspection.','2026-03-05',
   'No tool life counter configured; in-process bore check interval too wide.','Fishbone',
   'Rework queue established; 100 pct bore check on remaining lot.','2026-03-06',true,
   'CA-DEMO-0002','PA-DEMO-0002','Configure tool life monitoring, add bore check every 10 pcs, train setters.','Ganesh Patil','Production',
   '2026-03-10','2026-07-31',NULL,false,false,false,
   65,40000,18000,true,'demo-seed','2026-03-10 09:00:00','2026-06-10 10:00:00'),
  ('CAPA-DEMO-0003','Weld process control breakdown','Address systemic weld porosity causes on drive shaft line.',
   'In Progress','Critical','Combined','NCR-DEMO-0003','NCR','NCR-DEMO-0003',
   'Porosity and distortion in 9 of 80 drive shaft assemblies.','2026-05-14',
   'Unverified gas flow meters and lapsed welder qualification.','5-Why',
   'WS-03 halted; welder reassigned.','2026-05-14',true,
   'CA-DEMO-0003','PA-DEMO-0003','Requalify welders, add gas flow verification to calibration master list, revise WPS-07 audit cadence.','Ganesh Patil','Production',
   '2026-05-20','2026-08-31',NULL,false,false,false,
   45,60000,24000,true,'demo-seed','2026-05-20 09:00:00','2026-07-01 09:00:00'),
  ('CAPA-DEMO-0004','Paint booth colour control','Stop colour mismatch and orange peel escapes on powder coated canopies.',
   'Approved','Medium','Corrective','NCR-DEMO-0004','Customer Complaint','NCR-DEMO-0004',
   'Customer received 2 canopies with visible orange peel and shade mismatch.','2026-04-08',
   'Booth humidity uncontrolled during batch change; no retained master shade panel at line.','5-Why',
   'Replacement canopies dispatched.','2026-04-12',true,
   'CA-DEMO-0004',NULL,'Install hygrometer interlock, issue master shade panels, add pre-dispatch canopy visual gate.','Kiran Reddy','Quality Control',
   '2026-04-20','2026-07-15',NULL,false,false,false,
   30,35000,0,true,'demo-seed','2026-04-20 10:00:00','2026-05-05 11:00:00'),
  ('CAPA-DEMO-0005','Calibration recall system failure','Ensure no measuring instrument stays in use past calibration due date.',
   'Verified','High','Corrective',NULL,'Audit Finding','AF-DEMO-0001',
   'Two micrometers found in use with expired calibration during internal audit.','2025-11-11',
   'Calibration recall tracked on spreadsheet with no owner after staff change.','5-Why',
   'Expired instruments quarantined and recalibrated.','2025-11-12',true,
   'CA-DEMO-0005','PA-DEMO-0004','Move calibration schedule into CMMS with automatic recall alerts 15 days ahead.','Kiran Reddy','Quality Control',
   '2025-11-15','2025-12-31','2025-12-22',true,true,true,
   100,15000,13500,false,'demo-seed','2025-11-15 09:00:00','2026-02-12 10:00:00'),
  ('CAPA-DEMO-0006','Incoming material preservation control','Protect moisture-sensitive incoming stock from outdoor storage damage.',
   'Submitted','Medium','Preventive',NULL,'Audit Finding','AF-DEMO-0005',
   'Coated sheets stored outdoors at supplier without humidity control.','2026-01-21',
   'No documented preservation requirement flowed down to supplier contracts.','Fishbone',
   NULL,NULL,false,
   'CA-DEMO-0006','PA-DEMO-0005','Add preservation clause to supplier agreements; joint storage audit; covered storage requirement.','Suresh Patel','Procurement',
   '2026-02-25','2026-06-30',NULL,false,false,false,
   20,30000,0,false,'demo-seed','2026-02-25 10:00:00','2026-03-15 09:00:00');

-- ============ QUALITY: CORRECTIVE ACTIONS (6) ============
INSERT INTO corrective_actions
  ("caNumber",title,description,status,priority,"ncrNumber","capaNumber","sourceType",
   "problemStatement","rootCause","actionPlan","assignedToName","departmentName",
   "assignedDate","targetDate","actualCompletionDate","isImplemented","isVerified",
   "progressPercentage","estimatedCost","actualCost","requiresTraining","createdBy","createdAt","updatedAt")
VALUES
  ('CA-DEMO-0001','Return and replace rejected bearing lot','Return lot BATCH-BRG-2511 and obtain replacement with corrected grinding setup and VCI packaging.',
   'Closed','High','NCR-DEMO-0001','CAPA-DEMO-0001','NCR',
   'Full incoming bearing lot rejected.','Supplier grinding drift and packaging moisture ingress.',
   'Debit note raised, replacement lot inspected at supplier works before dispatch.','Suresh Patel','Procurement',
   '2025-11-05','2025-12-15','2025-12-12',true,true,100,12000,11000,false,'demo-seed','2025-11-05 10:30:00','2025-12-20 09:00:00'),
  ('CA-DEMO-0002','Enable tool life monitoring on VMC-850','Configure tool life counters and alarm limits for boring bars on VMC-850.',
   'In Progress','High','NCR-DEMO-0002','CAPA-DEMO-0002','NCR',
   'Boring insert wear went undetected causing oversize bores.','Tool life counter not configured.',
   'OEM engineer to configure counters; setters trained; verification run of 100 housings.','Ganesh Patil','Production',
   '2026-03-10','2026-07-15',NULL,false,false,60,25000,15000,true,'demo-seed','2026-03-10 09:30:00','2026-06-10 10:00:00'),
  ('CA-DEMO-0003','Requalify WS-03 welder and verify gas flow','Requalify welder W-118 and verify all shielding gas flow meters.',
   'In Progress','Critical','NCR-DEMO-0003','CAPA-DEMO-0003','NCR',
   'Porosity from inconsistent shielding gas and lapsed qualification.','Gas flow meters unverified; qualification lapsed.',
   'Welder test coupons per ISO 9606; flow meters added to calibration list.','Ganesh Patil','Production',
   '2026-05-20','2026-07-31',NULL,false,false,50,20000,8000,true,'demo-seed','2026-05-20 09:30:00','2026-07-01 09:00:00'),
  ('CA-DEMO-0004','Paint booth humidity interlock','Install hygrometer with spray interlock above 70 pct RH and master shade panels at booth.',
   'Approved','Medium','NCR-DEMO-0004','CAPA-DEMO-0004','Customer Complaint',
   'Orange peel and colour mismatch on delivered canopies.','Uncontrolled booth humidity; no master shade reference.',
   'Procure and fit hygrometer interlock; laminate master shade panels; brief painters.','Kiran Reddy','Quality Control',
   '2026-04-20','2026-07-15',NULL,false,false,25,28000,0,true,'demo-seed','2026-04-20 10:30:00','2026-05-05 11:00:00'),
  ('CA-DEMO-0005','Migrate calibration recall to CMMS','Load all 142 instruments into CMMS with recall alerts and escalation.',
   'Closed','High',NULL,'CAPA-DEMO-0005','Audit Finding',
   'Instruments used past calibration due date.','Spreadsheet recall had no owner.',
   'CMMS module configured; alerts to QC inbox 15 days before due.','Kiran Reddy','Quality Control',
   '2025-11-15','2025-12-31','2025-12-22',true,true,100,10000,9500,false,'demo-seed','2025-11-15 09:30:00','2026-01-10 09:00:00'),
  ('CA-DEMO-0006','Supplier preservation clause rollout','Amend supplier quality agreements with covered storage and preservation requirements.',
   'Submitted','Medium',NULL,'CAPA-DEMO-0006','Audit Finding',
   'Moisture-sensitive stock stored outdoors at supplier.','No contractual preservation requirement.',
   'Legal review of clause; sign-off from top 10 material suppliers by June.','Suresh Patel','Procurement',
   '2026-02-25','2026-06-30',NULL,false,false,15,8000,0,false,'demo-seed','2026-02-25 10:30:00','2026-03-15 09:00:00');

-- ============ QUALITY: PREVENTIVE ACTIONS (5) ============
INSERT INTO preventive_actions
  ("paNumber",title,description,status,priority,"actionType","capaNumber","ncrNumber","sourceType",
   "riskOpportunity","potentialConsequences","riskLevel","riskScore","actionPlan","expectedBenefits",
   "assignedToName","departmentName","assignedDate","targetDate","actualCompletionDate",
   "isImplemented","isVerified","progressPercentage","estimatedCost","requiresTraining","createdBy","createdAt","updatedAt")
VALUES
  ('PA-DEMO-0001','Monsoon packaging standard for all metallic parts','Extend VCI packaging requirement to all corrosion-prone incoming parts, not just bearings.',
   'Implemented','Medium','Process Improvement','CAPA-DEMO-0001','NCR-DEMO-0001','NCR',
   'Other metallic components face same monsoon transit corrosion risk.','Repeat lot rejections and line stoppages.','Medium',9,
   'Publish packaging spec PS-014; audit top 5 metal part suppliers for compliance.','Fewer incoming rejections during monsoon quarters.',
   'Suresh Patel','Procurement','2025-12-01','2026-03-31','2026-03-20',true,false,90,15000,false,'demo-seed','2025-12-01 10:00:00','2026-03-25 09:00:00'),
  ('PA-DEMO-0002','Tool life monitoring on all CNC machines','Roll out tool life counters to remaining 6 CNC machines beyond VMC-850.',
   'In Progress','High','System Upgrade','CAPA-DEMO-0002','NCR-DEMO-0002','NCR',
   'Same wear-detection gap exists across the machine shop.','Dimensional escapes on other machined parts.','High',12,
   'Phased configuration by OEM; setter training per machine; monthly wear-trend review.','Early wear detection shop-wide.',
   'Ganesh Patil','Production','2026-04-01','2026-09-30',NULL,false,false,40,90000,true,'demo-seed','2026-04-01 09:00:00','2026-07-15 10:00:00'),
  ('PA-DEMO-0003','Welder qualification tracking dashboard','Automated expiry dashboard for all welder qualifications with 60-day advance alerts.',
   'In Progress','High','Process Improvement','CAPA-DEMO-0003','NCR-DEMO-0003','NCR',
   'Manual tracking allows qualifications to lapse unnoticed.','Non-qualified welding on critical joints.','High',12,
   'Build HR-linked dashboard; weekly review in production meeting.','Zero expired qualifications in active rosters.',
   'Meera Nair','HR','2026-06-01','2026-09-30',NULL,false,false,55,20000,false,'demo-seed','2026-06-01 09:00:00','2026-08-20 10:00:00'),
  ('PA-DEMO-0004','Preventive calibration coverage for process gauges','Add shop-floor process gauges (pressure, flow) to CMMS calibration recall.',
   'Verified','Medium','Preventive Maintenance','CAPA-DEMO-0005',NULL,'Audit Finding',
   'Process gauges were outside the calibration system scope.','Undetected out-of-spec process settings.','Medium',8,
   'Inventory all process gauges; assign calibration intervals; load into CMMS.','Complete measurement traceability.',
   'Kiran Reddy','Quality Control','2026-01-10','2026-03-31','2026-03-15',true,true,100,12000,false,'demo-seed','2026-01-10 09:00:00','2026-04-10 10:00:00'),
  ('PA-DEMO-0005','Covered storage expansion at receiving dock','Erect covered staging area at receiving dock to remove weather exposure window.',
   'Draft','Low','Risk Mitigation','CAPA-DEMO-0006',NULL,'Audit Finding',
   'Incoming pallets wait up to 4 hours in open yard before put-away.','Surface rust on incoming stock during rains.','Low',6,
   'Budget approval, fabricate 120 sqm canopy over dock staging lanes.','No weather-exposed staging of incoming stock.',
   'Ravi Menon','Logistics','2026-07-01','2026-12-31',NULL,false,false,5,450000,false,'demo-seed','2026-07-01 10:00:00','2026-07-01 10:00:00');

-- ============ QUALITY: QUALITY ALERTS (6) ============
INSERT INTO quality_alerts
  ("alertNumber",title,description,"alertType",severity,status,"sourceType","sourceReference",
   "inspectionNumber","ncrNumber","itemCode","itemName","departmentName","alertDate","alertTime","dueDate",
   "generatedByName","isAutoGenerated","assignedToName","requiresEscalation","isEscalated",
   "acknowledgedBy","acknowledgedAt","resolvedBy","resolvedAt","ncrGenerated","generatedNcrNumber",
   "notificationCount","createdBy","createdAt","updatedAt")
VALUES
  ('ALERT-DEMO-0001','Incoming rejection rate breach - bearings','Supplier rejection rate for SP-BRG-001 hit 100 pct on latest lot, breaching 5 pct threshold.',
   'Supplier Quality','High','Closed','Inspection','INS-DEMO-0002','INS-DEMO-0002','NCR-DEMO-0001','SP-BRG-001','Ball Bearing 6205','Quality Control',
   '2025-11-03','2025-11-03 12:45:00','2025-11-10','System',true,'Suresh Patel',true,true,
   'Suresh Patel','2025-11-03 14:00:00','Deepak Joshi','2025-12-19 15:30:00',true,'NCR-DEMO-0001',3,'demo-seed','2025-11-03 12:45:00','2025-12-19 15:30:00'),
  ('ALERT-DEMO-0002','Critical defect flag - gearbox housing bores','Major dimensional defects found at final inspection of WO-DEMO-0003; rework loop triggered.',
   'Critical Defect','High','In Progress','Inspection','INS-DEMO-0007','INS-DEMO-0007','NCR-DEMO-0002','WIP-GBX-001','Gearbox Housing (Machined)','Production',
   '2026-03-05','2026-03-05 13:15:00','2026-03-12','System',true,'Ganesh Patil',false,false,
   'Ganesh Patil','2026-03-05 15:00:00',NULL,NULL,true,'NCR-DEMO-0002',2,'demo-seed','2026-03-05 13:15:00','2026-06-10 10:00:00'),
  ('ALERT-DEMO-0003','Process out of control - weld porosity trend','Weld defect rate exceeded UCL for second consecutive week on drive shaft line.',
   'Process Out of Control','Critical','Action Required','Inspection','INS-DEMO-0008','INS-DEMO-0008','NCR-DEMO-0003','WIP-SFT-001','Drive Shaft Assembly (WIP)','Production',
   '2026-05-14','2026-05-14 12:15:00','2026-05-21','System',true,'Ganesh Patil',true,true,
   'Ganesh Patil','2026-05-14 13:30:00',NULL,NULL,true,'NCR-DEMO-0003',4,'demo-seed','2026-05-14 12:15:00','2026-07-01 09:00:00'),
  ('ALERT-DEMO-0004','Customer complaint logged - paint finish','Golden Spoon Franchises complaint on canopy finish auto-routed to quality.',
   'Customer Complaint','Medium','Investigating','Complaint','NCR-DEMO-0004',NULL,'NCR-DEMO-0004','FG-MTR-001','Industrial Motor 5HP','After Sales',
   '2026-04-08','2026-04-08 10:30:00','2026-04-22','Priya Sharma',false,'Kiran Reddy',false,false,
   'Kiran Reddy','2026-04-08 12:00:00',NULL,NULL,true,'NCR-DEMO-0004',2,'demo-seed','2026-04-08 10:30:00','2026-05-05 11:00:00'),
  ('ALERT-DEMO-0005','Inspection overdue - pump final inspection','Final inspection INS-DEMO-0010 for WO-DEMO-0002 passed its scheduled completion window.',
   'Inspection Overdue','Low','Acknowledged','Inspection','INS-DEMO-0010','INS-DEMO-0010',NULL,'FG-PMP-001','Centrifugal Pump CP-200','Quality Control',
   '2026-09-09','2026-09-09 08:00:00','2026-09-12','System',true,'Deepak Joshi',false,false,
   'Deepak Joshi','2026-09-09 09:15:00',NULL,NULL,false,NULL,1,'demo-seed','2026-09-09 08:00:00','2026-09-09 09:15:00'),
  ('ALERT-DEMO-0006','CAPA overdue risk - CNC tool monitoring','CAPA-DEMO-0002 progress at 65 pct with target date 2026-07-31 approaching.',
   'CAPA Overdue','Medium','Resolved','CAPA','CAPA-DEMO-0002',NULL,'NCR-DEMO-0002','WIP-GBX-001','Gearbox Housing (Machined)','Production',
   '2026-07-20','2026-07-20 08:00:00','2026-07-31','System',true,'Ganesh Patil',false,false,
   'Ganesh Patil','2026-07-20 10:00:00','Ganesh Patil','2026-07-28 17:00:00',false,NULL,2,'demo-seed','2026-07-20 08:00:00','2026-07-28 17:00:00');

-- ============ QUALITY: REWORK ITEMS (5) ============
INSERT INTO quality_rework_items
  ("reworkCode","defectId","projectId",component,"defectType",priority,"assignedTo",status,iterations,notes,"createdBy","createdAt","updatedAt")
VALUES
  ('RWK-DEMO-0001',(SELECT id::text FROM defect_codes WHERE code='DEF-DIM'),(SELECT id::text FROM work_orders WHERE "workOrderNumber"='WO-DEMO-0003'),
   'Gearbox Housing (Machined) - bearing bore','DEF-DIM','High','Ganesh Patil','In Progress',1,
   'Sleeve and re-bore 8 housings from NCR-DEMO-0002; 3 of 8 completed.','demo-seed','2026-03-06 09:00:00','2026-06-10 10:00:00'),
  ('RWK-DEMO-0002',(SELECT id::text FROM defect_codes WHERE code='DEF-WELD'),(SELECT id::text FROM work_orders WHERE "workOrderNumber"='WO-DEMO-0004'),
   'Drive Shaft Assembly - weld seams','DEF-WELD','Critical','Ganesh Patil','In Progress',2,
   'Gouge and re-weld porosity clusters per WPS-07; second iteration after DPT recheck.','demo-seed','2026-05-15 09:00:00','2026-07-01 09:00:00'),
  ('RWK-DEMO-0003',(SELECT id::text FROM defect_codes WHERE code='DEF-DIM'),(SELECT id::text FROM work_orders WHERE "workOrderNumber"='WO-DEMO-0004'),
   'Drive Shaft Assembly - length distortion','DEF-DIM','High','Ganesh Patil','Pending',0,
   'Straightening press queue for 3 distorted assemblies from INS-DEMO-0008.','demo-seed','2026-05-15 09:30:00','2026-05-15 09:30:00'),
  ('RWK-DEMO-0004',(SELECT id::text FROM defect_codes WHERE code='DEF-PAINT'),(SELECT id::text FROM work_orders WHERE "workOrderNumber"='WO-DEMO-0006'),
   'Motor canopy - powder coat finish','DEF-PAINT','Medium','Kiran Reddy','Completed',1,
   'Strip and recoat 2 replacement canopies for NCR-DEMO-0004; passed visual gate.','demo-seed','2026-04-15 10:00:00','2026-05-02 15:00:00'),
  ('RWK-DEMO-0005',(SELECT id::text FROM defect_codes WHERE code='DEF-SURF'),(SELECT id::text FROM work_orders WHERE "workOrderNumber"='WO-DEMO-0008'),
   'Gearbox Housing - mounting face scratches','DEF-SURF','Low','Amit Verma','Completed',1,
   'Polish out handling scratches on 4 housings before assembly release.','demo-seed','2026-08-05 09:00:00','2026-08-07 16:00:00');

-- ============ LOGISTICS: DRIVERS (6) ============
INSERT INTO logistics_drivers
  ("driverCode","firstName","lastName","fullName",status,"dateOfBirth",gender,"bloodGroup",email,"mobileNumber",
   "currentAddress",city,state,country,"licenseNumber","licenseType","licenseIssueDate","licenseExpiryDate","licensingAuthority",
   "joiningDate","transportCompanyId","transportCompanyName","employmentType",
   "currentVehicleId","currentVehicleNumber","experienceYears","totalTrips","totalDistanceCovered","safetyRating","isAvailable",
   "createdBy","createdAt","updatedAt")
VALUES
  ('DRV-DEMO-0001','Murugan','Selvam','Murugan Selvam','Active','1985-04-12','Male','B+','murugan.selvam@b3demo.in','+91-98430-10001',
   '12 Ganapathy Layout, Peelamedu','Coimbatore','Tamil Nadu','India','TN37-2005-0011234','Heavy Goods Motor Vehicle (HGMV)','2005-06-15','2027-06-14','RTO Coimbatore',
   '2015-03-01',(SELECT id::text FROM logistics_transport_companies WHERE "companyCode"='TC-OWN'),'Own Fleet','Permanent',
   (SELECT id::text FROM logistics_vehicles WHERE "vehicleCode"='VT-20FT'),'REF-VT-20FT',18,412,486000,4.8,true,
   'demo-seed','2025-10-01 09:00:00','2026-09-01 09:00:00'),
  ('DRV-DEMO-0002','Karthik','Raja','Karthik Raja','On Trip','1990-08-23','Male','O+','karthik.raja@b3demo.in','+91-98430-10002',
   '45 Avinashi Road, Hopes College','Coimbatore','Tamil Nadu','India','TN37-2011-0044567','Heavy Motor Vehicle (HMV)','2011-02-10','2026-12-09','RTO Coimbatore',
   '2018-07-15',(SELECT id::text FROM logistics_transport_companies WHERE "companyCode"='TC-OWN'),'Own Fleet','Permanent',
   (SELECT id::text FROM logistics_vehicles WHERE "vehicleCode"='VT-TATA407'),'REF-VT-TATA407',13,268,301000,4.6,false,
   'demo-seed','2025-10-01 09:00:00','2026-09-05 09:00:00'),
  ('DRV-DEMO-0003','Abdul','Rahman','Abdul Rahman','Active','1988-01-30','Male','A+','abdul.rahman@b3demo.in','+91-98430-10003',
   '8 Ukkadam Main Road','Coimbatore','Tamil Nadu','India','TN37-2009-0033221','Heavy Goods Motor Vehicle (HGMV)','2009-09-01','2029-08-31','RTO Coimbatore',
   '2016-01-10',(SELECT id::text FROM logistics_transport_companies WHERE "companyCode"='TC-OWN'),'Own Fleet','Permanent',
   (SELECT id::text FROM logistics_vehicles WHERE "vehicleCode"='VT-TRAILER'),'REF-VT-TRAILER',16,389,502000,4.9,true,
   'demo-seed','2025-10-01 09:00:00','2026-08-20 09:00:00'),
  ('DRV-DEMO-0004','Senthil','Kumar','Senthil Kumar','Active','1992-11-05','Male','AB+','senthil.kumar@b3demo.in','+91-98430-10004',
   '23 Mettupalayam Road','Coimbatore','Tamil Nadu','India','TN37-2013-0056789','Light Motor Vehicle (LMV)','2013-04-20','2033-04-19','RTO Coimbatore',
   '2020-06-01',(SELECT id::text FROM logistics_transport_companies WHERE "companyCode"='TC-OWN'),'Own Fleet','Contract',
   (SELECT id::text FROM logistics_vehicles WHERE "vehicleCode"='VT-VAN'),'REF-VT-VAN',11,190,142000,4.5,true,
   'demo-seed','2025-10-01 09:00:00','2026-07-11 09:00:00'),
  ('DRV-DEMO-0005','Joseph','Xavier','Joseph Xavier','On Leave','1983-06-17','Male','B-','joseph.xavier@b3demo.in','+91-98430-10005',
   '5 Race Course Road','Coimbatore','Tamil Nadu','India','TN37-2004-0022110','Heavy Motor Vehicle (HMV)','2004-12-01','2026-11-30','RTO Coimbatore',
   '2014-02-15',(SELECT id::text FROM logistics_transport_companies WHERE "companyCode"='TC-OWN'),'Own Fleet','Permanent',
   (SELECT id::text FROM logistics_vehicles WHERE "vehicleCode"='VT-14FT'),'REF-VT-14FT',20,455,538000,4.7,false,
   'demo-seed','2025-10-01 09:00:00','2026-09-02 09:00:00'),
  ('DRV-DEMO-0006','Prakash','Mani','Prakash Mani','Active','1995-02-09','Male','O-','prakash.mani@b3demo.in','+91-98430-10006',
   '67 Singanallur Bus Stand Road','Coimbatore','Tamil Nadu','India','TN37-2016-0077332','Light Motor Vehicle (LMV)','2016-08-05','2036-08-04','RTO Coimbatore',
   '2022-04-01',(SELECT id::text FROM logistics_transport_companies WHERE "companyCode"='TC-OWN'),'Own Fleet','Contract',
   (SELECT id::text FROM logistics_vehicles WHERE "vehicleCode"='VT-BIKE'),'REF-VT-BIKE',8,95,38000,4.4,true,
   'demo-seed','2025-10-01 09:00:00','2026-06-18 09:00:00');

-- ============ LOGISTICS: ROUTES (6) ============
INSERT INTO logistics_routes
  ("routeCode","routeName","routeType",status,
   "originName","originAddress","originCity","originState","originCountry",
   "destinationName","destinationAddress","destinationCity","destinationState","destinationCountry",
   "totalDistance","distanceUnit","estimatedDurationMinutes","numberOfStops",
   "hasTollPlaza","numberOfTollPlazas","estimatedTollCharges","trafficDensity",
   "estimatedFuelCost","estimatedTotalCost","totalTripsCompleted","lastUsedDate",
   description,"createdBy","createdAt","updatedAt")
VALUES
  ('RT-DEMO-0001','Coimbatore Factory to Chennai Port','Direct','Active',
   'B3 Factory','SF 214 Avinashi Road, Peelamedu','Coimbatore','Tamil Nadu','India',
   'Chennai Port (INMAA)','Rajaji Salai, Chennai Port Trust','Chennai','Tamil Nadu','India',
   510,'km',600,0,true,6,1450,'High',9200,14500,42,'2026-08-28',
   'Primary export corridor for sea shipments via Chennai Port.','demo-seed','2025-10-01 10:00:00','2026-08-28 09:00:00'),
  ('RT-DEMO-0002','Coimbatore Factory to JNPT Mumbai','Direct','Active',
   'B3 Factory','SF 214 Avinashi Road, Peelamedu','Coimbatore','Tamil Nadu','India',
   'Jawaharlal Nehru Port (INNSA)','JNPT Township, Uran','Navi Mumbai','Maharashtra','India',
   1240,'km',1500,1,true,14,3800,'High',22400,34500,11,'2026-07-14',
   'West coast export corridor for US East Coast sailings.','demo-seed','2025-10-01 10:00:00','2026-07-14 09:00:00'),
  ('RT-DEMO-0003','Coimbatore Factory to Bengaluru Air Cargo','Direct','Active',
   'B3 Factory','SF 214 Avinashi Road, Peelamedu','Coimbatore','Tamil Nadu','India',
   'BLR Air Cargo Terminal','Kempegowda Intl Airport','Bengaluru','Karnataka','India',
   365,'km',420,0,true,4,900,'Medium',6600,10200,9,'2026-01-18',
   'Air freight feeder for urgent export consignments.','demo-seed','2025-10-01 10:00:00','2026-01-18 09:00:00'),
  ('RT-DEMO-0004','Coimbatore Factory to Kochi Port','Direct','Active',
   'B3 Factory','SF 214 Avinashi Road, Peelamedu','Coimbatore','Tamil Nadu','India',
   'Cochin Port','Willingdon Island','Kochi','Kerala','India',
   195,'km',300,0,true,2,420,'Medium',3500,5600,7,'2026-05-30',
   'Alternate southern port for LCL consignments.','demo-seed','2025-10-01 10:00:00','2026-05-30 09:00:00'),
  ('RT-DEMO-0005','Coimbatore City Distribution Loop','Multi-stop','Active',
   'B3 Main Stores','SF 214 Avinashi Road, Peelamedu','Coimbatore','Tamil Nadu','India',
   'Coimbatore City Customers','Gandhipuram - RS Puram - Singanallur loop','Coimbatore','Tamil Nadu','India',
   65,'km',240,6,false,0,0,'High',1200,2200,58,'2026-09-06',
   'Daily local delivery loop for spares and service parts.','demo-seed','2025-10-01 10:00:00','2026-09-06 09:00:00'),
  ('RT-DEMO-0006','Coimbatore Factory to Mundra Port','Direct','Active',
   'B3 Factory','SF 214 Avinashi Road, Peelamedu','Coimbatore','Tamil Nadu','India',
   'Mundra Port (INMUN)','Mundra SEZ','Mundra','Gujarat','India',
   1890,'km',2280,2,true,19,5600,'Medium',34000,52000,3,'2026-04-22',
   'Long-haul corridor for consolidated container exports.','demo-seed','2025-10-01 10:00:00','2026-04-22 09:00:00');

-- ============ LOGISTICS: TRIPS (6 — factory-to-port road legs) ============
INSERT INTO logistics_trips
  ("tripNumber","tripType",status,"vehicleId","driverId","routeId",
   "originName","originAddress","originCity",
   "destinationName","destinationAddress","destinationCity",
   "plannedStartTime","actualStartTime","plannedEndTime","actualEndTime",
   "estimatedDurationMinutes","actualDurationMinutes","plannedDistance","actualDistance",
   "odometerStart","odometerEnd","loadWeight","numberOfShipments",
   "fuelCost","tollCharges","driverAllowance","totalExpenses","isOnTime","isDeliveryConfirmed","deliveredToName",
   "createdBy","createdAt","updatedAt")
VALUES
  ('TRIP-DEMO-0001','Delivery','Completed',
   (SELECT id FROM logistics_vehicles WHERE "vehicleCode"='VT-20FT'),(SELECT id FROM logistics_drivers WHERE "driverCode"='DRV-DEMO-0001'),(SELECT id FROM logistics_routes WHERE "routeCode"='RT-DEMO-0001'),
   'B3 Factory','SF 214 Avinashi Road, Peelamedu','Coimbatore','Chennai Port (INMAA)','Rajaji Salai, Chennai Port Trust','Chennai',
   '2025-10-14 06:00:00','2025-10-14 06:10:00','2025-10-14 16:00:00','2025-10-14 15:40:00',600,570,510,514,
   84210,84724,8200,1,9350,1450,1500,12300,true,true,'Chennai Port CFS - Gate 4',
   'demo-seed','2025-10-12 10:00:00','2025-10-15 09:00:00'),
  ('TRIP-DEMO-0002','Delivery','Completed',
   (SELECT id FROM logistics_vehicles WHERE "vehicleCode"='VT-TRAILER'),(SELECT id FROM logistics_drivers WHERE "driverCode"='DRV-DEMO-0003'),(SELECT id FROM logistics_routes WHERE "routeCode"='RT-DEMO-0002'),
   'B3 Factory','SF 214 Avinashi Road, Peelamedu','Coimbatore','Jawaharlal Nehru Port (INNSA)','JNPT Township, Uran','Navi Mumbai',
   '2025-12-08 05:00:00','2025-12-08 05:05:00','2025-12-09 06:00:00','2025-12-09 08:30:00',1500,1645,1240,1252,
   121300,122552,11400,1,22800,3800,3000,30100,false,true,'JNPT CFS - Speedy Cargo',
   'demo-seed','2025-12-05 10:00:00','2025-12-10 09:00:00'),
  ('TRIP-DEMO-0003','Delivery','Completed',
   (SELECT id FROM logistics_vehicles WHERE "vehicleCode"='VT-TATA407'),(SELECT id FROM logistics_drivers WHERE "driverCode"='DRV-DEMO-0002'),(SELECT id FROM logistics_routes WHERE "routeCode"='RT-DEMO-0003'),
   'B3 Factory','SF 214 Avinashi Road, Peelamedu','Coimbatore','BLR Air Cargo Terminal','Kempegowda Intl Airport','Bengaluru',
   '2026-01-16 04:00:00','2026-01-16 04:00:00','2026-01-16 11:00:00','2026-01-16 10:35:00',420,395,365,368,
   56110,56478,2100,1,6700,900,1200,9100,true,true,'BLR Cargo Village - AAI Counter',
   'demo-seed','2026-01-14 10:00:00','2026-01-17 09:00:00'),
  ('TRIP-DEMO-0004','Delivery','Completed',
   (SELECT id FROM logistics_vehicles WHERE "vehicleCode"='VT-20FT'),(SELECT id FROM logistics_drivers WHERE "driverCode"='DRV-DEMO-0001'),(SELECT id FROM logistics_routes WHERE "routeCode"='RT-DEMO-0001'),
   'B3 Factory','SF 214 Avinashi Road, Peelamedu','Coimbatore','Chennai Port (INMAA)','Rajaji Salai, Chennai Port Trust','Chennai',
   '2026-02-20 06:00:00','2026-02-20 06:20:00','2026-02-20 16:00:00','2026-02-20 16:50:00',600,630,510,516,
   89040,89556,9600,1,9500,1450,1500,12800,false,true,'Chennai Port CFS - Gate 4',
   'demo-seed','2026-02-18 10:00:00','2026-02-21 09:00:00'),
  ('TRIP-DEMO-0005','Delivery','Completed',
   (SELECT id FROM logistics_vehicles WHERE "vehicleCode"='VT-TRAILER'),(SELECT id FROM logistics_drivers WHERE "driverCode"='DRV-DEMO-0003'),(SELECT id FROM logistics_routes WHERE "routeCode"='RT-DEMO-0001'),
   'B3 Factory','SF 214 Avinashi Road, Peelamedu','Coimbatore','Chennai Port (INMAA)','Rajaji Salai, Chennai Port Trust','Chennai',
   '2026-08-10 06:00:00','2026-08-10 06:00:00','2026-08-10 16:00:00','2026-08-10 15:30:00',600,570,510,512,
   131870,132382,13800,1,9800,1450,1500,13200,true,true,'Chennai Port CFS - Gate 2',
   'demo-seed','2026-08-08 10:00:00','2026-08-11 09:00:00'),
  ('TRIP-DEMO-0006','Delivery','In Progress',
   (SELECT id FROM logistics_vehicles WHERE "vehicleCode"='VT-TATA407'),(SELECT id FROM logistics_drivers WHERE "driverCode"='DRV-DEMO-0002'),(SELECT id FROM logistics_routes WHERE "routeCode"='RT-DEMO-0001'),
   'B3 Factory','SF 214 Avinashi Road, Peelamedu','Coimbatore','Chennai Port (INMAA)','Rajaji Salai, Chennai Port Trust','Chennai',
   '2026-09-08 06:00:00','2026-09-08 06:15:00','2026-09-08 16:00:00',NULL,600,NULL,510,NULL,
   61220,NULL,5400,1,0,0,1500,1500,false,false,NULL,
   'demo-seed','2026-09-06 10:00:00','2026-09-08 12:00:00');

-- ============ LOGISTICS: SHIPMENTS (8 — SHP-DEMO- delivering SO-DEMO orders) ============
INSERT INTO logistics_shipments
  ("shipmentNumber","referenceNumber","trackingNumber","shipmentType",status,priority,"shipmentMode",
   "originType","originName","originAddress","originCity","originState","originCountry",
   "destinationType","destinationId","destinationName","destinationAddress","destinationCity","destinationState","destinationCountry",
   "destinationContactPerson","destinationContactPhone",
   "salesOrderId","tripId","transportCompanyId","transportCompanyName","vehicleId","driverId","routeId",
   "totalPackages","totalWeight","weightUnit","totalVolume","volumeUnit","declaredValue",currency,
   "plannedPickupDate","actualPickupDate","plannedDeliveryDate","estimatedDeliveryDate","actualDeliveryDate","dispatchedDate",
   "estimatedDistance","freightCharges","insuranceCharges","handlingCharges","taxAmount","totalAmount",
   "requiresInsurance","requiresSignature","deliveredToName","createdBy","createdAt","updatedAt")
VALUES
  ('SHP-DEMO-0001','SO-DEMO-0001','TRK-B3-2025-1001','Customer Delivery','Delivered','Normal','Sea',
   'Warehouse','B3 Finished Goods Store','SF 214 Avinashi Road, Peelamedu','Coimbatore','Tamil Nadu','India',
   'Customer',(SELECT id::text FROM crm_customers WHERE "customerName"='Harbour Grill Restaurants' AND "companyId"='b3000000-0000-4000-8000-000000000001'),
   'Harbour Grill Restaurants','1420 Embarcadero Dock 7','San Francisco','CA','USA','Marcus Lee','+1-415-555-0110',
   (SELECT id::text FROM sales_orders WHERE "orderNumber"='SO-DEMO-0001'),(SELECT id FROM logistics_trips WHERE "tripNumber"='TRIP-DEMO-0001'),
   (SELECT id::text FROM logistics_transport_companies WHERE "companyCode"='TC-OWN'),'Own Fleet',
   (SELECT id::text FROM logistics_vehicles WHERE "vehicleCode"='VT-20FT'),(SELECT id::text FROM logistics_drivers WHERE "driverCode"='DRV-DEMO-0001'),
   (SELECT id::text FROM logistics_routes WHERE "routeCode"='RT-DEMO-0001'),
   14,8200,'kg',22.5,'cbm',86612,'INR',
   '2025-10-14 06:00:00','2025-10-14 06:10:00','2025-11-22 00:00:00','2025-11-20 00:00:00','2025-11-20 14:30:00','2025-10-14 16:00:00',
   16800,185000,12000,8500,36990,242490,true,true,'Marcus Lee','demo-seed','2025-10-10 10:00:00','2025-11-21 09:00:00'),
  ('SHP-DEMO-0002','SO-DEMO-0002','TRK-B3-2025-1002','Customer Delivery','Delivered','High','Sea',
   'Warehouse','B3 Finished Goods Store','SF 214 Avinashi Road, Peelamedu','Coimbatore','Tamil Nadu','India',
   'Customer',(SELECT id::text FROM crm_customers WHERE "customerName"='Golden Spoon Franchises' AND "companyId"='b3000000-0000-4000-8000-000000000001'),
   'Golden Spoon Franchises','2200 W Camelback Rd','Phoenix','AZ','USA','Priya Shah','+1-480-555-0214',
   (SELECT id::text FROM sales_orders WHERE "orderNumber"='SO-DEMO-0002'),(SELECT id FROM logistics_trips WHERE "tripNumber"='TRIP-DEMO-0002'),
   (SELECT id::text FROM logistics_transport_companies WHERE "companyCode"='TC-OWN'),'Own Fleet',
   (SELECT id::text FROM logistics_vehicles WHERE "vehicleCode"='VT-TRAILER'),(SELECT id::text FROM logistics_drivers WHERE "driverCode"='DRV-DEMO-0003'),
   (SELECT id::text FROM logistics_routes WHERE "routeCode"='RT-DEMO-0002'),
   22,11400,'kg',34.0,'cbm',186794,'INR',
   '2025-12-08 05:00:00','2025-12-08 05:05:00','2026-01-28 00:00:00','2026-01-25 00:00:00','2026-01-25 11:15:00','2025-12-09 08:30:00',
   18400,268000,18500,12000,53730,352230,true,true,'Priya Shah','demo-seed','2025-12-04 10:00:00','2026-01-26 09:00:00'),
  ('SHP-DEMO-0003','SO-DEMO-0003','TRK-B3-2026-1003','Customer Delivery','Delivered','Urgent','Air',
   'Warehouse','B3 Finished Goods Store','SF 214 Avinashi Road, Peelamedu','Coimbatore','Tamil Nadu','India',
   'Customer',(SELECT id::text FROM crm_customers WHERE "customerName"='Summit Catering Services' AND "companyId"='b3000000-0000-4000-8000-000000000001'),
   'Summit Catering Services','801 Speer Blvd','Denver','CO','USA','Nina Alvarez','+1-303-555-0178',
   (SELECT id::text FROM sales_orders WHERE "orderNumber"='SO-DEMO-0003'),(SELECT id FROM logistics_trips WHERE "tripNumber"='TRIP-DEMO-0003'),
   (SELECT id::text FROM logistics_transport_companies WHERE "companyCode"='TC-DHL'),'DHL Express',
   (SELECT id::text FROM logistics_vehicles WHERE "vehicleCode"='VT-TATA407'),(SELECT id::text FROM logistics_drivers WHERE "driverCode"='DRV-DEMO-0002'),
   (SELECT id::text FROM logistics_routes WHERE "routeCode"='RT-DEMO-0003'),
   6,2100,'kg',8.2,'cbm',91308.4,'INR',
   '2026-01-16 04:00:00','2026-01-16 04:00:00','2026-01-25 00:00:00','2026-01-24 00:00:00','2026-01-24 16:45:00','2026-01-16 11:00:00',
   14900,412000,22000,9500,79830,523330,true,true,'Nina Alvarez','demo-seed','2026-01-12 10:00:00','2026-01-25 09:00:00'),
  ('SHP-DEMO-0004','SO-DEMO-0004','TRK-B3-2026-1004','Customer Delivery','Delivered','Normal','Sea',
   'Warehouse','B3 Finished Goods Store','SF 214 Avinashi Road, Peelamedu','Coimbatore','Tamil Nadu','India',
   'Customer',(SELECT id::text FROM crm_customers WHERE "customerName"='Lakeside Resort & Spa' AND "companyId"='b3000000-0000-4000-8000-000000000001'),
   'Lakeside Resort & Spa','9800 Collins Ave','Miami','FL','USA','Henrik Olsen','+1-305-555-0227',
   (SELECT id::text FROM sales_orders WHERE "orderNumber"='SO-DEMO-0004'),(SELECT id FROM logistics_trips WHERE "tripNumber"='TRIP-DEMO-0004'),
   (SELECT id::text FROM logistics_transport_companies WHERE "companyCode"='TC-OWN'),'Own Fleet',
   (SELECT id::text FROM logistics_vehicles WHERE "vehicleCode"='VT-20FT'),(SELECT id::text FROM logistics_drivers WHERE "driverCode"='DRV-DEMO-0001'),
   (SELECT id::text FROM logistics_routes WHERE "routeCode"='RT-DEMO-0001'),
   18,9600,'kg',28.4,'cbm',146320,'INR',
   '2026-02-20 06:00:00','2026-02-20 06:20:00','2026-04-05 00:00:00','2026-04-02 00:00:00','2026-04-02 10:20:00','2026-02-20 16:50:00',
   17600,214000,15000,10500,43110,282610,true,true,'Henrik Olsen','demo-seed','2026-02-16 10:00:00','2026-04-03 09:00:00'),
  ('SHP-DEMO-0005','SO-DEMO-0005','TRK-B3-2026-1005','Customer Delivery','In Transit','High','Sea',
   'Warehouse','B3 Finished Goods Store','SF 214 Avinashi Road, Peelamedu','Coimbatore','Tamil Nadu','India',
   'Customer',(SELECT id::text FROM crm_customers WHERE "customerName"='Blue Fig Hotels Group' AND "companyId"='b3000000-0000-4000-8000-000000000001'),
   'Blue Fig Hotels Group','375 Park Ave','New York','NY','USA','Amelia Torres','+1-212-555-0132',
   (SELECT id::text FROM sales_orders WHERE "orderNumber"='SO-DEMO-0005'),(SELECT id FROM logistics_trips WHERE "tripNumber"='TRIP-DEMO-0005'),
   (SELECT id::text FROM logistics_transport_companies WHERE "companyCode"='TC-OWN'),'Own Fleet',
   (SELECT id::text FROM logistics_vehicles WHERE "vehicleCode"='VT-TRAILER'),(SELECT id::text FROM logistics_drivers WHERE "driverCode"='DRV-DEMO-0003'),
   (SELECT id::text FROM logistics_routes WHERE "routeCode"='RT-DEMO-0001'),
   26,13800,'kg',41.6,'cbm',243646.4,'INR',
   '2026-08-10 06:00:00','2026-08-10 06:00:00','2026-09-28 00:00:00','2026-09-25 00:00:00',NULL,'2026-08-10 16:00:00',
   19200,296000,21000,13500,59490,389990,true,true,NULL,'demo-seed','2026-08-06 10:00:00','2026-09-05 09:00:00'),
  ('SHP-DEMO-0006','SO-DEMO-0006','TRK-B3-2026-1006','Customer Delivery','Dispatched','Normal','Sea',
   'Warehouse','B3 Finished Goods Store','SF 214 Avinashi Road, Peelamedu','Coimbatore','Tamil Nadu','India',
   'Customer',(SELECT id::text FROM crm_customers WHERE "customerName"='Golden Spoon Franchises' AND "companyId"='b3000000-0000-4000-8000-000000000001'),
   'Golden Spoon Franchises','2200 W Camelback Rd','Phoenix','AZ','USA','Priya Shah','+1-480-555-0214',
   (SELECT id::text FROM sales_orders WHERE "orderNumber"='SO-DEMO-0006'),(SELECT id FROM logistics_trips WHERE "tripNumber"='TRIP-DEMO-0006'),
   (SELECT id::text FROM logistics_transport_companies WHERE "companyCode"='TC-OWN'),'Own Fleet',
   (SELECT id::text FROM logistics_vehicles WHERE "vehicleCode"='VT-TATA407'),(SELECT id::text FROM logistics_drivers WHERE "driverCode"='DRV-DEMO-0002'),
   (SELECT id::text FROM logistics_routes WHERE "routeCode"='RT-DEMO-0001'),
   10,5400,'kg',16.8,'cbm',142780,'INR',
   '2026-09-08 06:00:00','2026-09-08 06:15:00','2026-10-20 00:00:00','2026-10-18 00:00:00',NULL,'2026-09-08 16:00:00',
   17600,198000,14000,9500,39825,261325,true,true,NULL,'demo-seed','2026-09-04 10:00:00','2026-09-08 16:00:00'),
  ('SHP-DEMO-0007','SO-DEMO-0007','TRK-B3-2026-1007','Customer Delivery','Confirmed','Normal','Sea',
   'Warehouse','B3 Finished Goods Store','SF 214 Avinashi Road, Peelamedu','Coimbatore','Tamil Nadu','India',
   'Customer',(SELECT id::text FROM crm_customers WHERE "customerName"='Metro Hospital Kitchens' AND "companyId"='b3000000-0000-4000-8000-000000000001'),
   'Metro Hospital Kitchens','2160 S Michigan Ave','Chicago','IL','USA','Dr. Karen Ng','+1-312-555-0193',
   (SELECT id::text FROM sales_orders WHERE "orderNumber"='SO-DEMO-0007'),NULL,
   (SELECT id::text FROM logistics_transport_companies WHERE "companyCode"='TC-SAFE'),'Safexpress',
   NULL,NULL,(SELECT id::text FROM logistics_routes WHERE "routeCode"='RT-DEMO-0002'),
   16,8800,'kg',26.0,'cbm',119298,'INR',
   '2026-09-28 06:00:00',NULL,'2026-11-15 00:00:00','2026-11-12 00:00:00',NULL,NULL,
   18400,236000,16500,11000,47430,310930,true,true,NULL,'demo-seed','2026-09-02 10:00:00','2026-09-05 09:00:00'),
  ('SHP-DEMO-0008','SO-DEMO-0008','TRK-B3-2026-1008','Customer Delivery','Draft','Low','Sea',
   'Warehouse','B3 Finished Goods Store','SF 214 Avinashi Road, Peelamedu','Coimbatore','Tamil Nadu','India',
   'Customer',(SELECT id::text FROM crm_customers WHERE "customerName"='Lakeside Resort & Spa' AND "companyId"='b3000000-0000-4000-8000-000000000001'),
   'Lakeside Resort & Spa','9800 Collins Ave','Miami','FL','USA','Henrik Olsen','+1-305-555-0227',
   (SELECT id::text FROM sales_orders WHERE "orderNumber"='SO-DEMO-0008'),NULL,
   (SELECT id::text FROM logistics_transport_companies WHERE "companyCode"='TC-OWN'),'Own Fleet',
   NULL,NULL,(SELECT id::text FROM logistics_routes WHERE "routeCode"='RT-DEMO-0001'),
   0,0,'kg',NULL,NULL,140420,'INR',
   '2026-10-12 06:00:00',NULL,'2026-11-30 00:00:00',NULL,NULL,NULL,
   17600,0,0,0,0,0,true,true,NULL,'demo-seed','2026-09-09 10:00:00','2026-09-09 10:00:00');

-- ============ LOGISTICS: SHIPMENT ITEMS (12) ============
INSERT INTO logistics_shipment_items
  ("shipmentId","itemId","itemCode","itemName","itemCategory","sourceDocumentType","sourceDocumentId",
   "orderedQuantity","shippedQuantity","deliveredQuantity",unit,"numberOfPackages",weight,"weightUnit",
   "unitPrice","lineTotal",currency,status,"isFragile","createdBy","createdAt","updatedAt")
VALUES
  ((SELECT id FROM logistics_shipments WHERE "shipmentNumber"='SHP-DEMO-0001'),(SELECT id::text FROM items WHERE "itemCode"='FG-MTR-001'),'FG-MTR-001','Industrial Motor 5HP','Finished Good','Sales Order',(SELECT id::text FROM sales_orders WHERE "orderNumber"='SO-DEMO-0001'),10,10,10,'PCS',10,5200,'kg',6500,65000,'INR','Delivered',false,'demo-seed','2025-10-12 10:00:00','2025-11-21 09:00:00'),
  ((SELECT id FROM logistics_shipments WHERE "shipmentNumber"='SHP-DEMO-0001'),(SELECT id::text FROM items WHERE "itemCode"='SP-BRG-001'),'SP-BRG-001','Ball Bearing 6205','Spare Part','Sales Order',(SELECT id::text FROM sales_orders WHERE "orderNumber"='SO-DEMO-0001'),40,40,40,'PCS',4,3000,'kg',450,18000,'INR','Delivered',false,'demo-seed','2025-10-12 10:00:00','2025-11-21 09:00:00'),
  ((SELECT id FROM logistics_shipments WHERE "shipmentNumber"='SHP-DEMO-0002'),(SELECT id::text FROM items WHERE "itemCode"='FG-PMP-001'),'FG-PMP-001','Centrifugal Pump CP-200','Finished Good','Sales Order',(SELECT id::text FROM sales_orders WHERE "orderNumber"='SO-DEMO-0002'),14,14,14,'PCS',14,8400,'kg',9800,137200,'INR','Delivered',false,'demo-seed','2025-12-04 10:00:00','2026-01-26 09:00:00'),
  ((SELECT id FROM logistics_shipments WHERE "shipmentNumber"='SHP-DEMO-0002'),(SELECT id::text FROM items WHERE "itemCode"='SP-SL-001'),'SP-SL-001','Mechanical Seal MS-40','Spare Part','Sales Order',(SELECT id::text FROM sales_orders WHERE "orderNumber"='SO-DEMO-0002'),56,56,56,'PCS',8,3000,'kg',850,47600,'INR','Delivered',true,'demo-seed','2025-12-04 10:00:00','2026-01-26 09:00:00'),
  ((SELECT id FROM logistics_shipments WHERE "shipmentNumber"='SHP-DEMO-0003'),(SELECT id::text FROM items WHERE "itemCode"='FG-GBX-001'),'FG-GBX-001','Precision Gearbox PG-50','Finished Good','Sales Order',(SELECT id::text FROM sales_orders WHERE "orderNumber"='SO-DEMO-0003'),5,5,5,'PCS',5,1900,'kg',16800,84000,'INR','Delivered',true,'demo-seed','2026-01-12 10:00:00','2026-01-25 09:00:00'),
  ((SELECT id FROM logistics_shipments WHERE "shipmentNumber"='SHP-DEMO-0003'),(SELECT id::text FROM items WHERE "itemCode"='SP-BLT-001'),'SP-BLT-001','V-Belt A68','Spare Part','Sales Order',(SELECT id::text FROM sales_orders WHERE "orderNumber"='SO-DEMO-0003'),20,20,20,'PCS',1,200,'kg',320,6400,'INR','Delivered',false,'demo-seed','2026-01-12 10:00:00','2026-01-25 09:00:00'),
  ((SELECT id FROM logistics_shipments WHERE "shipmentNumber"='SHP-DEMO-0004'),(SELECT id::text FROM items WHERE "itemCode"='FG-MTR-001'),'FG-MTR-001','Industrial Motor 5HP','Finished Good','Sales Order',(SELECT id::text FROM sales_orders WHERE "orderNumber"='SO-DEMO-0004'),16,16,16,'PCS',16,8300,'kg',6500,104000,'INR','Delivered',false,'demo-seed','2026-02-16 10:00:00','2026-04-03 09:00:00'),
  ((SELECT id FROM logistics_shipments WHERE "shipmentNumber"='SHP-DEMO-0004'),(SELECT id::text FROM items WHERE "itemCode"='SP-BRG-001'),'SP-BRG-001','Ball Bearing 6205','Spare Part','Sales Order',(SELECT id::text FROM sales_orders WHERE "orderNumber"='SO-DEMO-0004'),30,30,30,'PCS',2,1300,'kg',450,13500,'INR','Delivered',false,'demo-seed','2026-02-16 10:00:00','2026-04-03 09:00:00'),
  ((SELECT id FROM logistics_shipments WHERE "shipmentNumber"='SHP-DEMO-0005'),(SELECT id::text FROM items WHERE "itemCode"='FG-PMP-001'),'FG-PMP-001','Centrifugal Pump CP-200','Finished Good','Sales Order',(SELECT id::text FROM sales_orders WHERE "orderNumber"='SO-DEMO-0005'),18,18,0,'PCS',18,10800,'kg',9800,176400,'INR','Shipped',false,'demo-seed','2026-08-06 10:00:00','2026-08-10 16:00:00'),
  ((SELECT id FROM logistics_shipments WHERE "shipmentNumber"='SHP-DEMO-0005'),(SELECT id::text FROM items WHERE "itemCode"='FG-GBX-001'),'FG-GBX-001','Precision Gearbox PG-50','Finished Good','Sales Order',(SELECT id::text FROM sales_orders WHERE "orderNumber"='SO-DEMO-0005'),8,8,0,'PCS',8,3000,'kg',16800,134400,'INR','Shipped',true,'demo-seed','2026-08-06 10:00:00','2026-08-10 16:00:00'),
  ((SELECT id FROM logistics_shipments WHERE "shipmentNumber"='SHP-DEMO-0006'),(SELECT id::text FROM items WHERE "itemCode"='FG-MTR-001'),'FG-MTR-001','Industrial Motor 5HP','Finished Good','Sales Order',(SELECT id::text FROM sales_orders WHERE "orderNumber"='SO-DEMO-0006'),10,10,0,'PCS',10,5400,'kg',6500,65000,'INR','Shipped',false,'demo-seed','2026-09-04 10:00:00','2026-09-08 16:00:00'),
  ((SELECT id FROM logistics_shipments WHERE "shipmentNumber"='SHP-DEMO-0007'),(SELECT id::text FROM items WHERE "itemCode"='FG-PMP-001'),'FG-PMP-001','Centrifugal Pump CP-200','Finished Good','Sales Order',(SELECT id::text FROM sales_orders WHERE "orderNumber"='SO-DEMO-0007'),12,12,0,'PCS',12,7200,'kg',9800,117600,'INR','Packed',false,'demo-seed','2026-09-02 10:00:00','2026-09-05 09:00:00');

-- ============ LOGISTICS: TRACKING EVENTS (18) ============
INSERT INTO logistics_tracking_events
  ("eventNumber","eventType",severity,"shipmentId","tripId","locationName",city,state,country,
   "eventTimestamp",description,status,"checkpointSequence","isException","exceptionType","isResolved",
   "recordedBy","isAutomated","createdBy","createdAt")
VALUES
  ('EVT-DEMO-0001','Shipment Created','Info',(SELECT id FROM logistics_shipments WHERE "shipmentNumber"='SHP-DEMO-0001'),NULL,'B3 Factory','Coimbatore','Tamil Nadu','India','2025-10-10 10:05:00','Shipment SHP-DEMO-0001 created for SO-DEMO-0001.','Draft',1,false,NULL,false,'System',true,'demo-seed','2025-10-10 10:05:00'),
  ('EVT-DEMO-0002','Picked Up','Info',(SELECT id FROM logistics_shipments WHERE "shipmentNumber"='SHP-DEMO-0001'),(SELECT id FROM logistics_trips WHERE "tripNumber"='TRIP-DEMO-0001'),'B3 Finished Goods Store','Coimbatore','Tamil Nadu','India','2025-10-14 06:10:00','Container loaded and picked up by own fleet.','Dispatched',2,false,NULL,false,'Murugan Selvam',false,'demo-seed','2025-10-14 06:10:00'),
  ('EVT-DEMO-0003','Warehouse Arrival','Info',(SELECT id FROM logistics_shipments WHERE "shipmentNumber"='SHP-DEMO-0001'),(SELECT id FROM logistics_trips WHERE "tripNumber"='TRIP-DEMO-0001'),'Chennai Port CFS','Chennai','Tamil Nadu','India','2025-10-14 15:40:00','Container gated in at Chennai Port CFS.','In Transit',3,false,NULL,false,'Murugan Selvam',false,'demo-seed','2025-10-14 15:40:00'),
  ('EVT-DEMO-0004','In Transit','Info',(SELECT id FROM logistics_shipments WHERE "shipmentNumber"='SHP-DEMO-0001'),NULL,'MV Chennai Express - Voyage 118W','Singapore',NULL,'Singapore','2025-10-24 08:00:00','Vessel transshipment completed at Singapore.','In Transit',4,false,NULL,false,'System',true,'demo-seed','2025-10-24 08:00:00'),
  ('EVT-DEMO-0005','Delivered','Info',(SELECT id FROM logistics_shipments WHERE "shipmentNumber"='SHP-DEMO-0001'),NULL,'Harbour Grill Restaurants','San Francisco','CA','USA','2025-11-20 14:30:00','Consignment delivered and signed by Marcus Lee.','Delivered',5,false,NULL,false,'Local Agent',false,'demo-seed','2025-11-20 14:30:00'),
  ('EVT-DEMO-0006','Shipment Created','Info',(SELECT id FROM logistics_shipments WHERE "shipmentNumber"='SHP-DEMO-0002'),NULL,'B3 Factory','Coimbatore','Tamil Nadu','India','2025-12-04 10:05:00','Shipment SHP-DEMO-0002 created for SO-DEMO-0002.','Draft',1,false,NULL,false,'System',true,'demo-seed','2025-12-04 10:05:00'),
  ('EVT-DEMO-0007','Dispatched','Info',(SELECT id FROM logistics_shipments WHERE "shipmentNumber"='SHP-DEMO-0002'),(SELECT id FROM logistics_trips WHERE "tripNumber"='TRIP-DEMO-0002'),'B3 Factory','Coimbatore','Tamil Nadu','India','2025-12-08 05:05:00','Trailer departed for JNPT.','Dispatched',2,false,NULL,false,'Abdul Rahman',false,'demo-seed','2025-12-08 05:05:00'),
  ('EVT-DEMO-0008','Delayed','Warning',(SELECT id FROM logistics_shipments WHERE "shipmentNumber"='SHP-DEMO-0002'),(SELECT id FROM logistics_trips WHERE "tripNumber"='TRIP-DEMO-0002'),'NH48 near Hubli','Hubli','Karnataka','India','2025-12-08 19:30:00','Highway congestion added around 2.5 hours to the road leg.','In Transit',3,true,'Traffic Delay',true,'Abdul Rahman',false,'demo-seed','2025-12-08 19:30:00'),
  ('EVT-DEMO-0009','Delivered','Info',(SELECT id FROM logistics_shipments WHERE "shipmentNumber"='SHP-DEMO-0002'),NULL,'Golden Spoon Franchises','Phoenix','AZ','USA','2026-01-25 11:15:00','Delivered at Phoenix DC; signed by Priya Shah.','Delivered',4,false,NULL,false,'Local Agent',false,'demo-seed','2026-01-25 11:15:00'),
  ('EVT-DEMO-0010','Picked Up','Info',(SELECT id FROM logistics_shipments WHERE "shipmentNumber"='SHP-DEMO-0004'),(SELECT id FROM logistics_trips WHERE "tripNumber"='TRIP-DEMO-0004'),'B3 Finished Goods Store','Coimbatore','Tamil Nadu','India','2026-02-20 06:20:00','Container picked up for Chennai Port leg.','Dispatched',1,false,NULL,false,'Murugan Selvam',false,'demo-seed','2026-02-20 06:20:00'),
  ('EVT-DEMO-0011','Customs Clearance','Info',(SELECT id FROM logistics_shipments WHERE "shipmentNumber"='SHP-DEMO-0004'),NULL,'Chennai Customs','Chennai','Tamil Nadu','India','2026-02-23 12:00:00','Export customs cleared; shipping bill filed.','In Transit',2,false,NULL,false,'CHA - Meridian',false,'demo-seed','2026-02-23 12:00:00'),
  ('EVT-DEMO-0012','Delivered','Info',(SELECT id FROM logistics_shipments WHERE "shipmentNumber"='SHP-DEMO-0004'),NULL,'Lakeside Resort & Spa','Miami','FL','USA','2026-04-02 10:20:00','Delivered to receiving dock; signed by Henrik Olsen.','Delivered',3,false,NULL,false,'Local Agent',false,'demo-seed','2026-04-02 10:20:00'),
  ('EVT-DEMO-0013','Picked Up','Info',(SELECT id FROM logistics_shipments WHERE "shipmentNumber"='SHP-DEMO-0005'),(SELECT id FROM logistics_trips WHERE "tripNumber"='TRIP-DEMO-0005'),'B3 Finished Goods Store','Coimbatore','Tamil Nadu','India','2026-08-10 06:00:00','Trailer loaded for Chennai Port.','Dispatched',1,false,NULL,false,'Abdul Rahman',false,'demo-seed','2026-08-10 06:00:00'),
  ('EVT-DEMO-0014','Warehouse Arrival','Info',(SELECT id FROM logistics_shipments WHERE "shipmentNumber"='SHP-DEMO-0005'),(SELECT id FROM logistics_trips WHERE "tripNumber"='TRIP-DEMO-0005'),'Chennai Port CFS','Chennai','Tamil Nadu','India','2026-08-10 15:30:00','Gated in at Chennai Port CFS Gate 2.','In Transit',2,false,NULL,false,'Abdul Rahman',false,'demo-seed','2026-08-10 15:30:00'),
  ('EVT-DEMO-0015','In Transit','Info',(SELECT id FROM logistics_shipments WHERE "shipmentNumber"='SHP-DEMO-0005'),NULL,'MV Marina Star - Voyage 204E','Colombo',NULL,'Sri Lanka','2026-08-16 09:00:00','Vessel departed Colombo after transshipment.','In Transit',3,false,NULL,false,'System',true,'demo-seed','2026-08-16 09:00:00'),
  ('EVT-DEMO-0016','Location Update','Info',(SELECT id FROM logistics_shipments WHERE "shipmentNumber"='SHP-DEMO-0005'),NULL,'Suez Canal Transit','Suez',NULL,'Egypt','2026-09-01 06:00:00','Vessel cleared Suez Canal on schedule.','In Transit',4,false,NULL,false,'System',true,'demo-seed','2026-09-01 06:00:00'),
  ('EVT-DEMO-0017','Picked Up','Info',(SELECT id FROM logistics_shipments WHERE "shipmentNumber"='SHP-DEMO-0006'),(SELECT id FROM logistics_trips WHERE "tripNumber"='TRIP-DEMO-0006'),'B3 Finished Goods Store','Coimbatore','Tamil Nadu','India','2026-09-08 06:15:00','Truck departed for Chennai Port.','Dispatched',1,false,NULL,false,'Karthik Raja',false,'demo-seed','2026-09-08 06:15:00'),
  ('EVT-DEMO-0018','Checkpoint Reached','Info',(SELECT id FROM logistics_shipments WHERE "shipmentNumber"='SHP-DEMO-0006'),(SELECT id FROM logistics_trips WHERE "tripNumber"='TRIP-DEMO-0006'),'Salem Toll Plaza','Salem','Tamil Nadu','India','2026-09-08 10:40:00','Crossed Salem checkpoint; on schedule.','In Transit',2,false,NULL,false,'Karthik Raja',false,'demo-seed','2026-09-08 10:40:00');

-- ============ LOGISTICS: DELIVERY NOTES (6) ============
INSERT INTO logistics_delivery_notes
  ("deliveryNoteNumber","referenceNumber","shipmentId","salesOrderId","salesOrderNumber",status,
   "customerId","customerName","customerAddress","customerCity","customerState","customerCountry",
   "contactPerson","contactPhone","deliveryDate","warehouseId","warehouseName",
   "transportCompanyName","vehicleNumber","driverName","driverPhone","lrNumber","lrDate",
   "totalPackages","totalWeight","weightUnit",items,"actualDeliveryDate","receivedByName","deliveryRemarks",
   "isApproved","approvedBy","createdBy","createdAt","updatedAt")
VALUES
  ('DN-DEMO-0001','SHP-DEMO-0001',(SELECT id FROM logistics_shipments WHERE "shipmentNumber"='SHP-DEMO-0001'),
   (SELECT id::text FROM sales_orders WHERE "orderNumber"='SO-DEMO-0001'),'SO-DEMO-0001','Delivered',
   (SELECT id::text FROM crm_customers WHERE "customerName"='Harbour Grill Restaurants' AND "companyId"='b3000000-0000-4000-8000-000000000001'),
   'Harbour Grill Restaurants','1420 Embarcadero Dock 7','San Francisco','CA','USA','Marcus Lee','+1-415-555-0110','2025-11-20',
   (SELECT id::text FROM core_warehouses WHERE "warehouseCode"='WH-FG'),'Finished Goods Store',
   'Own Fleet','REF-VT-20FT','Murugan Selvam','+91-98430-10001','LR-2025-4411','2025-10-14',
   14,8200,'kg','[{"itemCode":"FG-MTR-001","itemName":"Industrial Motor 5HP","quantity":10,"unit":"PCS"},{"itemCode":"SP-BRG-001","itemName":"Ball Bearing 6205","quantity":40,"unit":"PCS"}]'::json,
   '2025-11-20 14:30:00','Marcus Lee','Received in good condition.',true,'Ravi Menon','demo-seed','2025-10-13 10:00:00','2025-11-21 09:00:00'),
  ('DN-DEMO-0002','SHP-DEMO-0002',(SELECT id FROM logistics_shipments WHERE "shipmentNumber"='SHP-DEMO-0002'),
   (SELECT id::text FROM sales_orders WHERE "orderNumber"='SO-DEMO-0002'),'SO-DEMO-0002','Delivered',
   (SELECT id::text FROM crm_customers WHERE "customerName"='Golden Spoon Franchises' AND "companyId"='b3000000-0000-4000-8000-000000000001'),
   'Golden Spoon Franchises','2200 W Camelback Rd','Phoenix','AZ','USA','Priya Shah','+1-480-555-0214','2026-01-25',
   (SELECT id::text FROM core_warehouses WHERE "warehouseCode"='WH-FG'),'Finished Goods Store',
   'Own Fleet','REF-VT-TRAILER','Abdul Rahman','+91-98430-10003','LR-2025-4522','2025-12-08',
   22,11400,'kg','[{"itemCode":"FG-PMP-001","itemName":"Centrifugal Pump CP-200","quantity":14,"unit":"PCS"},{"itemCode":"SP-SL-001","itemName":"Mechanical Seal MS-40","quantity":56,"unit":"PCS"}]'::json,
   '2026-01-25 11:15:00','Priya Shah','All crates intact.',true,'Ravi Menon','demo-seed','2025-12-06 10:00:00','2026-01-26 09:00:00'),
  ('DN-DEMO-0003','SHP-DEMO-0003',(SELECT id FROM logistics_shipments WHERE "shipmentNumber"='SHP-DEMO-0003'),
   (SELECT id::text FROM sales_orders WHERE "orderNumber"='SO-DEMO-0003'),'SO-DEMO-0003','Delivered',
   (SELECT id::text FROM crm_customers WHERE "customerName"='Summit Catering Services' AND "companyId"='b3000000-0000-4000-8000-000000000001'),
   'Summit Catering Services','801 Speer Blvd','Denver','CO','USA','Nina Alvarez','+1-303-555-0178','2026-01-24',
   (SELECT id::text FROM core_warehouses WHERE "warehouseCode"='WH-FG'),'Finished Goods Store',
   'DHL Express','REF-VT-TATA407','Karthik Raja','+91-98430-10002','AWB-2026-7788','2026-01-16',
   6,2100,'kg','[{"itemCode":"FG-GBX-001","itemName":"Precision Gearbox PG-50","quantity":5,"unit":"PCS"},{"itemCode":"SP-BLT-001","itemName":"V-Belt A68","quantity":20,"unit":"PCS"}]'::json,
   '2026-01-24 16:45:00','Nina Alvarez','Anchor bolt kits shorted; couriered separately (NCR-DEMO-0005).',true,'Ravi Menon','demo-seed','2026-01-14 10:00:00','2026-01-25 09:00:00'),
  ('DN-DEMO-0004','SHP-DEMO-0004',(SELECT id FROM logistics_shipments WHERE "shipmentNumber"='SHP-DEMO-0004'),
   (SELECT id::text FROM sales_orders WHERE "orderNumber"='SO-DEMO-0004'),'SO-DEMO-0004','Delivered',
   (SELECT id::text FROM crm_customers WHERE "customerName"='Lakeside Resort & Spa' AND "companyId"='b3000000-0000-4000-8000-000000000001'),
   'Lakeside Resort & Spa','9800 Collins Ave','Miami','FL','USA','Henrik Olsen','+1-305-555-0227','2026-04-02',
   (SELECT id::text FROM core_warehouses WHERE "warehouseCode"='WH-FG'),'Finished Goods Store',
   'Own Fleet','REF-VT-20FT','Murugan Selvam','+91-98430-10001','LR-2026-4610','2026-02-20',
   18,9600,'kg','[{"itemCode":"FG-MTR-001","itemName":"Industrial Motor 5HP","quantity":16,"unit":"PCS"},{"itemCode":"SP-BRG-001","itemName":"Ball Bearing 6205","quantity":30,"unit":"PCS"}]'::json,
   '2026-04-02 10:20:00','Henrik Olsen','Delivered to service dock B.',true,'Ravi Menon','demo-seed','2026-02-18 10:00:00','2026-04-03 09:00:00'),
  ('DN-DEMO-0005','SHP-DEMO-0005',(SELECT id FROM logistics_shipments WHERE "shipmentNumber"='SHP-DEMO-0005'),
   (SELECT id::text FROM sales_orders WHERE "orderNumber"='SO-DEMO-0005'),'SO-DEMO-0005','In Transit',
   (SELECT id::text FROM crm_customers WHERE "customerName"='Blue Fig Hotels Group' AND "companyId"='b3000000-0000-4000-8000-000000000001'),
   'Blue Fig Hotels Group','375 Park Ave','New York','NY','USA','Amelia Torres','+1-212-555-0132','2026-09-25',
   (SELECT id::text FROM core_warehouses WHERE "warehouseCode"='WH-FG'),'Finished Goods Store',
   'Own Fleet','REF-VT-TRAILER','Abdul Rahman','+91-98430-10003','LR-2026-4720','2026-08-10',
   26,13800,'kg','[{"itemCode":"FG-PMP-001","itemName":"Centrifugal Pump CP-200","quantity":18,"unit":"PCS"},{"itemCode":"FG-GBX-001","itemName":"Precision Gearbox PG-50","quantity":8,"unit":"PCS"}]'::json,
   NULL,NULL,NULL,true,'Ravi Menon','demo-seed','2026-08-08 10:00:00','2026-09-05 09:00:00'),
  ('DN-DEMO-0006','SHP-DEMO-0006',(SELECT id FROM logistics_shipments WHERE "shipmentNumber"='SHP-DEMO-0006'),
   (SELECT id::text FROM sales_orders WHERE "orderNumber"='SO-DEMO-0006'),'SO-DEMO-0006','In Transit',
   (SELECT id::text FROM crm_customers WHERE "customerName"='Golden Spoon Franchises' AND "companyId"='b3000000-0000-4000-8000-000000000001'),
   'Golden Spoon Franchises','2200 W Camelback Rd','Phoenix','AZ','USA','Priya Shah','+1-480-555-0214','2026-10-18',
   (SELECT id::text FROM core_warehouses WHERE "warehouseCode"='WH-FG'),'Finished Goods Store',
   'Own Fleet','REF-VT-TATA407','Karthik Raja','+91-98430-10002','LR-2026-4801','2026-09-08',
   10,5400,'kg','[{"itemCode":"FG-MTR-001","itemName":"Industrial Motor 5HP","quantity":10,"unit":"PCS"}]'::json,
   NULL,NULL,NULL,true,'Ravi Menon','demo-seed','2026-09-06 10:00:00','2026-09-08 16:00:00');

-- ============ LOGISTICS: DELIVERY COORDINATIONS (6) ============
INSERT INTO logistics_delivery_coordinations
  ("woNumber","customerName","siteAddress","siteLandmark","contactName","contactPhone","contactEmail","contactRole",
   "preferredDate","preferredTime","timeSlot","transportMethod",transporter,status,
   "transporterNotified","siteContactNotified","createdBy","createdAt","updatedAt")
VALUES
  ('WO-DEMO-0001','Harbour Grill Restaurants','1420 Embarcadero Dock 7, San Francisco, CA','Opposite Pier 39 service gate','Marcus Lee','+1-415-555-0110','marcus@harbourgrill.com','Head of Operations',
   '2025-11-20','Morning','09:00-12:00','Own Vehicle','Own Fleet','Completed',true,true,'demo-seed','2025-11-10 10:00:00','2025-11-21 09:00:00'),
  ('WO-DEMO-0002','Metro Hospital Kitchens','2160 S Michigan Ave, Chicago, IL','Service entrance off Cermak Rd','Dr. Karen Ng','+1-312-555-0193','karen@metrohospital.org','Facilities Head',
   '2026-11-12','Morning','08:00-11:00','Third Party','Safexpress','Pending',false,false,'demo-seed','2026-09-05 10:00:00','2026-09-05 10:00:00'),
  ('WO-DEMO-0003','Summit Catering Services','801 Speer Blvd, Denver, CO','Loading bay 3, rear of building','Nina Alvarez','+1-303-555-0178','nina@summitcatering.com','Operations Manager',
   '2026-01-24','Afternoon','13:00-17:00','Third Party','DHL Express','Completed',true,true,'demo-seed','2026-01-15 10:00:00','2026-01-25 09:00:00'),
  ('WO-DEMO-0004','Lakeside Resort & Spa','9800 Collins Ave, Miami, FL','Service dock B behind spa wing','Henrik Olsen','+1-305-555-0227','henrik@lakesideresort.com','Chief Engineer',
   '2026-04-02','Morning','09:00-12:00','Own Vehicle','Own Fleet','Completed',true,true,'demo-seed','2026-03-20 10:00:00','2026-04-03 09:00:00'),
  ('WO-DEMO-0005','Blue Fig Hotels Group','375 Park Ave, New York, NY','Freight elevator entrance, E 52nd St','Amelia Torres','+1-212-555-0132','amelia@bluefighotels.com','Procurement Director',
   '2026-09-25','Morning','07:00-10:00','Own Vehicle','Own Fleet','Confirmed',true,true,'demo-seed','2026-08-25 10:00:00','2026-09-05 09:00:00'),
  ('WO-DEMO-0006','Golden Spoon Franchises','2200 W Camelback Rd, Phoenix, AZ','DC gate 2, north side','Priya Shah','+1-480-555-0214','priya@goldenspoon.com','Supply Chain Lead',
   '2026-10-18','Afternoon','12:00-16:00','Own Vehicle','Own Fleet','Confirmed',true,false,'demo-seed','2026-09-06 10:00:00','2026-09-08 16:00:00');

-- ============ LOGISTICS: FUEL RECORDS (8) ============
INSERT INTO logistics_fuel_records
  ("fuelId","vehicleId","vehicleNumber","vehicleType","driverName","fuelType",quantity,"unitPrice","totalCost",
   "fuelStation",location,odometer,"previousOdometer","distanceCovered","fuelEfficiency","fillType","paymentMethod",
   "invoiceNumber","filledBy","filledDate","filledTime","tripId",notes,status,"verifiedBy",
   "expectedEfficiency","efficiencyVariance","anomalyDetected","createdBy","createdAt","updatedAt")
VALUES
  ('FUEL-DEMO-0001',(SELECT id::text FROM logistics_vehicles WHERE "vehicleCode"='VT-20FT'),'REF-VT-20FT','Container','Murugan Selvam','Diesel',95,96.4,9158,
   'IOCL Avinashi Road','Coimbatore',84210,83820,390,4.1,'Full Tank','Fleet Card','IOC-2025-88121','Murugan Selvam','2025-10-14','05:40',
   (SELECT id::text FROM logistics_trips WHERE "tripNumber"='TRIP-DEMO-0001'),'Pre-trip fill for Chennai Port leg.','verified','Ravi Menon',4.2,-0.1,false,'demo-seed','2025-10-14 05:45:00','2025-10-15 09:00:00'),
  ('FUEL-DEMO-0002',(SELECT id::text FROM logistics_vehicles WHERE "vehicleCode"='VT-TRAILER'),'REF-VT-TRAILER','Trailer','Abdul Rahman','Diesel',210,95.8,20118,
   'HPCL Salem Bypass','Salem',121650,121300,350,3.4,'Full Tank','Fleet Card','HP-2025-45332','Abdul Rahman','2025-12-08','09:20',
   (SELECT id::text FROM logistics_trips WHERE "tripNumber"='TRIP-DEMO-0002'),'Mid-route top-up on JNPT leg.','verified','Ravi Menon',3.5,-0.1,false,'demo-seed','2025-12-08 09:30:00','2025-12-10 09:00:00'),
  ('FUEL-DEMO-0003',(SELECT id::text FROM logistics_vehicles WHERE "vehicleCode"='VT-TATA407'),'REF-VT-TATA407','Truck','Karthik Raja','Diesel',48,96.1,4613,
   'BPCL Hosur Road','Hosur',56290,56110,180,6.2,'Full Tank','Cash','BP-2026-11204','Karthik Raja','2026-01-16','06:50',
   (SELECT id::text FROM logistics_trips WHERE "tripNumber"='TRIP-DEMO-0003'),'Fill during BLR air cargo run.','verified','Ravi Menon',6.0,0.2,false,'demo-seed','2026-01-16 07:00:00','2026-01-17 09:00:00'),
  ('FUEL-DEMO-0004',(SELECT id::text FROM logistics_vehicles WHERE "vehicleCode"='VT-20FT'),'REF-VT-20FT','Container','Murugan Selvam','Diesel',98,97.2,9526,
   'IOCL Avinashi Road','Coimbatore',89040,88650,390,4.0,'Full Tank','Fleet Card','IOC-2026-90411','Murugan Selvam','2026-02-20','05:45',
   (SELECT id::text FROM logistics_trips WHERE "tripNumber"='TRIP-DEMO-0004'),'Pre-trip fill for Chennai Port leg.','verified','Ravi Menon',4.2,-0.2,false,'demo-seed','2026-02-20 05:50:00','2026-02-21 09:00:00'),
  ('FUEL-DEMO-0005',(SELECT id::text FROM logistics_vehicles WHERE "vehicleCode"='VT-VAN'),'REF-VT-VAN','Van','Senthil Kumar','Diesel',35,96.8,3388,
   'Shell Trichy Road','Coimbatore',48110,47820,290,8.3,'Full Tank','UPI','SH-2026-33871','Senthil Kumar','2026-05-12','08:15',
   NULL,'City distribution loop refuel.','verified','Ravi Menon',8.5,-0.2,false,'demo-seed','2026-05-12 08:20:00','2026-05-13 09:00:00'),
  ('FUEL-DEMO-0006',(SELECT id::text FROM logistics_vehicles WHERE "vehicleCode"='VT-TRAILER'),'REF-VT-TRAILER','Trailer','Abdul Rahman','Diesel',205,98.5,20193,
   'IOCL Avinashi Road','Coimbatore',131870,131510,360,3.1,'Full Tank','Fleet Card','IOC-2026-93112','Abdul Rahman','2026-08-10','05:30',
   (SELECT id::text FROM logistics_trips WHERE "tripNumber"='TRIP-DEMO-0005'),'Efficiency below expected; flagged for service check.','verified','Ravi Menon',3.5,-0.4,true,'demo-seed','2026-08-10 05:35:00','2026-08-11 09:00:00'),
  ('FUEL-DEMO-0007',(SELECT id::text FROM logistics_vehicles WHERE "vehicleCode"='VT-TATA407'),'REF-VT-TATA407','Truck','Karthik Raja','Diesel',52,98.9,5143,
   'IOCL Avinashi Road','Coimbatore',61220,60920,300,5.8,'Full Tank','Fleet Card','IOC-2026-95001','Karthik Raja','2026-09-08','05:50',
   (SELECT id::text FROM logistics_trips WHERE "tripNumber"='TRIP-DEMO-0006'),'Pre-trip fill for Chennai Port leg.','pending',NULL,6.0,-0.2,false,'demo-seed','2026-09-08 05:55:00','2026-09-08 05:55:00'),
  ('FUEL-DEMO-0008',(SELECT id::text FROM logistics_vehicles WHERE "vehicleCode"='VT-BIKE'),'REF-VT-BIKE','Motorcycle','Prakash Mani','Petrol',9,108.2,974,
   'HPCL Singanallur','Coimbatore',22140,21960,180,20.0,'Full Tank','Cash','HP-2026-77120','Prakash Mani','2026-06-18','09:00',
   NULL,'Spares delivery rounds.','verified','Ravi Menon',22.0,-2.0,false,'demo-seed','2026-06-18 09:05:00','2026-06-19 09:00:00');

-- ============ LOGISTICS: FREIGHT CHARGES (8) ============
INSERT INTO logistics_freight_charges
  ("shipmentId","tripId","referenceNumber","chargeType","chargeName",description,"calculationMethod",
   quantity,unit,rate,"baseAmount","discountPercentage","discountAmount","amountAfterDiscount",
   "taxType","taxPercentage","taxAmount","igstPercentage","igstAmount","totalAmount",currency,
   "payableBy","payerName","isPaid","paidAt","serviceProviderName","transportCompanyId","transportCompanyName",
   "isApproved","approvedBy","createdBy","createdAt","updatedAt","actualAmount",variance)
VALUES
  ((SELECT id FROM logistics_shipments WHERE "shipmentNumber"='SHP-DEMO-0001'),(SELECT id::text FROM logistics_trips WHERE "tripNumber"='TRIP-DEMO-0001'),'FRC-DEMO-0001','Base Freight','Ocean freight MAA-LAX','20ft container Chennai to Los Angeles.','Flat Rate',1,'Container',165000,165000,0,0,165000,'IGST',5,8250,5,8250,173250,'INR','Shipper','B3 MACBIS',true,'2025-11-05 10:00:00','Maersk Line',(SELECT id::text FROM logistics_transport_companies WHERE "companyCode"='TC-OWN'),'Own Fleet',true,'Ravi Menon','demo-seed','2025-10-15 10:00:00','2025-11-05 10:00:00',173250,0),
  ((SELECT id FROM logistics_shipments WHERE "shipmentNumber"='SHP-DEMO-0001'),(SELECT id::text FROM logistics_trips WHERE "tripNumber"='TRIP-DEMO-0001'),'FRC-DEMO-0002','Customs Clearance','Export clearance MAA','CHA charges including shipping bill filing.','Flat Rate',1,'Shipment',9500,9500,0,0,9500,'GST',18,1710,NULL,NULL,11210,'INR','Shipper','B3 MACBIS',true,'2025-11-05 10:00:00','Meridian CHA',NULL,NULL,true,'Ravi Menon','demo-seed','2025-10-15 10:00:00','2025-11-05 10:00:00',11210,0),
  ((SELECT id FROM logistics_shipments WHERE "shipmentNumber"='SHP-DEMO-0002'),(SELECT id::text FROM logistics_trips WHERE "tripNumber"='TRIP-DEMO-0002'),'FRC-DEMO-0003','Base Freight','Ocean freight NSA-PHX via LAX','40ft trailer load JNPT to Phoenix door.','Flat Rate',1,'Container',242000,242000,2,4840,237160,'IGST',5,11858,5,11858,249018,'INR','Shipper','B3 MACBIS',true,'2026-01-30 10:00:00','MSC',(SELECT id::text FROM logistics_transport_companies WHERE "companyCode"='TC-OWN'),'Own Fleet',true,'Ravi Menon','demo-seed','2025-12-10 10:00:00','2026-01-30 10:00:00',252400,3382),
  ((SELECT id FROM logistics_shipments WHERE "shipmentNumber"='SHP-DEMO-0003'),(SELECT id::text FROM logistics_trips WHERE "tripNumber"='TRIP-DEMO-0003'),'FRC-DEMO-0004','Base Freight','Air freight BLR-DEN','Air cargo 2100 kg chargeable weight.','Per Kg',2100,'kg',185,388500,0,0,388500,'IGST',5,19425,5,19425,407925,'INR','Shipper','B3 MACBIS',true,'2026-02-10 10:00:00','DHL Express',(SELECT id::text FROM logistics_transport_companies WHERE "companyCode"='TC-DHL'),'DHL Express',true,'Ravi Menon','demo-seed','2026-01-17 10:00:00','2026-02-10 10:00:00',407925,0),
  ((SELECT id FROM logistics_shipments WHERE "shipmentNumber"='SHP-DEMO-0004'),(SELECT id::text FROM logistics_trips WHERE "tripNumber"='TRIP-DEMO-0004'),'FRC-DEMO-0005','Base Freight','Ocean freight MAA-MIA','20ft container Chennai to Miami.','Flat Rate',1,'Container',195000,195000,0,0,195000,'IGST',5,9750,5,9750,204750,'INR','Shipper','B3 MACBIS',true,'2026-04-20 10:00:00','Hapag-Lloyd',(SELECT id::text FROM logistics_transport_companies WHERE "companyCode"='TC-OWN'),'Own Fleet',true,'Ravi Menon','demo-seed','2026-02-21 10:00:00','2026-04-20 10:00:00',204750,0),
  ((SELECT id FROM logistics_shipments WHERE "shipmentNumber"='SHP-DEMO-0004'),NULL,'FRC-DEMO-0006','Insurance','Marine cargo insurance','All-risk cover on declared value.','Percentage',1,'Shipment',NULL,14632,0,0,14632,'GST',18,2634,NULL,NULL,17266,'INR','Shipper','B3 MACBIS',true,'2026-03-01 10:00:00','New India Assurance',NULL,NULL,true,'Ravi Menon','demo-seed','2026-02-21 10:00:00','2026-03-01 10:00:00',17266,0),
  ((SELECT id FROM logistics_shipments WHERE "shipmentNumber"='SHP-DEMO-0005'),(SELECT id::text FROM logistics_trips WHERE "tripNumber"='TRIP-DEMO-0005'),'FRC-DEMO-0007','Base Freight','Ocean freight MAA-NYC','Trailer load Chennai to New York door.','Flat Rate',1,'Container',272000,272000,0,0,272000,'IGST',5,13600,5,13600,285600,'INR','Shipper','B3 MACBIS',false,NULL,'CMA CGM',(SELECT id::text FROM logistics_transport_companies WHERE "companyCode"='TC-OWN'),'Own Fleet',true,'Ravi Menon','demo-seed','2026-08-11 10:00:00','2026-09-05 09:00:00',0,0),
  ((SELECT id FROM logistics_shipments WHERE "shipmentNumber"='SHP-DEMO-0006'),(SELECT id::text FROM logistics_trips WHERE "tripNumber"='TRIP-DEMO-0006'),'FRC-DEMO-0008','Handling','Port handling and CFS charges','Stuffing, survey and CFS handling at Chennai.','Per Package',10,'Package',850,8500,0,0,8500,'GST',18,1530,NULL,NULL,10030,'INR','Shipper','B3 MACBIS',false,NULL,'Chennai Port CFS',NULL,NULL,false,NULL,'demo-seed','2026-09-08 17:00:00','2026-09-08 17:00:00',0,0);

-- ============ LOGISTICS: NOTIFICATION LOGS (8) ============
INSERT INTO logistics_notification_logs
  (audience,channel,"woNumber","coordinationId",subject,message,recipients,"recipientCount",status,"createdBy","createdAt","updatedAt")
VALUES
  ('transporter','email','WO-DEMO-0001',(SELECT id::text FROM logistics_delivery_coordinations WHERE "woNumber"='WO-DEMO-0001' AND "createdBy"='demo-seed' LIMIT 1),
   'Pickup scheduled - SHP-DEMO-0001','Container pickup scheduled 2025-10-14 06:00 from B3 Finished Goods Store for Chennai Port.','fleet@b3demo.in',1,'sent','demo-seed','2025-10-12 11:00:00','2025-10-12 11:00:00'),
  ('site_contact','email','WO-DEMO-0001',(SELECT id::text FROM logistics_delivery_coordinations WHERE "woNumber"='WO-DEMO-0001' AND "createdBy"='demo-seed' LIMIT 1),
   'Your order SO-DEMO-0001 has shipped','Shipment SHP-DEMO-0001 dispatched; ETA San Francisco 2025-11-20.','marcus@harbourgrill.com',1,'sent','demo-seed','2025-10-14 17:00:00','2025-10-14 17:00:00'),
  ('site_contact','sms','WO-DEMO-0003',(SELECT id::text FROM logistics_delivery_coordinations WHERE "woNumber"='WO-DEMO-0003' AND "createdBy"='demo-seed' LIMIT 1),
   'Delivery today - SO-DEMO-0003','Air consignment arriving Denver site today between 13:00-17:00.','+1-303-555-0178',1,'delivered','demo-seed','2026-01-24 08:00:00','2026-01-24 08:05:00'),
  ('site_contact','email','WO-DEMO-0004',(SELECT id::text FROM logistics_delivery_coordinations WHERE "woNumber"='WO-DEMO-0004' AND "createdBy"='demo-seed' LIMIT 1),
   'Delivery confirmation - SO-DEMO-0004','Shipment SHP-DEMO-0004 delivered 2026-04-02 10:20 and signed by Henrik Olsen.','henrik@lakesideresort.com',1,'sent','demo-seed','2026-04-02 11:00:00','2026-04-02 11:00:00'),
  ('site_contact','email','WO-DEMO-0005',(SELECT id::text FROM logistics_delivery_coordinations WHERE "woNumber"='WO-DEMO-0005' AND "createdBy"='demo-seed' LIMIT 1),
   'Shipment update - SO-DEMO-0005','Vessel cleared Suez 2026-09-01; ETA New York 2026-09-25.','amelia@bluefighotels.com',1,'sent','demo-seed','2026-09-01 09:00:00','2026-09-01 09:00:00'),
  ('transporter','in_app','WO-DEMO-0006',(SELECT id::text FROM logistics_delivery_coordinations WHERE "woNumber"='WO-DEMO-0006' AND "createdBy"='demo-seed' LIMIT 1),
   'Trip assigned - TRIP-DEMO-0006','Karthik Raja assigned to Chennai Port leg departing 2026-09-08 06:00.','driver.karthik',1,'sent','demo-seed','2026-09-06 11:00:00','2026-09-06 11:00:00'),
  ('internal','in_app','WO-DEMO-0002',(SELECT id::text FROM logistics_delivery_coordinations WHERE "woNumber"='WO-DEMO-0002' AND "createdBy"='demo-seed' LIMIT 1),
   'Coordination pending - SO-DEMO-0007','Delivery coordination for Metro Hospital Kitchens awaiting site contact confirmation.','logistics-team',4,'sent','demo-seed','2026-09-05 11:00:00','2026-09-05 11:00:00'),
  ('site_contact','whatsapp','WO-DEMO-0006',(SELECT id::text FROM logistics_delivery_coordinations WHERE "woNumber"='WO-DEMO-0006' AND "createdBy"='demo-seed' LIMIT 1),
   'Shipment dispatched - SO-DEMO-0006','Shipment SHP-DEMO-0006 dispatched 2026-09-08; ETA Phoenix 2026-10-18.','+1-480-555-0214',1,'delivered','demo-seed','2026-09-08 17:30:00','2026-09-08 17:35:00');

-- Restore the schema (no default company).
ALTER TABLE "audit_plans" ALTER COLUMN "companyId" DROP DEFAULT;
ALTER TABLE "audit_findings" ALTER COLUMN "companyId" DROP DEFAULT;
ALTER TABLE "inspections" ALTER COLUMN "companyId" DROP DEFAULT;
ALTER TABLE "inspection_results" ALTER COLUMN "companyId" DROP DEFAULT;
ALTER TABLE "ncrs" ALTER COLUMN "companyId" DROP DEFAULT;
ALTER TABLE "non_conformances" ALTER COLUMN "companyId" DROP DEFAULT;
ALTER TABLE "capas" ALTER COLUMN "companyId" DROP DEFAULT;
ALTER TABLE "corrective_actions" ALTER COLUMN "companyId" DROP DEFAULT;
ALTER TABLE "preventive_actions" ALTER COLUMN "companyId" DROP DEFAULT;
ALTER TABLE "quality_alerts" ALTER COLUMN "companyId" DROP DEFAULT;
ALTER TABLE "quality_rework_items" ALTER COLUMN "companyId" DROP DEFAULT;
ALTER TABLE "logistics_drivers" ALTER COLUMN "companyId" DROP DEFAULT;
ALTER TABLE "logistics_routes" ALTER COLUMN "companyId" DROP DEFAULT;
ALTER TABLE "logistics_trips" ALTER COLUMN "companyId" DROP DEFAULT;
ALTER TABLE "logistics_shipments" ALTER COLUMN "companyId" DROP DEFAULT;
ALTER TABLE "logistics_shipment_items" ALTER COLUMN "companyId" DROP DEFAULT;
ALTER TABLE "logistics_tracking_events" ALTER COLUMN "companyId" DROP DEFAULT;
ALTER TABLE "logistics_delivery_notes" ALTER COLUMN "companyId" DROP DEFAULT;
ALTER TABLE "logistics_delivery_coordinations" ALTER COLUMN "companyId" DROP DEFAULT;
ALTER TABLE "logistics_fuel_records" ALTER COLUMN "companyId" DROP DEFAULT;
ALTER TABLE "logistics_freight_charges" ALTER COLUMN "companyId" DROP DEFAULT;
ALTER TABLE "logistics_notification_logs" ALTER COLUMN "companyId" DROP DEFAULT;


-- ---------------------------------------------------------------------------
-- Carriers, carrier contracts and rate cards (fictitious companies).
-- Contracts and rates hang off logistics_carriers; the same five carriers are
-- also transport companies so shipments can pick them. Keys:
--   CAR-DEMO- (logistics_carriers), LCC-DEMO- (contracts), RATE-DEMO- (rates),
--   TC-DEMO- (logistics_transport_companies). All rows are the anchor company's.
-- ---------------------------------------------------------------------------
DELETE FROM logistics_carrier_rates
 WHERE "companyId" = 'b3000000-0000-4000-8000-000000000001' AND "rateCode" LIKE 'RATE-DEMO-%';
DELETE FROM logistics_carrier_contracts
 WHERE "companyId" = 'b3000000-0000-4000-8000-000000000001' AND "contractCode" LIKE 'LCC-DEMO-%';
DELETE FROM logistics_carrier_performance
 WHERE "carrierId" IN (SELECT id FROM logistics_carriers
                        WHERE "companyId" = 'b3000000-0000-4000-8000-000000000001' AND "carrierCode" LIKE 'CAR-DEMO-%');
DELETE FROM logistics_carriers
 WHERE "companyId" = 'b3000000-0000-4000-8000-000000000001' AND "carrierCode" LIKE 'CAR-DEMO-%';

INSERT INTO logistics_carriers (id, "carrierCode", "carrierName", "carrierType", category, "contactPerson", "contactEmail", "contactPhone",
  address, city, state, country, pincode, "gstNumber", "panNumber", "serviceAreas", "serviceModes", "specialCapabilities",
  "transitTimeDays", "reliabilityScore", "onTimeDeliveryRate", "damageRate", "paymentTerms", "creditDays", "creditLimit",
  "insuranceCoverage", "contractStartDate", "contractEndDate", status, rating, remarks, "companyId", "updatedAt") VALUES
  (gen_random_uuid()::text,'CAR-DEMO-01','Swiftline Cargo Pvt Ltd','road','FTL','Rohan Mehta','ops@swiftline-cargo.example','+91-22-5550-1101',
   'Plot 14, Bhiwandi Logistics Park','Bhiwandi','Maharashtra','India','421302','27AAACS0001A1Z5','AAACS0001A',
   ARRAY['West','North','South'],ARRAY['FTL','PTL'],ARRAY['Heavy equipment','Tail-lift trucks'],
   4,92.5,94.0,0.40,'Net 30',30,2500000,5000000,'2025-10-01','2027-09-30','active',4.4,'Primary road carrier for kitchen equipment loads','b3000000-0000-4000-8000-000000000001',now()),
  (gen_random_uuid()::text,'CAR-DEMO-02','Deccan Roadways','road','PTL','Anjali Rao','dispatch@deccanroadways.example','+91-40-5550-2202',
   '7-1-22 Industrial Estate, Balanagar','Hyderabad','Telangana','India','500037','36AAACD0002B1Z3','AAACD0002B',
   ARRAY['South','East'],ARRAY['PTL'],ARRAY['Part loads','Same-city delivery'],
   3,88.0,90.5,0.70,'Net 15',15,800000,1500000,'2026-04-01','2027-03-31','active',4.1,NULL,'b3000000-0000-4000-8000-000000000001',now()),
  (gen_random_uuid()::text,'CAR-DEMO-03','Konkan Coastal Freight','sea','Coastal','Vikram Naik','bookings@konkanfreight.example','+91-832-555-0303',
   'Berth Road, Mormugao Port Area','Vasco da Gama','Goa','India','403802','30AAACK0003C1Z1','AAACK0003C',
   ARRAY['West Coast','Middle East'],ARRAY['FCL','LCL'],ARRAY['Export documentation','Container stuffing'],
   12,85.0,86.0,0.90,'Net 45',45,1500000,10000000,'2025-01-01','2026-06-30','active',3.9,'Export and coastal moves','b3000000-0000-4000-8000-000000000001',now()),
  (gen_random_uuid()::text,'CAR-DEMO-04','Skybridge Air Logistics','air','Express','Meera Iyer','air@skybridge-logistics.example','+91-80-5550-4404',
   'Cargo Terminal 2, Kempegowda Airport','Bengaluru','Karnataka','India','560300','29AAACS0004D1Z9','AAACS0004D',
   ARRAY['Domestic','International'],ARRAY['Air'],ARRAY['Urgent spares','Temperature control'],
   1,95.0,97.0,0.10,'Net 30',30,1000000,3000000,'2026-01-01','2026-12-31','active',4.6,'Urgent spares and samples only','b3000000-0000-4000-8000-000000000001',now()),
  (gen_random_uuid()::text,'CAR-DEMO-05','Northstar Express Couriers','courier','Parcel','Imran Qureshi','support@northstar-express.example','+91-11-5550-5505',
   'B-41 Okhla Industrial Area Phase II','New Delhi','Delhi','India','110020','07AAACN0005E1Z7','AAACN0005E',
   ARRAY['Pan India'],ARRAY['Courier'],ARRAY['Documents','Small parts'],
   2,90.0,93.0,0.20,'Net 15',15,300000,500000,NULL,NULL,'active',4.2,'Spot use, no current contract','b3000000-0000-4000-8000-000000000001',now());

INSERT INTO logistics_carrier_contracts (id, "contractCode", "carrierId", "contractName", "contractType", "startDate", "endDate", "autoRenew",
  "volumeCommitment", "volumeUnit", "minimumGuarantee", "paymentTerms", "creditDays", "penaltyClause", "slaTerms", "liabilityLimit",
  "specialTerms", "signedBy", "signedDate", status, "approvedBy", "approvedAt", "terminatedBy", "terminatedAt", "terminationReason",
  "companyId", "updatedAt")
SELECT gen_random_uuid()::text, v.code, c.id, v.name, v.ctype, v.s::timestamp, v.e::timestamp, v.auto,
       v.vol, v.unit, v.mg, v.terms, v.days, v.penalty, jsonb_build_object('text', v.sla), v.liab,
       v.special, v.signed, v.signed_on::timestamp, v.status, v.appr, v.appr_on::timestamp, v.term_by, v.term_on::timestamp, v.term_reason,
       'b3000000-0000-4000-8000-000000000001', now()
FROM (VALUES
  ('LCC-DEMO-001','CAR-DEMO-01','Swiftline annual road freight 2025-27','annual','2025-10-01','2027-09-30',true,
   1200,'tonnes',1800000,'Net 30',30,'2% of invoice per day late, capped at 10%','95% on-time; damage under 0.5%; POD within 48 h',2500000,
   'Tail-lift trucks for site deliveries at no extra charge','Rohan Mehta','2025-09-20','active','demo-seed','2025-09-25',NULL,NULL,NULL),
  ('LCC-DEMO-002','CAR-DEMO-02','Deccan Roadways part-load rate contract','annual','2026-04-01','2027-03-31',false,
   300,'tonnes',600000,'Net 15',15,'Rs 1,000 per late consignment','92% on-time within South zone',800000,
   NULL,'Anjali Rao','2026-03-25','active','demo-seed','2026-03-28',NULL,NULL,NULL),
  ('LCC-DEMO-003','CAR-DEMO-03','Konkan coastal and export freight','project','2025-01-01','2026-06-30',false,
   40,'containers',2400000,'Net 45',45,'Demurrage borne by carrier when caused by late booking','Vessel booking confirmed 7 days before cut-off',5000000,
   'Export documentation included','Vikram Naik','2024-12-18','expired','demo-seed','2024-12-20',NULL,NULL,NULL),
  ('LCC-DEMO-004','CAR-DEMO-04','Skybridge urgent spares air contract','annual','2026-01-01','2026-12-31',true,
   15,'tonnes',900000,'Net 30',30,'Full refund of freight when next-flight-out is missed','Next flight out; 24 h door to door metro to metro',1000000,
   NULL,'Meera Iyer','2025-12-15','active','demo-seed','2025-12-20',NULL,NULL,NULL),
  ('LCC-DEMO-005','CAR-DEMO-05','Northstar parcel contract 2027','annual','2027-01-01','2027-12-31',false,
   5000,'parcels',250000,'Net 15',15,NULL,'Next-day delivery in metros, 3 days elsewhere',100000,
   'Pickup from plant daily at 17:00',NULL,NULL,'pending_approval',NULL,NULL,NULL,NULL,NULL),
  ('LCC-DEMO-006','CAR-DEMO-02','Deccan Roadways full-load trial','spot','2025-06-01','2026-05-31',false,
   NULL,NULL,150000,'Net 15',15,NULL,'Best effort',300000,
   NULL,'Anjali Rao','2025-05-28','terminated','demo-seed','2025-05-30','demo-seed','2025-11-15','Replaced by the part-load rate contract after repeated late pickups')
) AS v(code, carrier, name, ctype, s, e, auto, vol, unit, mg, terms, days, penalty, sla, liab, special, signed, signed_on, status, appr, appr_on, term_by, term_on, term_reason)
JOIN logistics_carriers c ON c."carrierCode" = v.carrier AND c."companyId" = 'b3000000-0000-4000-8000-000000000001';

INSERT INTO logistics_carrier_rates (id, "rateCode", "carrierId", "rateType", "serviceType", "originZone", "destinationZone", "originCity", "destinationCity",
  "weightFrom", "weightTo", "baseRate", "ratePerKg", "ratePerKm", "minimumCharge", "fuelSurchargePercent", "insurancePercent", "gstPercent",
  "effectiveFrom", "effectiveTo", status, remarks, "companyId", "updatedAt")
SELECT gen_random_uuid()::text, v.code, c.id, v.rtype, v.service, v.oz, v.dz, v.oc, v.dc,
       v.wf, v.wt, v.base, v.perkg, v.perkm, v.minc, v.fuel, v.ins, v.gst, v.ef::timestamp, v.et::timestamp, v.status, v.remarks,
       'b3000000-0000-4000-8000-000000000001', now()
FROM (VALUES
  ('RATE-DEMO-001','CAR-DEMO-01','weight','standard','West','North','Mumbai','Delhi',500,10000,4500,9.50,NULL,6000,12.0,0.20,12.0,'2025-10-01','2027-09-30','active',NULL),
  ('RATE-DEMO-002','CAR-DEMO-01','weight','standard','West','South','Mumbai','Bengaluru',500,10000,4000,8.75,NULL,5500,12.0,0.20,12.0,'2025-10-01','2027-09-30','active',NULL),
  ('RATE-DEMO-003','CAR-DEMO-01','distance','express','West','West','Mumbai','Pune',NULL,NULL,3500,NULL,38.00,3500,10.0,0.20,12.0,'2025-10-01','2027-09-30','active','Dedicated truck, same day'),
  ('RATE-DEMO-004','CAR-DEMO-02','weight','standard','South','South','Hyderabad','Chennai',50,3000,1200,11.00,NULL,1500,8.0,0.25,12.0,'2026-04-01','2027-03-31','active',NULL),
  ('RATE-DEMO-005','CAR-DEMO-02','weight','standard','South','East','Hyderabad','Kolkata',50,3000,1800,13.50,NULL,2200,8.0,0.25,12.0,'2026-04-01','2027-03-31','active',NULL),
  ('RATE-DEMO-006','CAR-DEMO-03','unit','standard','West Coast','Middle East','Mormugao','Jebel Ali',NULL,NULL,62000,NULL,NULL,62000,15.0,0.30,0.0,'2025-01-01','2026-06-30','expired','Per 20 ft container'),
  ('RATE-DEMO-007','CAR-DEMO-04','weight','express','South','North','Bengaluru','Delhi',1,500,2500,85.00,NULL,2500,18.0,0.50,18.0,'2026-01-01','2026-12-31','active',NULL),
  ('RATE-DEMO-008','CAR-DEMO-04','weight','express','South','West','Bengaluru','Mumbai',1,500,2200,78.00,NULL,2200,18.0,0.50,18.0,'2026-01-01','2026-12-31','active',NULL),
  ('RATE-DEMO-009','CAR-DEMO-05','weight','standard','North','Pan India',NULL,NULL,0.5,30,120,42.00,NULL,150,10.0,0.00,18.0,'2026-07-01',NULL,'active','Parcel slab rate'),
  ('RATE-DEMO-010','CAR-DEMO-05','weight','express','North','Metros',NULL,NULL,0.5,30,180,60.00,NULL,220,10.0,0.00,18.0,'2026-07-01',NULL,'active','Next-day metro service')
) AS v(code, carrier, rtype, service, oz, dz, oc, dc, wf, wt, base, perkg, perkm, minc, fuel, ins, gst, ef, et, status, remarks)
JOIN logistics_carriers c ON c."carrierCode" = v.carrier AND c."companyId" = 'b3000000-0000-4000-8000-000000000001';

-- The same carriers as transport companies (the shipment carrier picker and /logistics/carriers).
DELETE FROM logistics_transport_companies
 WHERE "companyId" = 'b3000000-0000-4000-8000-000000000001' AND "companyCode" LIKE 'TC-DEMO-%'
   AND id::text NOT IN (SELECT "transportCompanyId" FROM logistics_shipments WHERE "transportCompanyId" IS NOT NULL);
INSERT INTO logistics_transport_companies ("companyCode", "companyName", "legalName", "companyType", status, address, city, state, "postalCode", country,
  email, phone, "contactPersonName", "contactPersonEmail", "contactPersonPhone", "gstNumber", "panNumber", "serviceTypes", "serviceAreas",
  "hasGpsTracking", "providesInsurance", "numberOfVehicles", "numberOfDrivers", "perKgRate", "paymentTerms", "creditDays",
  "contractNumber", "contractStartDate", "contractEndDate", "contractStatus", "companyId", "createdBy")
SELECT v.* FROM (VALUES
  ('TC-DEMO-01','Swiftline Cargo','Swiftline Cargo Pvt Ltd','Third Party'::logistics_transport_companies_companytype_enum,'Active'::logistics_transport_companies_status_enum,
   'Plot 14, Bhiwandi Logistics Park','Bhiwandi','Maharashtra','421302','India','ops@swiftline-cargo.example','+91-22-5550-1101',
   'Rohan Mehta','rohan.mehta@swiftline-cargo.example','+91-98200-01101','27AAACS0001A1Z5','AAACS0001A','FTL,PTL','West,North,South',
   true,true,42,55,9.50,'Net 30',30,'LCC-DEMO-001','2025-10-01'::date,'2027-09-30'::date,'active','b3000000-0000-4000-8000-000000000001','demo-seed'),
  ('TC-DEMO-02','Deccan Roadways','Deccan Roadways LLP','Third Party','Active',
   '7-1-22 Industrial Estate, Balanagar','Hyderabad','Telangana','500037','India','dispatch@deccanroadways.example','+91-40-5550-2202',
   'Anjali Rao','anjali.rao@deccanroadways.example','+91-98490-02202','36AAACD0002B1Z3','AAACD0002B','PTL','South,East',
   true,false,18,22,11.00,'Net 15',15,'LCC-DEMO-002','2026-04-01','2027-03-31','active','b3000000-0000-4000-8000-000000000001','demo-seed'),
  ('TC-DEMO-03','Konkan Coastal Freight','Konkan Coastal Freight Pvt Ltd','Shipping Line','Active',
   'Berth Road, Mormugao Port Area','Vasco da Gama','Goa','403802','India','bookings@konkanfreight.example','+91-832-555-0303',
   'Vikram Naik','vikram.naik@konkanfreight.example','+91-98220-03303','30AAACK0003C1Z1','AAACK0003C','FCL,LCL','West Coast,Middle East',
   false,true,0,0,NULL,'Net 45',45,'LCC-DEMO-003','2025-01-01','2026-06-30','expired','b3000000-0000-4000-8000-000000000001','demo-seed'),
  ('TC-DEMO-04','Skybridge Air Logistics','Skybridge Air Logistics Pvt Ltd','Airline','Active',
   'Cargo Terminal 2, Kempegowda Airport','Bengaluru','Karnataka','560300','India','air@skybridge-logistics.example','+91-80-5550-4404',
   'Meera Iyer','meera.iyer@skybridge-logistics.example','+91-98450-04404','29AAACS0004D1Z9','AAACS0004D','Air Express','Domestic,International',
   true,true,0,0,85.00,'Net 30',30,'LCC-DEMO-004','2026-01-01','2026-12-31','active','b3000000-0000-4000-8000-000000000001','demo-seed'),
  ('TC-DEMO-05','Northstar Express Couriers','Northstar Express Couriers Pvt Ltd','Courier','Active',
   'B-41 Okhla Industrial Area Phase II','New Delhi','Delhi','110020','India','support@northstar-express.example','+91-11-5550-5505',
   'Imran Qureshi','imran.qureshi@northstar-express.example','+91-98110-05505','07AAACN0005E1Z7','AAACN0005E','Courier','Pan India',
   true,false,60,75,42.00,'Net 15',15,NULL,NULL,NULL,NULL,'b3000000-0000-4000-8000-000000000001','demo-seed')
) AS v
WHERE NOT EXISTS (SELECT 1 FROM logistics_transport_companies t
                   WHERE t."companyId" = 'b3000000-0000-4000-8000-000000000001' AND t."companyCode" = v.column1);
