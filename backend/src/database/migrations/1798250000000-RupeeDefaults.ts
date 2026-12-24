import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * [table, column] whose value was US dollars when nobody picked a currency.
 * Only the default for new rows changes: stored rows keep their currency.
 */
const COLUMNS = [
  ['cpq_settings', 'defaultCurrency'],
  ['cpq_quotes', 'currency'],
  ['cpq_proposals', 'currency'],
  ['cpq_contracts', 'currency'],
  ['cpq_products', 'currency'],
  ['cpq_product_bundles', 'currency'],
  ['cpq_configurations', 'currency'],
  ['cpq_customer_pricing', 'currency'],
  ['cpq_contract_pricing', 'currency'],
  ['procurement_supplier_portal_catalog_items', 'currency'],
  ['procurement_supplier_portal_invoices', 'currency'],
  ['procurement_supplier_portal_quotes', 'currency'],
  ['production_asset_trackers', 'currency'],
  ['production_simulation_scenarios', 'currency'],
  ['production_shortage_records', 'currency'],
  ['energy_consumptions', 'currency'],
  ['production_demand_plans', 'currency'],
  ['production_lines', 'currency'],
  ['production_aggregate_plans', 'currency'],
  ['waste_records', 'currency'],
  ['production_resource_allocations', 'currency'],
  ['production_downtime_records', 'currency'],
  ['production_planned_orders', 'currency'],
  ['production_productivity_metrics', 'currency'],
  ['water_usages', 'currency'],
  ['estimation_resource_rates', 'currency'],
  ['estimation_material_rate_cards', 'currency'],
  ['estimation_labor_rate_cards', 'currency'],
  ['estimation_equipment_rates', 'currency'],
  ['estimation_estimate_templates', 'defaultCurrency'],
  ['estimation_win_loss_records', 'currency'],
  ['estimation_pricing', 'currency'],
  ['estimation_boqs', 'currency'],
  ['estimation_price_lists', 'currency'],
  ['estimation_cost_estimates', 'currency'],
] as const;

export class RupeeDefaults1798250000000 implements MigrationInterface {
  name = 'RupeeDefaults1798250000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    for (const [table, column] of COLUMNS) {
      await queryRunner.query(`ALTER TABLE "${table}" ALTER COLUMN "${column}" SET DEFAULT 'INR'`);
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    for (const [table, column] of COLUMNS) {
      await queryRunner.query(`ALTER TABLE "${table}" ALTER COLUMN "${column}" SET DEFAULT 'USD'`);
    }
  }
}
