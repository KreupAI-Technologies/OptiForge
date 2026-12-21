import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * GAP-32 part 2: business codes and document numbers are unique per company,
 * not across the whole platform, so two companies can both have item ITM-001
 * or invoice INV-2026-00001.
 *
 * Each entry is [table, company column, code column, new constraint]. The old single-column unique
 * constraint or index is found by its definition rather than its name, because
 * databases built from prisma/manual name them differently.
 */
const PER_COMPANY: Array<[string, string, string, string]> = [
  ['adjustment_reasons', 'companyId', 'code', 'UQ_adjustment_reasons_company_code'],
  ['after_sales_service_types', 'companyId', 'code', 'UQ_after_sales_service_types_company_code'],
  [
    'after_sales_spare_parts',
    'companyId',
    'partNumber',
    'UQ_after_sales_spare_parts_company_partNumber',
  ],
  ['after_sales_warranty_types', 'companyId', 'code', 'UQ_after_sales_warranty_types_company_code'],
  [
    'anticipated_payments',
    'companyId',
    'paymentNumber',
    'UQ_anticipated_payments_company_paymentNumber',
  ],
  [
    'anticipated_receipts',
    'companyId',
    'receiptNumber',
    'UQ_anticipated_receipts_company_receiptNumber',
  ],
  [
    'asset_maintenance',
    'companyId',
    'maintenanceNumber',
    'UQ_asset_maintenance_company_maintenanceNumber',
  ],
  ['audit_findings', 'companyId', 'findingNumber', 'UQ_audit_findings_company_findingNumber'],
  ['audit_plans', 'companyId', 'auditNumber', 'UQ_audit_plans_company_auditNumber'],
  ['bank_accounts', 'companyId', 'accountCode', 'UQ_bank_accounts_company_accountCode'],
  [
    'bank_reconciliations',
    'companyId',
    'reconciliationNumber',
    'UQ_bank_reconciliations_company_reconciliationNumber',
  ],
  ['boms', 'companyId', 'bomCode', 'UQ_boms_company_bomCode'],
  ['budgets', 'companyId', 'budgetCode', 'UQ_budgets_company_budgetCode'],
  ['capas', 'companyId', 'capaNumber', 'UQ_capas_company_capaNumber'],
  [
    'cash_flow_transactions',
    'companyId',
    'transactionNumber',
    'UQ_cash_flow_transactions_company_transactionNumber',
  ],
  ['chart_of_accounts', 'companyId', 'accountCode', 'UQ_chart_of_accounts_company_accountCode'],
  ['cms_content_categories', 'companyId', 'slug', 'UQ_cms_content_categories_company_slug'],
  ['cms_contents', 'companyId', 'slug', 'UQ_cms_contents_company_slug'],
  ['core_warehouses', 'companyId', 'warehouseCode', 'UQ_core_warehouses_company_warehouseCode'],
  ['corrective_actions', 'companyId', 'caNumber', 'UQ_corrective_actions_company_caNumber'],
  ['cost_centers', 'companyId', 'costCenterCode', 'UQ_cost_centers_company_costCenterCode'],
  ['crm_lead_sources', 'companyId', 'code', 'UQ_crm_lead_sources_company_code'],
  ['crm_lead_statuses', 'companyId', 'code', 'UQ_crm_lead_statuses_company_code'],
  ['customers', 'companyId', 'customerCode', 'UQ_customers_company_customerCode'],
  ['cycle_count_plans', 'companyId', 'planNumber', 'UQ_cycle_count_plans_company_planNumber'],
  ['defect_codes', 'companyId', 'code', 'UQ_defect_codes_company_code'],
  ['estimation_boqs', 'companyId', 'boqNumber', 'UQ_estimation_boqs_company_boqNumber'],
  [
    'estimation_cost_estimates',
    'companyId',
    'estimateNumber',
    'UQ_estimation_cost_estimates_company_estimateNumber',
  ],
  [
    'estimation_pricing',
    'companyId',
    'pricingNumber',
    'UQ_estimation_pricing_company_pricingNumber',
  ],
  ['external_approvals', 'companyId', 'magicToken', 'UQ_external_approvals_company_magicToken'],
  ['financial_periods', 'companyId', 'periodCode', 'UQ_financial_periods_company_periodCode'],
  ['financial_years', 'companyId', 'yearCode', 'UQ_financial_years_company_yearCode'],
  ['fixed_assets', 'companyId', 'assetCode', 'UQ_fixed_assets_company_assetCode'],
  ['goods_receipts', 'companyId', 'grnNumber', 'UQ_goods_receipts_company_grnNumber'],
  ['gstr_periods', 'companyId', 'periodCode', 'UQ_gstr_periods_company_periodCode'],
  ['hr_departments', 'companyId', 'code', 'UQ_hr_departments_company_code'],
  ['hr_designations', 'companyId', 'code', 'UQ_hr_designations_company_code'],
  ['hr_employees', 'companyId', 'companyEmail', 'UQ_hr_employees_company_companyEmail'],
  ['hr_employees', 'companyId', 'employeeCode', 'UQ_hr_employees_company_employeeCode'],
  [
    'hr_leave_applications',
    'companyId',
    'applicationNumber',
    'UQ_hr_leave_applications_company_applicationNumber',
  ],
  ['hr_leave_types', 'companyId', 'code', 'UQ_hr_leave_types_company_code'],
  ['hr_payrolls', 'companyId', 'payrollNumber', 'UQ_hr_payrolls_company_payrollNumber'],
  [
    'hr_performance_reviews',
    'companyId',
    'reviewNumber',
    'UQ_hr_performance_reviews_company_reviewNumber',
  ],
  ['hr_proficiency_levels', 'companyId', 'code', 'UQ_hr_proficiency_levels_company_code'],
  ['hr_salary_slips', 'companyId', 'slipNumber', 'UQ_hr_salary_slips_company_slipNumber'],
  ['hr_salary_structures', 'companyId', 'code', 'UQ_hr_salary_structures_company_code'],
  ['hr_shifts', 'companyId', 'code', 'UQ_hr_shifts_company_code'],
  ['hr_skill_categories', 'companyId', 'code', 'UQ_hr_skill_categories_company_code'],
  ['hr_skill_gaps', 'companyId', 'code', 'UQ_hr_skill_gaps_company_code'],
  ['hr_skills', 'companyId', 'code', 'UQ_hr_skills_company_code'],
  ['inspections', 'companyId', 'inspectionNumber', 'UQ_inspections_company_inspectionNumber'],
  ['invoices', 'companyId', 'invoiceNumber', 'UQ_invoices_company_invoiceNumber'],
  ['items', 'companyId', 'itemCode', 'UQ_items_company_itemCode'],
  ['job_cost_sheets', 'companyId', 'costSheetNumber', 'UQ_job_cost_sheets_company_costSheetNumber'],
  ['journal_entries', 'companyId', 'journalNumber', 'UQ_journal_entries_company_journalNumber'],
  [
    'logistics_delivery_notes',
    'companyId',
    'deliveryNoteNumber',
    'UQ_logistics_delivery_notes_company_deliveryNoteNumber',
  ],
  ['logistics_drivers', 'companyId', 'driverCode', 'UQ_logistics_drivers_company_driverCode'],
  ['logistics_drivers', 'companyId', 'email', 'UQ_logistics_drivers_company_email'],
  ['logistics_drivers', 'companyId', 'licenseNumber', 'UQ_logistics_drivers_company_licenseNumber'],
  ['logistics_drivers', 'companyId', 'mobileNumber', 'UQ_logistics_drivers_company_mobileNumber'],
  ['logistics_fuel_records', 'companyId', 'fuelId', 'UQ_logistics_fuel_records_company_fuelId'],
  ['logistics_routes', 'companyId', 'routeCode', 'UQ_logistics_routes_company_routeCode'],
  [
    'logistics_shipments',
    'companyId',
    'shipmentNumber',
    'UQ_logistics_shipments_company_shipmentNumber',
  ],
  [
    'logistics_tracking_events',
    'companyId',
    'eventNumber',
    'UQ_logistics_tracking_events_company_eventNumber',
  ],
  [
    'logistics_transport_companies',
    'companyId',
    'companyCode',
    'UQ_logistics_transport_companies_company_companyCode',
  ],
  ['logistics_trips', 'companyId', 'tripNumber', 'UQ_logistics_trips_company_tripNumber'],
  [
    'logistics_vehicles',
    'companyId',
    'registrationNumber',
    'UQ_logistics_vehicles_company_registrationNumber',
  ],
  ['logistics_vehicles', 'companyId', 'vehicleCode', 'UQ_logistics_vehicles_company_vehicleCode'],
  ['ncrs', 'companyId', 'ncrNumber', 'UQ_ncrs_company_ncrNumber'],
  ['non_conformances', 'companyId', 'ncrNumber', 'UQ_non_conformances_company_ncrNumber'],
  ['operations', 'companyId', 'operationCode', 'UQ_operations_company_operationCode'],
  ['order_tracking', 'companyId', 'order_id', 'UQ_order_tracking_company_orderId'],
  ['order_tracking', 'companyId', 'order_number', 'UQ_order_tracking_company_orderNumber'],
  ['payments', 'companyId', 'paymentNumber', 'UQ_payments_company_paymentNumber'],
  ['preventive_actions', 'companyId', 'paNumber', 'UQ_preventive_actions_company_paNumber'],
  [
    'production_aggregate_plans',
    'company_id',
    'plan_number',
    'UQ_production_aggregate_plans_company_planNumber',
  ],
  [
    'production_ai_insights',
    'company_id',
    'insight_number',
    'UQ_production_ai_insights_company_insightNumber',
  ],
  [
    'production_anomaly_records',
    'company_id',
    'anomaly_number',
    'UQ_production_anomaly_records_company_anomalyNumber',
  ],
  [
    'production_asset_trackers',
    'company_id',
    'asset_code',
    'UQ_production_asset_trackers_company_assetCode',
  ],
  [
    'production_automation_workflows',
    'company_id',
    'workflow_code',
    'UQ_production_automation_workflows_company_workflowCode',
  ],
  ['production_bom_templates', 'companyId', 'code', 'UQ_production_bom_templates_company_code'],
  [
    'production_capacity_plans',
    'company_id',
    'plan_number',
    'UQ_production_capacity_plans_company_planNumber',
  ],
  [
    'production_demand_plans',
    'company_id',
    'plan_number',
    'UQ_production_demand_plans_company_planNumber',
  ],
  [
    'production_die_tool_assets',
    'companyId',
    'asset_code',
    'UQ_production_die_tool_assets_company_assetCode',
  ],
  ['production_digital_twins', 'company_id', 'code', 'UQ_production_digital_twins_company_code'],
  [
    'production_downtime_records',
    'company_id',
    'downtime_number',
    'UQ_production_downtime_records_company_downtimeNumber',
  ],
  ['production_entries', 'companyId', 'entryNumber', 'UQ_production_entries_company_entryNumber'],
  [
    'production_ergonomic_alerts',
    'company_id',
    'alert_number',
    'UQ_production_ergonomic_alerts_company_alertNumber',
  ],
  ['production_line_configs', 'companyId', 'code', 'UQ_production_line_configs_company_code'],
  ['production_lines', 'company_id', 'code', 'UQ_production_lines_company_code'],
  [
    'production_master_schedules',
    'company_id',
    'schedule_number',
    'UQ_production_master_schedules_company_scheduleNumber',
  ],
  [
    'production_mes_integrations',
    'company_id',
    'integration_code',
    'UQ_production_mes_integrations_company_integrationCode',
  ],
  ['production_mrp_runs', 'company_id', 'run_number', 'UQ_production_mrp_runs_company_runNumber'],
  [
    'production_operator_workstations',
    'company_id',
    'workstation_code',
    'UQ_production_operator_workstations_company_workstationCode',
  ],
  [
    'production_planned_orders',
    'company_id',
    'order_number',
    'UQ_production_planned_orders_company_orderNumber',
  ],
  ['production_plans', 'companyId', 'planNumber', 'UQ_production_plans_company_planNumber'],
  [
    'production_quality_forecasts',
    'company_id',
    'forecast_number',
    'UQ_production_quality_forecasts_company_forecastNumber',
  ],
  [
    'production_root_cause_analyses',
    'company_id',
    'rca_number',
    'UQ_production_root_cause_analyses_company_rcaNumber',
  ],
  [
    'production_routing_templates',
    'companyId',
    'code',
    'UQ_production_routing_templates_company_code',
  ],
  [
    'production_schedules',
    'company_id',
    'schedule_number',
    'UQ_production_schedules_company_scheduleNumber',
  ],
  [
    'production_shift_definitions',
    'companyId',
    'code',
    'UQ_production_shift_definitions_company_code',
  ],
  ['production_shifts', 'company_id', 'code', 'UQ_production_shifts_company_code'],
  [
    'production_shortage_records',
    'company_id',
    'shortage_number',
    'UQ_production_shortage_records_company_shortageNumber',
  ],
  [
    'production_simulation_scenarios',
    'company_id',
    'scenario_number',
    'UQ_production_simulation_scenarios_company_scenarioNumber',
  ],
  [
    'production_system_health_checks',
    'company_id',
    'check_number',
    'UQ_production_system_health_checks_company_checkNumber',
  ],
  [
    'production_workload_assignments',
    'company_id',
    'assignment_number',
    'UQ_production_workload_assignments_company_assignmentNumber',
  ],
  ['project_statuses', 'companyId', 'code', 'UQ_project_statuses_company_code'],
  ['project_types', 'companyId', 'code', 'UQ_project_types_company_code'],
  ['projects', 'companyId', 'project_code', 'UQ_projects_company_projectCode'],
  ['proposals', 'companyId', 'proposalNumber', 'UQ_proposals_company_proposalNumber'],
  [
    'purchase_invoices',
    'companyId',
    'internalInvoiceNumber',
    'UQ_purchase_invoices_company_internalInvoiceNumber',
  ],
  ['purchase_orders', 'companyId', 'poNumber', 'UQ_purchase_orders_company_poNumber'],
  ['purchase_requisitions', 'companyId', 'prNumber', 'UQ_purchase_requisitions_company_prNumber'],
  ['purchase_returns', 'companyId', 'returnNumber', 'UQ_purchase_returns_company_returnNumber'],
  ['qc_templates', 'companyId', 'templateCode', 'UQ_qc_templates_company_templateCode'],
  ['quality_alerts', 'companyId', 'alertNumber', 'UQ_quality_alerts_company_alertNumber'],
  [
    'replenishment_requests',
    'companyId',
    'requestNumber',
    'UQ_replenishment_requests_company_requestNumber',
  ],
  ['rfqs', 'companyId', 'rfqNumber', 'UQ_rfqs_company_rfqNumber'],
  ['routings', 'companyId', 'routingCode', 'UQ_routings_company_routingCode'],
  ['sales_payment_terms', 'companyId', 'code', 'UQ_sales_payment_terms_company_code'],
  [
    'sales_quotations',
    'companyId',
    'quotationNumber',
    'UQ_sales_quotations_company_quotationNumber',
  ],
  ['serial_numbers', 'companyId', 'serialNumber', 'UQ_serial_numbers_company_serialNumber'],
  ['shop_floor_control', 'companyId', 'entryNumber', 'UQ_shop_floor_control_company_entryNumber'],
  ['sourcing_rules', 'companyId', 'ruleCode', 'UQ_sourcing_rules_company_ruleCode'],
  [
    'stock_adjustments',
    'companyId',
    'adjustmentNumber',
    'UQ_stock_adjustments_company_adjustmentNumber',
  ],
  ['stock_entries', 'companyId', 'entryNumber', 'UQ_stock_entries_company_entryNumber'],
  ['stock_locations', 'companyId', 'locationCode', 'UQ_stock_locations_company_locationCode'],
  ['stock_transfers', 'companyId', 'transferNumber', 'UQ_stock_transfers_company_transferNumber'],
  ['tax_masters', 'companyId', 'taxCode', 'UQ_tax_masters_company_taxCode'],
  ['tds_transactions', 'companyId', 'tdsNumber', 'UQ_tds_transactions_company_tdsNumber'],
  ['unit_of_measures', 'companyId', 'uomCode', 'UQ_unit_of_measures_company_uomCode'],
  [
    'variance_analysis',
    'companyId',
    'varianceNumber',
    'UQ_variance_analysis_company_varianceNumber',
  ],
  ['vendor_contracts', 'companyId', 'contractNumber', 'UQ_vendor_contracts_company_contractNumber'],
  [
    'vendor_evaluations',
    'companyId',
    'evaluationNumber',
    'UQ_vendor_evaluations_company_evaluationNumber',
  ],
  [
    'vendor_quotations',
    'companyId',
    'quotationNumber',
    'UQ_vendor_quotations_company_quotationNumber',
  ],
  ['vendors', 'companyId', 'vendorCode', 'UQ_vendors_company_vendorCode'],
  ['wip_accounting', 'companyId', 'wipNumber', 'UQ_wip_accounting_company_wipNumber'],
  ['work_centers', 'companyId', 'workCenterCode', 'UQ_work_centers_company_workCenterCode'],
  ['work_order_statuses', 'companyId', 'code', 'UQ_work_order_statuses_company_code'],
  ['work_orders', 'companyId', 'workOrderNumber', 'UQ_work_orders_company_workOrderNumber'],
  ['workflow_definitions', 'companyId', 'name', 'UQ_workflow_definitions_company_name'],
];

