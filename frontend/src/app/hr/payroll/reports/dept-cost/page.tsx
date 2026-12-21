'use client';

import PayrollSlipReport from '@/components/hr/payroll/PayrollSlipReport';

export default function DepartmentCostPage() {
  return <PayrollSlipReport kind="dept-cost" title="Department Cost Report" subtitle="Gross pay, employer PF/ESI and cost to company by department" />;
}
