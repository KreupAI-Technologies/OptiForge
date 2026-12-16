'use client';

import PayrollSlipReport from '@/components/hr/payroll/PayrollSlipReport';

export default function BankStatementPage() {
  return <PayrollSlipReport kind="bank" title="Bank Transfer Statement" subtitle="Net pay by employee bank account with the payment reference once salaries are paid" />;
}
