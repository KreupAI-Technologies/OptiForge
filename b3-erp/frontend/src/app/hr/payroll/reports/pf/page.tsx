'use client';

import PayrollSlipReport from '@/components/hr/payroll/PayrollSlipReport';

export default function PfReportPage() {
  return <PayrollSlipReport kind="pf" title="PF Report" subtitle="EPF wages, employee 12% and employer EPS / EPF split per member for the month" />;
}
