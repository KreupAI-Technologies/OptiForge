-- Demo seed: values for the figures and form boxes the screens now keep.
-- Lets the two ticket rules that wait for time run by themselves, gives the
-- sample incidents their affected users and downtime, the aggregate plans
-- their monthly split and cost, and the manufacturing masters the details
-- their forms now save.
-- Needs migrations 1798360000000 and 1798370000000. Removes no rows and only
-- fills what is still empty. Safe to run again.
-- companyId anchors to core_companies row b3000000-0000-4000-8000-000000000001.
\set company '''b3000000-0000-4000-8000-000000000001'''

-- Ticket rules on the clock. They start from now: tickets already past the time stay as they are.
UPDATE support_automation_rules t
SET trigger = v.trigger::json, "activeSince" = now()
FROM (VALUES
  ('DEMO-AUT-003',
   '{"type": "SLA Threshold", "conditions": ["Time Used % at least 80"], "criteria": [{"field": "Time Used %", "operator": "at least", "value": "80"}]}'),
  ('DEMO-AUT-004',
   '{"type": "Time-based", "conditions": ["Status equals resolved", "Hours In Status at least 72"], "criteria": [{"field": "Status", "operator": "equals", "value": "resolved"}, {"field": "Hours In Status", "operator": "at least", "value": "72"}]}')
) AS v(rule, trigger)
WHERE t."companyId" = :company AND t."ruleId" = v.rule
  AND coalesce(json_array_length(t.trigger->'criteria'), 0) = 0
  AND t.trigger->>'type' IN ('SLA Threshold', 'Time-based');

UPDATE itil_incidents t
SET "affectedUsers" = v.users, "downtimeMinutes" = v.minutes, details = v.details::jsonb
FROM (VALUES
  ('INC-DEMO-0001', 420, 213, '{"businessImpact": "No orders, stock moves or dispatches could be entered in any plant", "workaround": "Dispatch notes written by hand and entered afterwards"}'),
  ('INC-DEMO-0002', 85, 0, '{"businessImpact": "Approval and delivery mails arrived over two hours late", "workaround": "Approvers checked their inbox in the application"}'),
  ('INC-DEMO-0003', 6, 255, '{"businessImpact": "One assembly station recorded its work on paper", "workaround": "Operators used the terminal of the next station"}'),
  ('INC-DEMO-0004', 38, 95, '{"businessImpact": "Remote sales team lost its connection several times a day", "workaround": "Reconnect, or use the web address without VPN"}'),
  ('INC-DEMO-0005', 4, 0, '{"businessImpact": "Half-year payroll registers cannot be printed in one go", "workaround": "Run the report for three months at a time"}'),
  ('INC-DEMO-0006', 12, 0, '{"businessImpact": "Picking is slower while scanners are paired again", "workaround": "Switch the scanner off and on to pair it again"}'),
  ('INC-DEMO-0007', 9, 335, '{"businessImpact": "Collections team worked from the day-old receivables list", "workaround": "Receivables aging report run directly"}'),
  ('INC-DEMO-0008', 15, 0, '{"businessImpact": "Large CAD drawings cannot be attached to projects", "workaround": "Split or compress the drawing below 10 MB"}')
) AS v(number, users, minutes, details)
WHERE t."companyId" = :company AND t."incidentNumber" = v.number
  AND t."affectedUsers" IS NULL AND t."downtimeMinutes" IS NULL AND t.details IS NULL;

UPDATE itil_problems t SET details = v.details::jsonb
FROM (VALUES
  ('PRB-DEMO-0001', '{"symptoms": "Pages hang, then all users get a gateway error at month end", "estimatedResolutionTime": "3 weeks"}'),
  ('PRB-DEMO-0002', '{"symptoms": "Mails queue for hours after a bulk send", "estimatedResolutionTime": "2 months"}'),
  ('PRB-DEMO-0003', '{"symptoms": "Reports over more than six months time out", "estimatedResolutionTime": "6 weeks"}'),
  ('PRB-DEMO-0004', '{"symptoms": "Scanners drop their Bluetooth pairing at random", "estimatedResolutionTime": "1 month"}')
) AS v(number, details)
WHERE t."companyId" = :company AND t."problemNumber" = v.number AND t.details IS NULL;

