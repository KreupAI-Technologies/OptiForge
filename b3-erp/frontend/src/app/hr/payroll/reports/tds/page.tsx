'use client';

import PayrollSlipReport from '@/components/hr/payroll/PayrollSlipReport';

export default function TdsReportPage() {
  return <PayrollSlipReport kind="tds" title="TDS Report" subtitle="Tax deducted at source on salaries for the month, by employee and PAN" />;
}
