-- Demo seed: files 15 and 26 wrote support rules and CPQ connections in words
-- and shapes the screens and the ticket engine do not know. This rewrites those
-- rows (only while they still hold the old value) and gives the sample units of
-- measure the details the unit form now keeps.
-- Needs migration 1798350000000 (core_uoms.details). Removes no rows. Safe to run again.
-- companyId anchors to core_companies row b3000000-0000-4000-8000-000000000001.
\set company '''b3000000-0000-4000-8000-000000000001'''

-- Escalation: a threshold is a percent of the resolution time; empty = the SLA setting of the level.
UPDATE support_escalation_rules t
SET trigger = json_build_object('type', 'SLA Threshold', 'threshold', v.pct)
FROM (VALUES
  ('15m without first response', '50%'),
  ('180m elapsed of 240m target', '75%'),
  ('480m without resolution', '100%'),
  ('equipment down + segment Enterprise', ''),
  ('reopens > 2', '')
) AS v(old, pct)
WHERE t."companyId" = :company AND t.trigger->>'threshold' = v.old;

-- Assignment: the logics, fields and teams that exist.
UPDATE support_assignment_rules t
SET "assignmentLogic" = v.logic, "assignTo" = v.target, conditions = v.conditions::json
FROM (VALUES
  ('Skill Based', 'Combi Ovens Team', 'Load Balancing', 'Combi Ovens',
   '[{"field": "Category", "operator": "equals", "value": "Combi Ovens"}]'),
  ('Skill Based', 'Refrigeration Team', 'Skill-based', 'Refrigeration',
   '[{"field": "Category", "operator": "equals", "value": "Blast Chillers & Refrigeration"}]'),
  ('Direct Assignment', 'Kiran Reddy', 'Load Balancing', 'Kiran Reddy',
   '[{"field": "Priority", "operator": "in", "value": "critical, urgent"}]'),
  ('Load Balanced', 'Senior Engineers Pool', 'Load Balancing', 'Escalations',
   '[{"field": "Customer", "operator": "in", "value": "Blue Fig Hotels Group, Golden Spoon Franchises, Metro Hospital Kitchens"}]'),
  ('Direct Assignment', 'Meera Nair', 'Load Balancing', 'Meera Nair',
   '[{"field": "Tags", "operator": "contains", "value": "telemetry"}]'),
  ('Round Robin', 'All Agents', 'Round Robin', NULL, '[]')
) AS v(old_logic, old_target, logic, target, conditions)
WHERE t."companyId" = :company AND t."assignmentLogic" = v.old_logic AND t."assignTo" = v.old_target;

-- The sample agents have made-up addresses: no assignment mails for them.
INSERT INTO support_assignment_settings ("companyId", "notifyAgentOnAssign")
VALUES (:company, false)
ON CONFLICT ("companyId") DO NOTHING;

-- Automation: rules that mail the customer or close tickets keep their conditions
-- as text, so they run only when someone applies them from Test.
UPDATE support_automation_rules t
SET name = coalesce(v.name, t.name), description = coalesce(v.description, t.description),
    trigger = v.trigger::json, actions = v.actions::json
FROM (VALUES
  ('DEMO-AUT-001', 'ticket_created', NULL, NULL,
   '{"type": "Ticket Created", "conditions": ["Channel is email or portal"], "criteria": []}',
   '[{"type": "Send Email", "value": "", "details": "We have received your request and will reply within the response time for its priority."}, {"type": "Add Tag", "value": "acknowledged", "details": ""}]'),
  ('DEMO-AUT-002', 'ticket_created', NULL, 'Tag tickets that quote a MagiCook error code (E-xx) so the combi oven team sees them',
   '{"type": "Ticket Created", "conditions": ["Description contains error e-"], "criteria": [{"field": "Description", "operator": "contains", "value": "error e-"}]}',
   '[{"type": "Add Tag", "value": "error-code", "details": ""}, {"type": "Add Note", "value": "", "details": "The customer quotes an error code: check the combi oven error list first."}]'),
  ('DEMO-AUT-003', 'sla_threshold', NULL, 'Flag the ticket when 80% of its resolution time has passed',
   '{"type": "SLA Threshold", "conditions": ["80% of the resolution time has passed"], "criteria": []}',
   '[{"type": "Add Tag", "value": "sla-warning", "details": ""}, {"type": "Add Note", "value": "", "details": "80% of the resolution time has passed: update the customer or escalate."}]'),
  ('DEMO-AUT-004', 'time_since_status', NULL, 'Close a resolved ticket that was not reopened within 72 hours',
   '{"type": "Time-based", "conditions": ["Status is resolved", "72 hours have passed"], "criteria": []}',
   '[{"type": "Update Status", "value": "closed", "details": "Closed: not reopened within 72 hours"}]'),
  ('DEMO-AUT-005', 'iot_alert', 'Mark telemetry alerts for maintenance', 'Tag tickets raised by B3 Connect so a preventive maintenance visit is planned',
   '{"type": "Ticket Created", "conditions": ["Tags contains telemetry"], "criteria": [{"field": "Tags", "operator": "contains", "value": "telemetry"}]}',
   '[{"type": "Add Tag", "value": "preventive-maintenance", "details": ""}, {"type": "Add Note", "value": "", "details": "Raised by equipment monitoring: check the last 24 hours of readings and plan a maintenance visit."}]'),
  ('DEMO-AUT-006', 'ticket_created', NULL, 'Remind the agent to check the warranty when a spare parts ticket is created',
   '{"type": "Ticket Created", "conditions": ["Category equals Spare Parts & Warranty"], "criteria": [{"field": "Category", "operator": "equals", "value": "Spare Parts & Warranty"}]}',
   '[{"type": "Add Note", "value": "", "details": "Check the warranty of the serial number before quoting parts."}]')
) AS v(rule, old_type, name, description, trigger, actions)
WHERE t."companyId" = :company AND t."ruleId" = v.rule AND t.trigger->>'type' = v.old_type;