-- Aggregate plans: the months split over regular time, overtime and
-- subcontracting, with workers and cost, as aggregate-plan-engine.ts works them out.
UPDATE production_aggregate_plans t
SET rates = v.rates::jsonb, "periodData" = v.months::jsonb, costs = v.costs::jsonb
FROM (VALUES
  ('DEMO-AGP-001',
   '{"unitsPerWorker":10.5,"startingWorkers":20,"regularCostPerUnit":6760,"overtimeCostPerUnit":8400,"holdingCostPerUnit":746}',
   '[{"period":"2025-10","demand":210,"production":220,"inventory":38,"regularTimeCapacity":210,"overtimeCapacity":30,"beginningInventory":28,"regularTimeProduction":210,"overtimeProduction":10,"subcontractingProduction":0,"requiredWorkers":20,"hiredWorkers":0,"laidOffWorkers":0,"productionCost":1419600,"inventoryCost":28348,"overtimeCost":84000,"subcontractingCost":0,"hiringCost":0,"layoffCost":0,"totalCost":1531948},
     {"period":"2025-11","demand":225,"production":220,"inventory":33,"regularTimeCapacity":210,"overtimeCapacity":30,"beginningInventory":38,"regularTimeProduction":210,"overtimeProduction":10,"subcontractingProduction":0,"requiredWorkers":20,"hiredWorkers":0,"laidOffWorkers":0,"productionCost":1419600,"inventoryCost":24618,"overtimeCost":84000,"subcontractingCost":0,"hiringCost":0,"layoffCost":0,"totalCost":1528218},
     {"period":"2025-12","demand":180,"production":200,"inventory":53,"regularTimeCapacity":210,"overtimeCapacity":30,"beginningInventory":33,"regularTimeProduction":200,"overtimeProduction":0,"subcontractingProduction":0,"requiredWorkers":20,"hiredWorkers":0,"laidOffWorkers":0,"productionCost":1352000,"inventoryCost":39538,"overtimeCost":0,"subcontractingCost":0,"hiringCost":0,"layoffCost":0,"totalCost":1391538},
     {"period":"2026-01","demand":230,"production":220,"inventory":43,"regularTimeCapacity":210,"overtimeCapacity":30,"beginningInventory":53,"regularTimeProduction":210,"overtimeProduction":10,"subcontractingProduction":0,"requiredWorkers":20,"hiredWorkers":0,"laidOffWorkers":0,"productionCost":1419600,"inventoryCost":32078,"overtimeCost":84000,"subcontractingCost":0,"hiringCost":0,"layoffCost":0,"totalCost":1535678},
     {"period":"2026-02","demand":215,"production":220,"inventory":48,"regularTimeCapacity":210,"overtimeCapacity":30,"beginningInventory":43,"regularTimeProduction":210,"overtimeProduction":10,"subcontractingProduction":0,"requiredWorkers":20,"hiredWorkers":0,"laidOffWorkers":0,"productionCost":1419600,"inventoryCost":35808,"overtimeCost":84000,"subcontractingCost":0,"hiringCost":0,"layoffCost":0,"totalCost":1539408},
     {"period":"2026-03","demand":235,"production":220,"inventory":33,"regularTimeCapacity":210,"overtimeCapacity":30,"beginningInventory":48,"regularTimeProduction":210,"overtimeProduction":10,"subcontractingProduction":0,"requiredWorkers":20,"hiredWorkers":0,"laidOffWorkers":0,"productionCost":1419600,"inventoryCost":24618,"overtimeCost":84000,"subcontractingCost":0,"hiringCost":0,"layoffCost":0,"totalCost":1528218}]',
   '{"regularLaborCost":8450000,"overtimeCost":420000,"inventoryHoldingCost":185008,"backlogCost":0,"hiringCost":0,"firingCost":0,"subcontractingCost":0,"totalCost":9055008}'),
  ('DEMO-AGP-002',
   '{"unitsPerWorker":10,"startingWorkers":24,"regularCostPerUnit":6333.33,"overtimeCostPerUnit":9384.62,"subcontractCostPerUnit":10000,"holdingCostPerUnit":802.26}',
   '[{"period":"2026-04","demand":240,"production":240,"inventory":33,"regularTimeCapacity":240,"overtimeCapacity":15,"beginningInventory":33,"regularTimeProduction":240,"overtimeProduction":0,"subcontractingProduction":0,"requiredWorkers":24,"hiredWorkers":0,"laidOffWorkers":0,"productionCost":1519999.2,"inventoryCost":26474.58,"overtimeCost":0,"subcontractingCost":0,"hiringCost":0,"layoffCost":0,"totalCost":1546473.78},
     {"period":"2026-05","demand":255,"production":250,"inventory":28,"regularTimeCapacity":240,"overtimeCapacity":15,"beginningInventory":33,"regularTimeProduction":240,"overtimeProduction":10,"subcontractingProduction":0,"requiredWorkers":24,"hiredWorkers":0,"laidOffWorkers":0,"productionCost":1519999.2,"inventoryCost":22463.28,"overtimeCost":93846.2,"subcontractingCost":0,"hiringCost":0,"layoffCost":0,"totalCost":1636308.68},
     {"period":"2026-06","demand":248,"production":250,"inventory":30,"regularTimeCapacity":240,"overtimeCapacity":15,"beginningInventory":28,"regularTimeProduction":240,"overtimeProduction":10,"subcontractingProduction":0,"requiredWorkers":24,"hiredWorkers":0,"laidOffWorkers":0,"productionCost":1519999.2,"inventoryCost":24067.8,"overtimeCost":93846.2,"subcontractingCost":0,"hiringCost":0,"layoffCost":0,"totalCost":1637913.2},
     {"period":"2026-07","demand":262,"production":260,"inventory":28,"regularTimeCapacity":240,"overtimeCapacity":15,"beginningInventory":30,"regularTimeProduction":240,"overtimeProduction":15,"subcontractingProduction":5,"requiredWorkers":24,"hiredWorkers":0,"laidOffWorkers":0,"productionCost":1519999.2,"inventoryCost":22463.28,"overtimeCost":140769.3,"subcontractingCost":50000,"hiringCost":0,"layoffCost":0,"totalCost":1733231.78},
     {"period":"2026-08","demand":270,"production":270,"inventory":28,"regularTimeCapacity":240,"overtimeCapacity":15,"beginningInventory":28,"regularTimeProduction":240,"overtimeProduction":15,"subcontractingProduction":15,"requiredWorkers":24,"hiredWorkers":0,"laidOffWorkers":0,"productionCost":1519999.2,"inventoryCost":22463.28,"overtimeCost":140769.3,"subcontractingCost":150000,"hiringCost":0,"layoffCost":0,"totalCost":1833231.78},
     {"period":"2026-09","demand":258,"production":260,"inventory":30,"regularTimeCapacity":240,"overtimeCapacity":15,"beginningInventory":28,"regularTimeProduction":240,"overtimeProduction":15,"subcontractingProduction":5,"requiredWorkers":24,"hiredWorkers":0,"laidOffWorkers":0,"productionCost":1519999.2,"inventoryCost":24067.8,"overtimeCost":140769.3,"subcontractingCost":50000,"hiringCost":0,"layoffCost":0,"totalCost":1734836.3}]',
   '{"regularLaborCost":9119995.2,"overtimeCost":610000.3,"inventoryHoldingCost":142000.02,"backlogCost":0,"hiringCost":0,"firingCost":0,"subcontractingCost":250000,"totalCost":10121995.52}'),
  ('DEMO-AGP-003',
   '{"unitsPerWorker":10,"startingWorkers":22,"regularCostPerUnit":6863.01,"overtimeCostPerUnit":8444.44,"hiringCostPerWorker":60000,"layoffCostPerWorker":20000}',
   '[{"period":"2026-10","demand":265,"production":265,"inventory":30,"regularTimeCapacity":250,"overtimeCapacity":40,"beginningInventory":30,"regularTimeProduction":250,"overtimeProduction":15,"subcontractingProduction":0,"requiredWorkers":25,"hiredWorkers":3,"laidOffWorkers":0,"productionCost":1715752.5,"inventoryCost":0,"overtimeCost":126666.6,"subcontractingCost":0,"hiringCost":180000,"layoffCost":0,"totalCost":2022419.1},
     {"period":"2026-11","demand":280,"production":280,"inventory":30,"regularTimeCapacity":250,"overtimeCapacity":40,"beginningInventory":30,"regularTimeProduction":250,"overtimeProduction":30,"subcontractingProduction":0,"requiredWorkers":25,"hiredWorkers":0,"laidOffWorkers":0,"productionCost":1715752.5,"inventoryCost":0,"overtimeCost":253333.2,"subcontractingCost":0,"hiringCost":0,"layoffCost":0,"totalCost":1969085.7},
     {"period":"2026-12","demand":230,"production":230,"inventory":30,"regularTimeCapacity":250,"overtimeCapacity":40,"beginningInventory":30,"regularTimeProduction":230,"overtimeProduction":0,"subcontractingProduction":0,"requiredWorkers":23,"hiredWorkers":0,"laidOffWorkers":2,"productionCost":1578492.3,"inventoryCost":0,"overtimeCost":0,"subcontractingCost":0,"hiringCost":0,"layoffCost":40000,"totalCost":1618492.3}]',
   '{"regularLaborCost":5009997.3,"overtimeCost":379999.8,"inventoryHoldingCost":0,"backlogCost":0,"hiringCost":180000,"firingCost":40000,"subcontractingCost":0,"totalCost":5609997.1}'),
  ('DEMO-AGP-004',
   '{"unitsPerWorker":10,"startingWorkers":11,"regularCostPerUnit":9727.27,"overtimeCostPerUnit":11818.18}',
   '[{"period":"2026-Q3","demand":120,"production":118,"inventory":10,"regularTimeCapacity":110,"overtimeCapacity":40,"beginningInventory":12,"regularTimeProduction":110,"overtimeProduction":8,"subcontractingProduction":0,"requiredWorkers":11,"hiredWorkers":0,"laidOffWorkers":0,"productionCost":1069999.7,"inventoryCost":0,"overtimeCost":94545.44,"subcontractingCost":0,"hiringCost":0,"layoffCost":0,"totalCost":1164545.14},
     {"period":"2026-Q4","demand":145,"production":146,"inventory":11,"regularTimeCapacity":110,"overtimeCapacity":40,"beginningInventory":10,"regularTimeProduction":110,"overtimeProduction":36,"subcontractingProduction":0,"requiredWorkers":11,"hiredWorkers":0,"laidOffWorkers":0,"productionCost":1069999.7,"inventoryCost":0,"overtimeCost":425454.48,"subcontractingCost":0,"hiringCost":0,"layoffCost":0,"totalCost":1495454.18}]',
   '{"regularLaborCost":2139999.4,"overtimeCost":519999.92,"inventoryHoldingCost":0,"backlogCost":0,"hiringCost":0,"firingCost":0,"subcontractingCost":0,"totalCost":2659999.32}')
) AS v(number, rates, months, costs)
WHERE t.company_id = :company AND t.plan_number = v.number AND t.rates IS NULL
  AND t."periodData"->0->>'productionCost' IS NULL;

