'use client';

import { Button } from '@/components/ui/button';
import React, { useState, useEffect } from 'react';
import { EmployeeService } from '@/services/employee.service';
import { AttendanceService, AttendanceStatus } from '@/services/attendance.service';
import { useRouter } from 'next/navigation';
import {
  ArrowLeft,
  Save,
  X,
  Clock,
  Calendar,
  Search,
  CheckCircle2,
  AlertTriangle,
  Users,
} from 'lucide-react';

const TO_STATUS: Record<string, AttendanceStatus> = {
  present: AttendanceStatus.PRESENT,
  absent: AttendanceStatus.ABSENT,
  half_day: AttendanceStatus.HALF_DAY,
  leave: AttendanceStatus.ON_LEAVE,
  late: AttendanceStatus.LATE,
  work_from_home: AttendanceStatus.WORK_FROM_HOME,
};
const FROM_STATUS = Object.fromEntries(Object.entries(TO_STATUS).map(([k, v]) => [v, k]));
const clock = (d?: Date) => (d ? `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}` : '');

interface AttendanceEntry {
  employeeId: string;
  employeeCode: string;
  employeeName: string;
  department: string;
  checkIn: string;
  checkOut: string;
  /** Empty: not marked yet, and left alone by a save. */
  status: '' | 'present' | 'absent' | 'half_day' | 'leave' | 'late' | 'work_from_home';
  remarks: string;
}

