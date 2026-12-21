'use client';

import { ShoppingBag } from 'lucide-react';
import { ReportCategoryCatalog } from '@/components/reports/ReportCategoryCatalog';

export default function ProcurementReportsPage() {
  return (
    <ReportCategoryCatalog
      title="Procurement Reports"
      subtitle="Purchase orders, spend and vendor performance"
      icon={ShoppingBag}
      reports={[
        { reportKey: 'procurement.po', name: 'Purchase Orders', description: 'Issued, received and overdue purchase orders', category: 'Orders', href: '/reports/procurement/po' },
        { reportKey: 'procurement.spend-analysis', name: 'Spend Analysis', description: 'Spend this year and the top category', category: 'Spend', href: '/reports/procurement/spend-analysis' },
        { reportKey: 'procurement.vendor-performance', name: 'Vendor Performance', description: 'Latest vendor evaluation scores', category: 'Vendors', href: '/reports/procurement/vendor-performance' },
      ]}
    />
  );
}
