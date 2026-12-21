'use client';

import PayrollSlipReport from '@/components/hr/payroll/PayrollSlipReport';

export default function TdsDeductionPage() {
  return <PayrollSlipReport kind="tds" title="TDS Calculation & Deduction" subtitle="Monthly TDS on salaries computed on the new-regime slabs with standard deduction" />;
}
