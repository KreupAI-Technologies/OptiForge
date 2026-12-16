'use client';

import PayrollSlipReport from '@/components/hr/payroll/PayrollSlipReport';

export default function SalaryRegisterPage() {
  return <PayrollSlipReport kind="register" title="Salary Register" subtitle="Every employee's earnings, statutory deductions and net pay for the month, from the processed payroll" />;
}
