'use client';

import PayrollSlipReport from '@/components/hr/payroll/PayrollSlipReport';

export default function PayslipsPage() {
  return <PayrollSlipReport kind="payslips" title="Payslips" subtitle="Print or save the month's payslips, one employee or all at once" />;
}