/** Unique indexes that become per-company: [table, old columns, new index, new columns]. */
const INDEXES: Array<[string, string[], string, string[]]> = [
  ['serial_numbers', ['serialNumber'], 'IDX_fd3bd152ec83402e91136ce2ca', []],
  [
    'notification_templates',
    ['code', 'channel'],
    'IDX_ff49a8798ff75106e0eaa1a367',
    ['companyId', 'code', 'channel'],
  ],
];

/** Drops every unique constraint and unique index whose key is exactly these columns. */
async function dropUniqueOn(q: QueryRunner, table: string, columns: string[]): Promise<void> {
  const rows: Array<{ name: string; is_constraint: boolean }> = await q.query(
    `SELECT i.relname AS name, c.oid IS NOT NULL AS is_constraint
       FROM pg_index x
       JOIN pg_class t ON t.oid = x.indrelid
       JOIN pg_namespace n ON n.oid = t.relnamespace AND n.nspname = current_schema()
       JOIN pg_class i ON i.oid = x.indexrelid
       LEFT JOIN pg_constraint c ON c.conindid = x.indexrelid AND c.contype = 'u'
      WHERE t.relname = $1 AND x.indisunique AND NOT x.indisprimary
        AND (SELECT array_agg(a.attname::text ORDER BY k.ord)
               FROM unnest(x.indkey) WITH ORDINALITY AS k(attnum, ord)
               JOIN pg_attribute a ON a.attrelid = t.oid AND a.attnum = k.attnum) = $2::text[]`,
    [table, columns],
  );
  for (const r of rows) {
    await q.query(
      r.is_constraint
        ? `ALTER TABLE "${table}" DROP CONSTRAINT "${r.name}"`
        : `DROP INDEX "${r.name}"`,
    );
  }
}