-- Manufacturing masters: what their forms ask for beyond the table columns.
UPDATE mfg_machines t SET details = v.details::jsonb
FROM (VALUES
  ('DM-MC-01', '{"machineType": "laser"}'),
  ('DM-MC-02', '{"machineType": "bending"}'),
  ('DM-MC-03', '{"machineType": "welding"}'),
  ('DM-MC-04', '{"machineType": "finishing"}')
) AS v(code, details)
WHERE t."companyId" = :company AND t."machineCode" = v.code AND t.details IS NULL;

UPDATE mfg_quality_parameters t SET details = v.details::jsonb
FROM (VALUES
  ('DM-QP-01', '{"category": "Performance", "measurementType": "Variable", "criticality": "Critical", "frequency": "Every Unit", "status": "Active", "inspectionMethod": "Thermocouple in the cavity centre, read after 20 minutes"}'),
  ('DM-QP-02', '{"category": "Visual", "measurementType": "Variable", "criticality": "Major", "frequency": "Sample", "status": "Active", "inspectionMethod": "Weld gauge on two joints per unit"}'),
  ('DM-QP-03', '{"category": "Functional", "measurementType": "Variable", "criticality": "Critical", "frequency": "Every Unit", "status": "Active", "inspectionMethod": "Flow meter at the inlet, burner valves closed"}'),
  ('DM-QP-04', '{"category": "Material", "measurementType": "Variable", "criticality": "Minor", "frequency": "First/Last", "status": "Active", "inspectionMethod": "Roughness tester on the first and last panel"}')
) AS v(code, details)
WHERE t."companyId" = :company AND t.code = v.code AND t.details IS NULL;