-- Reply templates: the conditions are the words a ticket is matched on.
UPDATE support_response_templates t
SET trigger = json_build_object('type', t.trigger->>'type', 'conditions', v.words::json)
FROM (VALUES
  ('["all channels"]', '["request"]'),
  ('["category = Combi Ovens","tag = error-code"]', '["combi", "oven", "error", "steam"]'),
  ('["category = Blast Chillers & Refrigeration","priority in (critical, high)"]', '["blast", "chiller", "temperature", "refrigeration"]'),
  ('["visit confirmed"]', '["engineer", "visit", "dispatch"]'),
  ('["status = Resolved"]', '["resolved", "closed"]'),
  ('["pm_visit in 48h"]', '["preventive", "maintenance", "descaling"]')
) AS v(old, words)
WHERE t."companyId" = :company AND (t.trigger->'conditions')::jsonb = v.old::jsonb;

-- CPQ connections: mappings are a list of source and target fields.
UPDATE cpq_integrations t
SET "fieldMappings" = (
  SELECT json_agg(CASE WHEN m.value LIKE 'cpq.%'
    THEN json_build_object('sourceField', m.key, 'targetField', substr(m.value, 5))
    ELSE json_build_object('sourceField', split_part(m.value, '.', 2), 'targetField', m.key) END ORDER BY m.key)
  FROM json_each_text(t."fieldMappings") m)
WHERE t."companyId" = :company AND json_typeof(t."fieldMappings") = 'object';

UPDATE cpq_integrations t SET configuration = (t.configuration::jsonb - 'baseUrl' || v.added::jsonb)::json
FROM (VALUES
  ('crm', '{"apiUrl": "https://crm.example.com/api", "syncSettings": {"leads": true, "opportunities": true, "accounts": true, "contacts": false, "quoteStatus": false}}'),
  ('erp', '{"apiUrl": "https://erp.example.com/api", "syncSettings": {"orders": true, "customers": true, "products": false, "pricing": false, "inventory": true}}'),
  ('cad', '{"apiUrl": "https://cad.example.com/api", "syncSettings": {"drawings": true, "boms": true, "models": false, "properties": false}}'),
  ('ecommerce', '{"apiUrl": "https://dealers.example.com/api", "syncSettings": {"catalog": true, "prices": true, "carts": false, "orders": false}}')
) AS v(kind, added)
WHERE t."companyId" = :company AND t."integrationType"::text = v.kind AND t."createdBy" = 'Sanjay Malhotra'
  AND t.configuration->'syncSettings' IS NULL AND t.configuration->>'apiUrl' IS NULL;

-- Warehouse types: the ones the server accepts, in place of one it refused.
UPDATE option_lists t SET locked = true, values = (
  SELECT jsonb_agg(jsonb_build_object('value', v, 'label', v, 'isActive', true) ORDER BY n)
  FROM unnest(ARRAY['Main Warehouse', 'Branch Warehouse', 'Transit Warehouse', 'Vendor Managed',
                    'Customer Location', 'Quarantine', 'Scrap Yard']) WITH ORDINALITY AS x(v, n))
WHERE t."companyId" = :company AND t.key = 'inventory_warehouse_type'
  AND t.values::jsonb @> '[{"value": "External Warehouse"}]';

UPDATE core_uoms t SET details = jsonb_build_object(
  'uomType', v.kind, 'baseUnit', v.base, 'description', v.description, 'symbol', v.symbol,
  'precision', v.places, 'rounding', 'round',
  'conversionRules', jsonb_build_object('allowFractional', v.places > 0, 'minValue', 0, 'maxValue', 999999),
  'displaySettings', jsonb_build_object('showSymbol', true, 'symbolPosition', 'after', 'decimalPlaces', v.places),
  'usage', jsonb_build_object('purchasing', true, 'sales', v.sold, 'inventory', true, 'manufacturing', true))
FROM (VALUES
  ('NOS', 'count', true, 'Single pieces', 'nos', 0, true),
  ('BOX', 'count', false, 'Box of pieces, for fasteners and fittings', 'box', 0, true),
  ('KG', 'weight', true, 'Sheet, bar and tube by weight', 'kg', 3, true),
  ('GM', 'weight', false, 'Welding and polishing consumables', 'g', 0, false),
  ('MTR', 'length', true, 'Pipe, cable and gasket by length', 'm', 2, true),
  ('MM', 'length', false, 'Drawing dimensions', 'mm', 0, false)
) AS v(code, kind, base, description, symbol, places, sold)
WHERE t."companyId" = :company AND t.code = v.code AND t.details IS NULL;

UPDATE core_uom_conversions t
SET details = jsonb_build_object('formula', '', 'isReversible', true, 'validFrom', '2026-04-01', 'validTo', '', 'status', 'active')
WHERE t."companyId" = :company AND t.details IS NULL;