async function tableExists(q: QueryRunner, table: string): Promise<boolean> {
  const [r] = await q.query(`SELECT to_regclass($1) IS NOT NULL AS ok`, [`"${table}"`]);
  return r.ok;
}

const cols = (c: string[]) => c.map((x) => `"${x}"`).join(', ');

export class PerCompanyUniqueKeys1797396313522 implements MigrationInterface {
  name = 'PerCompanyUniqueKeys1797396313522';

  public async up(q: QueryRunner): Promise<void> {
    for (const [table, company, column, name] of PER_COMPANY) {
      if (!(await tableExists(q, table))) continue;
      await dropUniqueOn(q, table, [column]);
      await dropUniqueOn(q, table, [company, column]);
      await q.query(
        `ALTER TABLE "${table}" ADD CONSTRAINT "${name}" UNIQUE ("${company}", "${column}")`,
      );
    }
    for (const [table, oldCols, name, newCols] of INDEXES) {
      if (!(await tableExists(q, table))) continue;
      await dropUniqueOn(q, table, oldCols);
      if (newCols.length) {
        await dropUniqueOn(q, table, newCols);
        await q.query(`CREATE UNIQUE INDEX "${name}" ON "${table}" (${cols(newCols)})`);
      }
    }
  }

  /** Restores platform-wide uniqueness; fails if two companies now share a code. */
  public async down(q: QueryRunner): Promise<void> {
    for (const [table, oldCols, name, newCols] of INDEXES) {
      if (newCols.length) await q.query(`DROP INDEX IF EXISTS "${name}"`);
      await q.query(
        `CREATE UNIQUE INDEX IF NOT EXISTS "${name.replace('IDX_', 'IDX_old_')}" ON "${table}" (${cols(oldCols)})`,
      );
    }
    for (const [table, , column, name] of PER_COMPANY) {
      await q.query(`ALTER TABLE "${table}" DROP CONSTRAINT IF EXISTS "${name}"`);
      await q.query(
        `ALTER TABLE "${table}" ADD CONSTRAINT "UQ_old_${table}_${column}" UNIQUE ("${column}")`,
      );
    }
  }
}