UPDATE mfg_skills t SET details = v.details::jsonb
FROM (VALUES
  ('TIG Welding', '{"code": "SK-TIG", "level": "Advanced", "certificationRequired": true, "trainingHours": 120, "status": "Active"}'),
  ('Gas Fitting', '{"code": "SK-GAS", "level": "Advanced", "certificationRequired": true, "trainingHours": 80, "status": "Active"}'),
  ('Refrigeration Charging', '{"code": "SK-REF", "level": "Intermediate", "certificationRequired": true, "trainingHours": 60, "status": "Active"}'),
  ('Control Panel Wiring', '{"code": "SK-WIR", "level": "Intermediate", "certificationRequired": false, "trainingHours": 40, "status": "Active"}')
) AS v(name, details)
WHERE t."companyId" = :company AND t.name = v.name AND t.details IS NULL;

UPDATE mfg_batches t SET details = v.details::jsonb
FROM (VALUES
  ('DM-BT-2601', '{"lotNumber": "LOT-CO10-26-01", "uom": "NOS", "warehouse": "Finished Goods", "location": "A-01", "qualityStatus": "Approved", "notes": "All units passed the heat and steam test"}'),
  ('DM-BT-2602', '{"lotNumber": "LOT-GR4-26-01", "uom": "NOS", "warehouse": "Finished Goods", "location": "B-03", "qualityStatus": "Approved", "notes": "Leak test certificates filed with the batch"}'),
  ('DM-BT-2603', '{"lotNumber": "LOT-UC250-26-01", "uom": "NOS", "warehouse": "Finished Goods", "location": "C-02", "qualityStatus": "Pending", "notes": "Waiting for the 24 hour temperature run"}')
) AS v(number, details)
WHERE t."companyId" = :company AND t."batchNumber" = v.number AND t.details IS NULL;

