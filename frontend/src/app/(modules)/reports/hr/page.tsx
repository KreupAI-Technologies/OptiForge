'use client';

import { Users } from 'lucide-react';
import { ReportCategoryCatalog } from '@/components/reports/ReportCategoryCatalog';

export default function HRReportsPage() {
  return (
    <ReportCategoryCatalog
      title="HR Reports"
      subtitle="Workforce, attendance, leave, payroll and performance"
      icon={Users}
      reports={[
        { reportKey: 'hr.headcount', name: 'Headcount', description: 'Employees by department and type, hires and exits', category: 'Workforce', href: '/reports/hr/headcount' },
        { reportKey: 'hr.attendance', name: 'Attendance', description: 'Attendance, lateness and overtime, last 30 days', category: 'Attendance', href: '/reports/hr/attendance' },
        { reportKey: 'hr.leave', name: 'Leave', description: 'Leave requests by type and department this year', category: 'Leave', href: '/reports/hr/leave' },
        { reportKey: 'hr.payroll', name: 'Payroll', description: 'Gross, deductions and net pay of the latest payroll', category: 'Payroll', href: '/reports/hr/payroll' },
        { reportKey: 'hr.performance', name: 'Performance', description: 'Review ratings by department', category: 'Performance', href: '/reports/hr/performance' },
      ]}
    />
  );
}
