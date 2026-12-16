'use client';

import { Package } from 'lucide-react';
import { ReportCategoryCatalog } from '@/components/reports/ReportCategoryCatalog';

export default function InventoryReportsPage() {
  return (
    <ReportCategoryCatalog
      title="Inventory Reports"
      subtitle="Stock levels, valuation, movement and aging"
      icon={Package}
      reports={[
        { reportKey: 'inventory.stock', name: 'Stock Availability', description: 'Items in stock, low and out of stock', category: 'Stock', href: '/reports/inventory/stock' },
        { reportKey: 'inventory.current-stock', rows: true, name: 'Current Stock', description: 'Quantity on hand per item and warehouse', category: 'Stock', href: '/reports/inventory/current-stock' },
        { reportKey: 'inventory.valuation', name: 'Inventory Valuation', description: 'Stock value by raw material, WIP and finished goods', category: 'Valuation', href: '/reports/inventory/valuation' },
        { reportKey: 'inventory.movement', name: 'Stock Movement', description: 'Receipts, issues and transfers, last 30 days', category: 'Movement', href: '/reports/inventory/movement' },
        { reportKey: 'inventory.aging', name: 'Stock Aging', description: 'Stock value by days since last movement', category: 'Valuation', href: '/reports/inventory/aging' },
      ]}
    />
  );
}
