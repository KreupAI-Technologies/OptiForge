-- Demo seed: file 47 wrote dates where the dock door numbers belong. This gives
-- those rows their door numbers (only while the value still is a date), and adds
-- three shipments on their way in from suppliers, for the Inbound screen.
-- Removes nothing. Safe to run again.
-- companyId anchors to core_companies row b3000000-0000-4000-8000-000000000001.
\set company '''b3000000-0000-4000-8000-000000000001'''

UPDATE logistics_dock_doors t SET "doorNo" = v.door
FROM (VALUES
  ('6c82326a-58d6-4328-84c1-84b526073fb6', 'D-01'),
  ('1938730a-819a-4c98-80a4-b4dfc8e235ab', 'D-02'),
  ('9c512188-f713-45e8-876e-0d3e41f6f7bf', 'D-03'),
  ('7cd8cab5-03c7-4286-850f-09fd45a45c46', 'D-04')
) AS v(id, door)
WHERE t.id::text = v.id AND t."doorNo" ~ '^\d{4}-\d\d-\d\d$';

UPDATE logistics_dock_schedules t SET "dockNumber" = v.door
FROM (VALUES
  ('885cce8e-342e-49dc-8adb-fa28d9545d2c', 'D-01'),
  ('29f316b4-8da9-4108-806f-33b51014c591', 'D-02'),
  ('e751f776-897b-45ce-87d5-865afd628856', 'D-03')
) AS v(id, door)
WHERE t.id::text = v.id AND t."dockNumber" ~ '^\d{4}-\d\d-\d\d$';

UPDATE logistics_yard_management t SET "assignedDock" = v.door
FROM (VALUES
  ('bda51e44-b5fa-4b20-81cc-41c2af599604', 'D-01'),
  ('a15a5684-e3cf-41c5-88eb-866acc900e18', 'D-03')
) AS v(id, door)
WHERE t.id::text = v.id AND t."assignedDock" ~ '^\d{4}-\d\d-\d\d$';

UPDATE logistics_yard_vehicles t SET "dockAssigned" = v.door
FROM (VALUES
  ('99268c61-95b7-4591-8190-5f6e0c21af04', 'D-01'),
  ('274359c9-5c4e-4ba2-839b-c1e9cd09f0d4', 'D-03')
) AS v(id, door)
WHERE t.id::text = v.id AND t."dockAssigned" ~ '^\d{4}-\d\d-\d\d$';

UPDATE logistics_cross_dock_operations t SET "dockDoor" = v.door
FROM (VALUES
  ('bdf8353f-50b8-4c52-8f7d-f8f391485708', 'D-02'),
  ('5ada2868-6fc0-4330-8120-87f1fd702c7b', 'D-04')
) AS v(id, door)
WHERE t.id::text = v.id AND t."dockDoor" ~ '^\d{4}-\d\d-\d\d$';

INSERT INTO logistics_shipments
  (id, "companyId", "shipmentNumber", "referenceNumber", "poNumber", "trackingNumber", "shipmentType", status,
   priority, "shipmentMode", "originType", "originName", "originCity", "originCountry",
   "destinationType", "destinationName", "destinationCity", "destinationCountry",
   "purchaseOrderId", "carrierName", "transportCompanyName", "totalPackages", "totalWeight", "declaredValue", currency,
   "plannedPickupDate", "plannedDeliveryDate", "estimatedDeliveryDate", "actualDeliveryDate", "dispatchedDate",
   "freightCharges", "totalAmount", "createdBy")
SELECT v.id::uuid, :company, v.no, v.po, v.po, v.tracking, 'Inbound', v.status,
       v.priority, 'Road', 'Supplier', coalesce(po."vendorName", v.supplier), v.city, 'India',
       'Warehouse', 'Raw Material Store', 'Coimbatore', 'India',
       po.id::text, v.carrier, v.carrier, v.packages, v.weight, coalesce(po."totalAmount", v.value), 'INR',
       CURRENT_DATE + v.pickup + TIME '09:00', CURRENT_DATE + v.due + TIME '11:00', CURRENT_DATE + v.due + TIME '11:00',
       CASE WHEN v.status = 'Delivered' THEN CURRENT_DATE + v.due + TIME '10:20' END,
       CASE WHEN v.status <> 'Confirmed' THEN CURRENT_DATE + v.pickup + TIME '09:40' END,
       v.freight, v.freight, 'demo-seed'
FROM (VALUES
  ('5a570000-0000-4000-8000-000000000001', 'SHP-IN-DEMO-01', 'PO-DEMO-0011', 'WGC-IN-55120', 'In Transit', 'High',
   'ElectroTech Supplies', 'Pune', 'Westghat Carriers', 6, 420.0, 129800.0, -1, 1, 7400.0),
  ('5a570000-0000-4000-8000-000000000002', 'SHP-IN-DEMO-02', 'PO-DEMO-0012', 'DCR-IN-20931', 'Confirmed', 'Normal',
   'Bharat Metal Works Pvt. Ltd.', 'Chennai', 'Deccan Roadways', 11, 3650.0, 330636.0, 2, 4, 12800.0),
  ('5a570000-0000-4000-8000-000000000003', 'SHP-IN-DEMO-03', 'PO-DEMO-0010', 'SWC-IN-77410', 'Delivered', 'Normal',
   'Industrial Components Ltd.', 'Bengaluru', 'Swiftline Cargo Pvt Ltd', 4, 260.0, 132160.0, -6, -4, 5200.0)
) AS v(id, no, po, tracking, status, priority, supplier, city, carrier, packages, weight, value, pickup, due, freight)
LEFT JOIN purchase_orders po ON po."companyId" = :company AND po."poNumber" = v.po
ON CONFLICT DO NOTHING;
