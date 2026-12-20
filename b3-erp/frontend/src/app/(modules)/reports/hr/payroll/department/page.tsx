'use client';

import React, { Suspense } from 'react';
import { ReportRowsView, type ReportColumn } from '@/components/reports/ReportRowsView';

const COLUMNS: ReportColumn[] = [
  { key: 'code', label: 'Employee ID' },
  { key: 'name', label: 'Name' },
  { key: 'department', label: 'Department' },
  { key: 'designation', label: 'Designation' },
  { key: 'period', label: 'Period' },
  { key: 'paidDays', label: 'Paid Days', kind: 'number' },
  { key: 'gross', label: 'Gross', kind: 'money' },
  { key: 'deductions', label: 'Deductions', kind: 'money' },
  { key: 'net', label: 'Net', kind: 'money' },
  { key: 'status', label: 'Payment', kind: 'status' },
];

export default function PayslipsPage() {
  return (
    <Suspense fallback={<div className="p-3 text-sm text-gray-500">Loading…</div>}>
      <ReportRowsView
        reportKey="hr.payroll.payslips"
        title={(f) =>
          f.department
            ? `Payslips: ${f.department}`
            : f.status === 'Deductions'
              ? 'Payslips with Deductions'
              : 'Payslips'
        }
        description="Payslips of the latest payroll period"
        module="HR"
        parent={{ label: 'Payroll', href: '/reports/hr/payroll' }}
        listTitle="Payslips"
        columns={COLUMNS}
        filters={{ status: 'groups', department: 'department' }}
        href={(r) => `/hr/employees/view/${r.employeeId}`}
        emptyText="No payslips yet. Run payroll under HR > Payroll."
      />
    </Suspense>
  );
}