UPDATE mfg_routings t SET details = v.details::jsonb
FROM (VALUES
  ('DM-RT-CO10', '{"version": "V1.2", "status": "Active", "notes": "Weld inspection added before assembly"}'),
  ('DM-RT-GR4', '{"version": "V1.0", "status": "Active", "notes": ""}'),
  ('DM-RT-UC250', '{"version": "V1.1", "status": "Active", "notes": "Charging moved to the final test bench"}')
) AS v(code, details)
WHERE t."companyId" = :company AND t.code = v.code AND t.details IS NULL;

-- Schedules: when each order runs, inside the period of its schedule: the time
-- of its schedule line where there is one. Without times the screen fell back
-- on the dates of the work order, months away.
UPDATE production_schedules t SET "scheduleItems" = (
  SELECT jsonb_agg(x.item || jsonb_build_object(
    'sequence', x.n, 'startTime', to_char(x.starts, 'YYYY-MM-DD"T"HH24:MI'),
    'endTime', to_char(x.ends, 'YYYY-MM-DD"T"HH24:MI'),
    'duration', CASE WHEN x.ends::date = x.starts::date THEN round(extract(epoch FROM x.ends - x.starts) / 3600)
      ELSE least(round(extract(epoch FROM x.ends - x.starts) / 3600), 8 * (x.ends::date - x.starts::date + 1)) END,
    'status', coalesce(x.line_status, CASE t.status WHEN 'completed' THEN 'completed' ELSE 'scheduled' END)) ORDER BY x.n)
  FROM (
    SELECT i.item, i.n, l.status AS line_status,
      coalesce(l.planned_start::timestamp, s.starts) AS starts,
      coalesce(l.planned_end::timestamp,
        CASE WHEN t.end_date::date = t.start_date::date THEN s.starts + interval '4 hours'
             ELSE least(s.starts + interval '32 hours', t.end_date::date + time '18:00') END) AS ends
    FROM jsonb_array_elements(t."scheduleItems") WITH ORDINALITY AS i(item, n)
    CROSS JOIN LATERAL (SELECT CASE WHEN t.end_date::date = t.start_date::date
      THEN t.start_date::date + time '08:00' + (i.n - 1) * interval '4 hours'
      ELSE t.start_date::date + time '08:00' + (i.n - 1) * interval '1 day' END AS starts) s
    LEFT JOIN LATERAL (
      SELECT sl.status, sl.planned_start, sl.planned_end FROM production_schedule_lines sl
      JOIN work_orders w ON w.id::text = sl.work_order_id
      WHERE sl."companyId" = t.company_id AND sl.schedule_code = t.schedule_number
        AND w."workOrderNumber" = i.item->>'workOrder' AND sl.planned_end IS NOT NULL
      ORDER BY sl.planned_start LIMIT 1) l ON true
  ) x)
WHERE t.company_id = :company AND t.schedule_number LIKE 'DEMO-PS-%'
  AND jsonb_typeof(t."scheduleItems") = 'array' AND jsonb_array_length(t."scheduleItems") > 0
  AND t."scheduleItems"->0->>'startTime' IS NULL;

-- The hours of a schedule are the hours of its orders.
UPDATE production_schedules t SET total_scheduled_hours = h.hours
FROM (SELECT s.id, sum((i->>'duration')::numeric) AS hours
      FROM production_schedules s CROSS JOIN LATERAL jsonb_array_elements(s."scheduleItems") i
      WHERE jsonb_typeof(s."scheduleItems") = 'array' GROUP BY s.id) h
WHERE h.id = t.id AND t.company_id = :company AND t.schedule_number LIKE 'DEMO-PS-%'
  AND h.hours > 0 AND t.total_scheduled_hours <> h.hours;
