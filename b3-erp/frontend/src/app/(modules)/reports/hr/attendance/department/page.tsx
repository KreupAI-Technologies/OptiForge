'use client';

import React, { Suspense } from 'react';
import { ReportRowsView, type ReportColumn } from '@/components/reports/ReportRowsView';

const COLUMNS: ReportColumn[] = [
  { key: 'date', label: 'Date', kind: 'date' },
  { key: 'code', label: 'Employee ID' },
  { key: 'name', label: 'Name' },
  { key: 'department', label: 'Department' },
  { key: 'checkIn', label: 'Check In' },
  { key: 'checkOut', label: 'Check Out' },
  { key: 'hours', label: 'Hours', kind: 'number' },
  { key: 'overtime', label: 'Overtime', kind: 'number' },
  { key: 'status', label: 'Status', kind: 'status' },
];

export default function AttendanceRecordsPage() {
  return (
    <Suspense fallback={<div className="p-3 text-sm text-gray-500">Loading…</div>}>
      <ReportRowsView
        reportKey="hr.attendance.records"
        title={(f) =>
          [f.period === 'today' ? 'Today' : null, f.status, f.department]
            .filter(Boolean)
            .join(' · ') || 'Attendance'
        }
        description="Attendance marked in the last 30 days (holidays and week-offs excluded)"
        module="HR"
        parent={{ label: 'Attendance', href: '/reports/hr/attendance' }}
        listTitle="Attendance records"
        columns={COLUMNS}
        filters={{ status: 'groups', department: 'department', period: 'periods' }}
        href={(r) => `/hr/employees/view/${r.employeeId}`}
        emptyText="Nothing to show for this selection."
      />
    </Suspense>
  );
}
