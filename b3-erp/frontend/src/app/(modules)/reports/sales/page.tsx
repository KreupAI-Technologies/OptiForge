'use client';

import { ShoppingCart } from 'lucide-react';
import { ReportCategoryCatalog } from '@/components/reports/ReportCategoryCatalog';

export default function SalesReportsPage() {
  return (
    <ReportCategoryCatalog
      title="Sales Reports"
      subtitle="Sales performance and revenue analytics"
      icon={ShoppingCart}
      reports={[
        { reportKey: 'sales.performance', name: 'Sales Performance', description: 'Revenue, order value, top products and salespeople', category: 'Performance', href: '/reports/sales/performance' },
        { reportKey: 'sales.orders', name: 'Order Fulfillment', description: 'Orders by stage and on-time delivery', category: 'Orders', href: '/reports/sales/orders' },
        { reportKey: 'sales.orders.status', rows: true, name: 'Orders by Status', description: 'Every order with customer, value and status', category: 'Orders', href: '/reports/sales/orders/status' },
        { reportKey: 'sales.quotations', name: 'Quotation Conversion', description: 'Quotation value and conversion rate', category: 'Quotations', href: '/reports/sales/quotations' },
        { reportKey: 'sales.today', rows: true, name: "Today's Sales", description: 'Orders booked today', category: 'Orders', href: '/reports/sales/today' },
      ]}
    />
  );
}
