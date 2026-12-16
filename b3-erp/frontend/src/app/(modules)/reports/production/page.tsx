'use client';

import { Factory } from 'lucide-react';
import { ReportCategoryCatalog } from '@/components/reports/ReportCategoryCatalog';

export default function ProductionReportsPage() {
  return (
    <ReportCategoryCatalog
      title="Production Reports"
      subtitle="Work orders, performance and material consumption"
      icon={Factory}
      reports={[
        { reportKey: 'production.work-orders', name: 'Work Orders', description: 'Active, in progress, delayed and completed today', category: 'Work Orders', href: '/reports/production/work-orders' },
        { reportKey: 'production.active-wo', rows: true, name: 'Active Work Orders', description: 'Open work orders with progress and due date', category: 'Work Orders', href: '/reports/production/active-wo' },
        { reportKey: 'production.performance', name: 'Production Performance', description: 'OEE, availability, performance and quality', category: 'Performance', href: '/reports/production/performance' },
        { reportKey: 'production.material-consumption', name: 'Material Consumption', description: 'Material cost, variance and wastage', category: 'Materials', href: '/reports/production/material-consumption' },
      ]}
    />
  );
}