export default function MarkAttendancePage() {
  const router = useRouter();
  const [isLoading, setIsLoading] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [selectedDate, setSelectedDate] = useState(new Date().toISOString().split('T')[0]);
  const [searchQuery, setSearchQuery] = useState('');
  const [bulkStatus, setBulkStatus] = useState<'present' | 'absent' | ''>('');

  const [attendanceEntries, setAttendanceEntries] = useState<AttendanceEntry[]>([]);
  const [dataLoading, setDataLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setDataLoading(true);
      setLoadError(null);
      try {
        const [people, marked] = await Promise.all([
          EmployeeService.getAllEmployeesRaw(),
          AttendanceService.getAttendance({ startDate: selectedDate, endDate: selectedDate }),
        ]);
        const byEmployee = new Map(marked.map((m) => [m.employeeId, m]));
        if (!cancelled) {
          setAttendanceEntries(
            people.map((p) => {
              const m = byEmployee.get(p.id);
              return {
                employeeId: p.id,
                employeeCode: p.employeeCode ?? '',
                employeeName: p.fullName || [p.firstName, p.lastName].filter(Boolean).join(' '),
                department: p.departmentName ?? p.department?.name ?? '',
                checkIn: clock(m?.checkInTime),
                checkOut: clock(m?.checkOutTime),
                status: (m ? (FROM_STATUS[m.status] ?? '') : '') as AttendanceEntry['status'],
                remarks: m?.remarks ?? '',
              };
            }),
          );
        }
      } catch (err) {
        if (!cancelled) {
          setLoadError(err instanceof Error ? err.message : 'Failed to load data');
          setAttendanceEntries([]);
        }
      } finally {
        if (!cancelled) setDataLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, [selectedDate]);

  const handleEntryChange = (index: number, field: keyof AttendanceEntry, value: any) => {
    const updatedEntries = [...attendanceEntries];
    updatedEntries[index] = { ...updatedEntries[index], [field]: value };

    // Auto-clear times if status is absent or leave
    if (field === 'status' && (value === 'absent' || value === 'leave')) {
      updatedEntries[index].checkIn = '';
      updatedEntries[index].checkOut = '';
    }

    setAttendanceEntries(updatedEntries);
  };

  const handleBulkStatusChange = () => {
    if (!bulkStatus) return;

    const updatedEntries = attendanceEntries.map(entry => ({
      ...entry,
      status: bulkStatus,
      checkIn: bulkStatus === 'present' ? '09:00' : '',
      checkOut: bulkStatus === 'present' ? '18:00' : '',
    }));

    setAttendanceEntries(updatedEntries);
    setBulkStatus('');
  };

  const validateForm = (): boolean => {
    const newErrors: Record<string, string> = {};

    if (!selectedDate) {
      newErrors.date = 'Date is required';
    }

    attendanceEntries.forEach((entry, index) => {
      if (entry.status === 'present' || entry.status === 'half_day') {
        if (!entry.checkIn) {
          newErrors[`checkIn_${index}`] = 'Check-in time required';
        }
        if (!entry.checkOut) {
          newErrors[`checkOut_${index}`] = 'Check-out time required';
        }
        if (entry.checkIn && entry.checkOut && entry.checkIn >= entry.checkOut) {
          newErrors[`checkOut_${index}`] = 'Check-out must be after check-in';
        }
      }
    });

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!validateForm()) {
      return;
    }

    const marked = attendanceEntries.filter((e) => e.status);
    if (!marked.length) {
      setErrors({ submit: 'Choose a status for at least one employee' });
      return;
    }
    const at = (time: string) => (time ? new Date(`${selectedDate}T${time}:00`) : undefined);
    setIsLoading(true);
    try {
      await AttendanceService.bulkMarkAttendance(
        marked.map((e) => ({
          employeeId: e.employeeId,
          date: selectedDate,
          status: TO_STATUS[e.status],
          checkInTime: at(e.checkIn),
          checkOutTime: at(e.checkOut),
          remarks: e.remarks.trim() || undefined,
        })),
      );
      router.push('/hr/attendance');
    } catch (err) {
      setErrors({ submit: err instanceof Error ? err.message : 'Could not save the attendance' });
      setIsLoading(false);
    }
  };

  const handleCancel = () => {
    router.push('/hr/attendance');
  };

  const filteredEntries = attendanceEntries.filter(entry =>
    (entry.employeeName ?? '').toLowerCase().includes(searchQuery.toLowerCase()) ||
    (entry.employeeCode ?? '').toLowerCase().includes(searchQuery.toLowerCase()) ||
    (entry.department ?? '').toLowerCase().includes(searchQuery.toLowerCase())
  );

  const getStatusConfig = (status: string) => {
    switch (status) {
      case 'present':
        return { label: 'Present', color: 'bg-green-100 text-green-700 border-green-300' };
      case 'absent':
        return { label: 'Absent', color: 'bg-red-100 text-red-700 border-red-300' };
      case 'half_day':
        return { label: 'Half Day', color: 'bg-yellow-100 text-yellow-700 border-yellow-300' };
      case 'leave':
        return { label: 'Leave', color: 'bg-blue-100 text-blue-700 border-blue-300' };
      default:
        return { label: status || 'Not marked', color: 'bg-gray-100 text-gray-700 border-gray-300' };
    }
  };

  const stats = {
    total: attendanceEntries.length,
    present: attendanceEntries.filter(e => e.status === 'present').length,
    absent: attendanceEntries.filter(e => e.status === 'absent').length,
    halfDay: attendanceEntries.filter(e => e.status === 'half_day').length,
    leave: attendanceEntries.filter(e => e.status === 'leave').length,
  };

  return (
    <div className="p-3">
      <div className="w-full">
        <div className="mb-2 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Button variant="outline" onClick={handleCancel}>
              <ArrowLeft />
              <span className="text-gray-700">Back</span>
            </Button>
            <div>
              <h1 className="text-xl font-semibold text-gray-900">Mark Attendance</h1>
              <p className="text-gray-600 mt-1">Record daily attendance for all employees</p>
            </div>
          </div>
          <div className="flex gap-3">
            <Button
              variant="ghost"
              type="button"
              onClick={handleCancel}
            >
              <X />
              Cancel
            </Button>
            <Button
              onClick={handleSubmit}
              disabled={isLoading}
            >
              {isLoading ? (
                <>
                  <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                  Saving...
                </>
              ) : (
                <>
                  <Save className="w-4 h-4" />
                  Save Attendance
                </>
              )}
            </Button>
          </div>
        </div>

        {/* Stats Cards */}
        <div className="grid grid-cols-5 gap-2 mb-2">
          <div className="p-3 rounded-lg border border-gray-200 bg-white">
            <Users className="w-5 h-5 mb-3" />
            <div className="text-xl font-semibold mb-1">{stats.total}</div>
            <div className="text-gray-600 text-sm">Total Employees</div>
          </div>
          <div className="p-3 rounded-lg border border-gray-200 bg-white">
            <CheckCircle2 className="w-5 h-5 mb-3" />
            <div className="text-xl font-semibold mb-1">{stats.present}</div>
            <div className="text-gray-600 text-sm">Present</div>
          </div>
          <div className="p-3 rounded-lg border border-gray-200 bg-white">
            <X className="w-5 h-5 mb-3" />
            <div className="text-xl font-semibold mb-1">{stats.absent}</div>
            <div className="text-gray-600 text-sm">Absent</div>
          </div>
          <div className="p-3 rounded-lg border border-gray-200 bg-white">
            <AlertTriangle className="w-5 h-5 mb-3" />
            <div className="text-xl font-semibold mb-1">{stats.halfDay}</div>
            <div className="text-gray-600 text-sm">Half Day</div>
          </div>
          <div className="p-3 rounded-lg border border-gray-200 bg-white">
            <Calendar className="w-5 h-5 mb-3" />
            <div className="text-xl font-semibold mb-1">{stats.leave}</div>
            <div className="text-gray-600 text-sm">On Leave</div>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3">
          {/* Date and Bulk Actions */}
          <div className="bg-white rounded-lg border border-gray-200 p-3">
            <div className="grid grid-cols-3 gap-3">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Date <span className="text-red-500">*</span>
                </label>
                <input
                  type="date"
                  value={selectedDate}
                  onChange={(e) => setSelectedDate(e.target.value)}
                  className={`w-full px-4 py-2.5 border rounded-lg ${
                    errors.date ? 'border-red-500' : 'border-gray-300'
                  }`}
                  max={new Date().toISOString().split('T')[0]}
                />
                {errors.date && <p className="mt-1 text-sm text-red-500">{errors.date}</p>}
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Bulk Action
                </label>
                <div className="flex gap-2">
                  <select
                    value={bulkStatus}
                    onChange={(e) => setBulkStatus(e.target.value as any)}
                    className="h-8 flex-1 rounded border border-gray-300 px-2 text-sm"
                  >
                    <option value="">Select status</option>
                    <option value="present">Mark All Present</option>
                    <option value="absent">Mark All Absent</option>
                  </select>
                  <Button
                    type="button"
                    onClick={handleBulkStatusChange}
                    disabled={!bulkStatus}
                  >
                    Apply
                  </Button>
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Search Employees
                </label>
                <div className="relative">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="h-8 w-full pl-8 rounded border border-gray-300 px-2 text-sm"
                    placeholder="Search by name, ID, or department"
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Attendance Entries */}
          <div className="bg-white rounded-lg border border-gray-200 p-3">
            <h2 className="text-base font-semibold text-gray-900 mb-2">Employee Attendance</h2>

            <div className="space-y-3">
              {filteredEntries.map((entry, index) => {
                const actualIndex = attendanceEntries.findIndex(e => e.employeeId === entry.employeeId);
                const statusConfig = getStatusConfig(entry.status);

                return (
                  <div key={entry.employeeId} className={`p-3 border-2 rounded-lg ${statusConfig.color}`}>
                    <div className="grid grid-cols-12 gap-2 items-center">
                      <div className="col-span-2">
                        <div className="font-semibold text-gray-900">{entry.employeeName}</div>
                        <div className="text-sm text-gray-600">{entry.employeeCode}</div>
                      </div>

                      <div className="col-span-1">
                        <div className="text-sm text-gray-600">{entry.department}</div>
                      </div>

                      <div className="col-span-2">
                        <select
                          value={entry.status}
                          onChange={(e) => handleEntryChange(actualIndex, 'status', e.target.value)}
                          className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                        >
                          <option value="">Not marked</option>
                          <option value="present">Present</option>
                          <option value="absent">Absent</option>
                          <option value="half_day">Half Day</option>
                          <option value="leave">Leave</option>
                          <option value="late">Late</option>
                          <option value="work_from_home">Work from Home</option>
                        </select>
                      </div>

                      <div className="col-span-2">
                        <div className="flex items-center gap-2">
                          <Clock className="w-4 h-4 text-gray-400" />
                          <input
                            type="time"
                            value={entry.checkIn}
                            onChange={(e) => handleEntryChange(actualIndex, 'checkIn', e.target.value)}
                            disabled={entry.status === 'absent' || entry.status === 'leave'}
                            className={`flex-1 px-3 py-2 border rounded-lg ${
                              errors[`checkIn_${actualIndex}`] ? 'border-red-500' : 'border-gray-300'
                            } disabled:bg-gray-100 disabled:text-gray-400`}
                          />
                        </div>
                        {errors[`checkIn_${actualIndex}`] && (
                          <p className="mt-1 text-xs text-red-500">{errors[`checkIn_${actualIndex}`]}</p>
                        )}
                      </div>

                      <div className="col-span-2">
                        <div className="flex items-center gap-2">
                          <Clock className="w-4 h-4 text-gray-400" />
                          <input
                            type="time"
                            value={entry.checkOut}
                            onChange={(e) => handleEntryChange(actualIndex, 'checkOut', e.target.value)}
                            disabled={entry.status === 'absent' || entry.status === 'leave'}
                            className={`flex-1 px-3 py-2 border rounded-lg ${
                              errors[`checkOut_${actualIndex}`] ? 'border-red-500' : 'border-gray-300'
                            } disabled:bg-gray-100 disabled:text-gray-400`}
                          />
                        </div>
                        {errors[`checkOut_${actualIndex}`] && (
                          <p className="mt-1 text-xs text-red-500">{errors[`checkOut_${actualIndex}`]}</p>
                        )}
                      </div>

                      <div className="col-span-3">
                        <input
                          type="text"
                          value={entry.remarks}
                          onChange={(e) => handleEntryChange(actualIndex, 'remarks', e.target.value)}
                          className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                          placeholder="Remarks (optional)"
                        />
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            {filteredEntries.length === 0 && (
              <div className="text-center py-6 text-gray-500">
                No employees found matching your search.
              </div>
            )}
          </div>

          {errors.submit && (
            <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{errors.submit}</div>
          )}

          {/* Form Actions */}
          <div className="flex justify-end gap-3">
            <Button
              variant="ghost"
              type="button"
              onClick={handleCancel}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={isLoading}
            >
              {isLoading ? (
                <>
                  <div className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                  Saving Attendance...
                </>
              ) : (
                <>
                  <Save className="w-4 h-4" />
                  Save Attendance
                </>
              )}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
