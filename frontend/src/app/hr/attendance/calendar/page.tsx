'use client';

import { useState, useEffect } from 'react';
import { Calendar, ChevronLeft, ChevronRight, Users, Search, CheckCircle, XCircle, AlertCircle } from 'lucide-react';
import apiClient from '@/lib/api-client';
import { useEmployeeOptions } from '@/lib/use-employee-options';
import { localDay } from '@/lib/local-day';

interface DayAttendance {
  date: number;
  status: 'present' | 'absent' | 'leave' | 'holiday' | 'half_day' | 'late' | 'week_off';
  checkIn?: string;
  checkOut?: string;
}

/** hr_attendance status -> calendar key. */
const STATUS_KEY: Record<string, DayAttendance['status']> = {
  Present: 'present',
  'Work From Home': 'present',
  'On Duty': 'present',
  Absent: 'absent',
  'On Leave': 'leave',
  Holiday: 'holiday',
  'Half Day': 'half_day',
  Late: 'late',
  'Week Off': 'week_off',
};

export default function AttendanceCalendarPage() {
  const [selectedMonth, setSelectedMonth] = useState(() => new Date(new Date().getFullYear(), new Date().getMonth(), 1));
  const [selectedEmployee, setSelectedEmployee] = useState('');
  const [searchTerm, setSearchTerm] = useState('');

  const employeeOptions = useEmployeeOptions();
  useEffect(() => {
    if (!selectedEmployee && employeeOptions[0]) setSelectedEmployee(employeeOptions[0].id);
  }, [employeeOptions, selectedEmployee]);

  const [rows, setRows] = useState<DayAttendance[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  useEffect(() => {
    if (!selectedEmployee) return;
    let cancelled = false;
    (async () => {
      setIsLoading(true); setLoadError(null);
      try {
        const y = selectedMonth.getFullYear();
        const m = selectedMonth.getMonth();
        const res = await apiClient.get('/hr/attendances', {
          params: { employeeId: selectedEmployee, startDate: localDay(new Date(y, m, 1)), endDate: localDay(new Date(y, m + 1, 0)) },
        });
        const raw: any[] = Array.isArray(res.data) ? res.data : Array.isArray((res.data as any)?.data) ? (res.data as any).data : [];
        if (!cancelled) {
          setRows(raw.map((r) => ({
            date: Number(String(r.date).slice(8, 10)),
            status: STATUS_KEY[String(r.status)] ?? 'present',
            checkIn: r.checkInTime ? String(r.checkInTime).slice(0, 5) : undefined,
            checkOut: r.checkOutTime ? String(r.checkOutTime).slice(0, 5) : undefined,
          })));
        }
      } catch (e) { if (!cancelled) { setLoadError(e instanceof Error ? e.message : 'Failed to load'); setRows([]); } }
      finally { if (!cancelled) setIsLoading(false); }
    })();
    return () => { cancelled = true; };
  }, [selectedEmployee, selectedMonth]);

  const getStatusColor = (status: string) => {
    const colors = {
      present: 'bg-green-100 text-green-800 border-green-300',
      absent: 'bg-red-100 text-red-800 border-red-300',
      leave: 'bg-yellow-100 text-yellow-800 border-yellow-300',
      holiday: 'bg-blue-100 text-blue-800 border-blue-300',
      half_day: 'bg-orange-100 text-orange-800 border-orange-300',
      late: 'bg-purple-100 text-purple-800 border-purple-300',
      week_off: 'bg-gray-100 text-gray-800 border-gray-300'
    };
    return colors[status as keyof typeof colors] || 'bg-gray-100 text-gray-800';
  };

  const getStatusLabel = (status: string) => {
    const labels = {
      present: 'P',
      absent: 'A',
      leave: 'L',
      holiday: 'H',
      half_day: 'HD',
      late: 'LT',
      week_off: 'WO'
    };
    return labels[status as keyof typeof labels] || '-';
  };

  const getDaysInMonth = (date: Date) => {
    return new Date(date.getFullYear(), date.getMonth() + 1, 0).getDate();
  };

  const getFirstDayOfMonth = (date: Date) => {
    return new Date(date.getFullYear(), date.getMonth(), 1).getDay();
  };

  const previousMonth = () => {
    setSelectedMonth(new Date(selectedMonth.getFullYear(), selectedMonth.getMonth() - 1, 1));
  };

  const nextMonth = () => {
    setSelectedMonth(new Date(selectedMonth.getFullYear(), selectedMonth.getMonth() + 1, 1));
  };

  const daysInMonth = getDaysInMonth(selectedMonth);
  const firstDayOfMonth = getFirstDayOfMonth(selectedMonth);

  const stats = {
    present: rows.filter(d => d.status === 'present').length,
    absent: rows.filter(d => d.status === 'absent').length,
    leave: rows.filter(d => d.status === 'leave').length,
    late: rows.filter(d => d.status === 'late').length
  };

  return (
    <div className="p-6">
      <div className="mb-3">
        <h1 className="text-3xl font-bold text-gray-800 flex items-center gap-2">
          <Calendar className="h-8 w-8 text-blue-600" />
          Attendance Calendar
        </h1>
        <p className="text-gray-600 mt-2">Visual calendar view of attendance records</p>
        {loadError && <div className="text-sm text-red-600 mt-1">{loadError}</div>}
      </div>

      {/* Employee Selector */}
      <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-3 mb-3">
        <div className="flex flex-col md:flex-row gap-2">
          <div className="flex-1 relative">
            <Users className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400 h-5 w-5" />
            <select
              value={selectedEmployee}
              onChange={(e) => setSelectedEmployee(e.target.value)}
              className="w-full pl-10 pr-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
            >
              {employeeOptions.length === 0 && <option value="">No employees</option>}
              {employeeOptions.map(emp => (
                <option key={emp.id} value={emp.id}>
                  {emp.code ? `${emp.code} - ${emp.name}` : emp.name}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* Stats Cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-2 mb-3">
        <div className="bg-white border-2 border-green-200 rounded-lg p-3">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-gray-600">Present</p>
              <p className="text-2xl font-bold text-green-600">{stats.present}</p>
            </div>
            <CheckCircle className="h-8 w-8 text-green-400" />
          </div>
        </div>
        <div className="bg-white border-2 border-red-200 rounded-lg p-3">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-gray-600">Absent</p>
              <p className="text-2xl font-bold text-red-600">{stats.absent}</p>
            </div>
            <XCircle className="h-8 w-8 text-red-400" />
          </div>
        </div>
        <div className="bg-white border-2 border-yellow-200 rounded-lg p-3">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-gray-600">Leave</p>
              <p className="text-2xl font-bold text-yellow-600">{stats.leave}</p>
            </div>
            <AlertCircle className="h-8 w-8 text-yellow-400" />
          </div>
        </div>
        <div className="bg-white border-2 border-purple-200 rounded-lg p-3">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-gray-600">Late</p>
              <p className="text-2xl font-bold text-purple-600">{stats.late}</p>
            </div>
            <AlertCircle className="h-8 w-8 text-purple-400" />
          </div>
        </div>
      </div>

      {/* Calendar */}
      <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-3">
        {/* Calendar Header */}
        <div className="flex items-center justify-between mb-3">
          <button
            onClick={previousMonth}
            className="p-2 hover:bg-gray-100 rounded-lg transition-colors"
          >
            <ChevronLeft className="h-5 w-5 text-gray-600" />
          </button>
          <h2 className="text-xl font-semibold text-gray-900">
            {selectedMonth.toLocaleDateString('en-IN', { month: 'long', year: 'numeric' })}
          </h2>
          <button
            onClick={nextMonth}
            className="p-2 hover:bg-gray-100 rounded-lg transition-colors"
          >
            <ChevronRight className="h-5 w-5 text-gray-600" />
          </button>
        </div>

        {/* Calendar Grid */}
        <div className="grid grid-cols-7 gap-2">
          {/* Day Headers */}
          {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((day) => (
            <div key={day} className="text-center font-semibold text-gray-700 py-2 text-sm">
              {day}
            </div>
          ))}

          {/* Empty cells before first day */}
          {[...Array(firstDayOfMonth)].map((_, i) => (
            <div key={`empty-${i}`} className="aspect-square border border-transparent p-2"></div>
          ))}

          {/* Calendar days */}
          {[...Array(daysInMonth)].map((_, i) => {
            const day = i + 1;
            const attendance = rows.find(a => a.date === day);
            const status = attendance?.status;

            return (
              <div
                key={day}
                className={`aspect-square border-2 rounded-lg p-2 ${status ? getStatusColor(status) : 'border-gray-100 text-gray-400'}`}
              >
                <div className="h-full flex flex-col">
                  <div className="text-sm font-semibold mb-1">{day}</div>
                  <div className="flex-1 flex items-center justify-center">
                    <span className="text-xs font-bold">{status ? getStatusLabel(status) : ''}</span>
                  </div>
                  {attendance?.checkIn && (
                    <div className="text-xs mt-1 space-y-0.5">
                      <div>In: {attendance.checkIn}</div>
                      {attendance.checkOut && <div>Out: {attendance.checkOut}</div>}
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Legend */}
      <div className="mt-6 bg-white rounded-lg shadow-sm border border-gray-200 p-3">
        <h3 className="text-lg font-semibold text-gray-900 mb-2">Legend</h3>
        <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-7 gap-2">
          <div className="flex items-center gap-2">
            <span className="w-8 h-8 rounded bg-green-100 border-2 border-green-300 text-green-800 text-xs font-bold flex items-center justify-center">P</span>
            <span className="text-sm text-gray-700">Present</span>
          </div>
          <div className="flex items-center gap-2">
            <span className="w-8 h-8 rounded bg-red-100 border-2 border-red-300 text-red-800 text-xs font-bold flex items-center justify-center">A</span>
            <span className="text-sm text-gray-700">Absent</span>
          </div>
          <div className="flex items-center gap-2">
            <span className="w-8 h-8 rounded bg-yellow-100 border-2 border-yellow-300 text-yellow-800 text-xs font-bold flex items-center justify-center">L</span>
            <span className="text-sm text-gray-700">Leave</span>
          </div>
          <div className="flex items-center gap-2">
            <span className="w-8 h-8 rounded bg-blue-100 border-2 border-blue-300 text-blue-800 text-xs font-bold flex items-center justify-center">H</span>
            <span className="text-sm text-gray-700">Holiday</span>
          </div>
          <div className="flex items-center gap-2">
            <span className="w-8 h-8 rounded bg-orange-100 border-2 border-orange-300 text-orange-800 text-xs font-bold flex items-center justify-center">HD</span>
            <span className="text-sm text-gray-700">Half Day</span>
          </div>
          <div className="flex items-center gap-2">
            <span className="w-8 h-8 rounded bg-purple-100 border-2 border-purple-300 text-purple-800 text-xs font-bold flex items-center justify-center">LT</span>
            <span className="text-sm text-gray-700">Late</span>
          </div>
          <div className="flex items-center gap-2">
            <span className="w-8 h-8 rounded bg-gray-100 border-2 border-gray-300 text-gray-800 text-xs font-bold flex items-center justify-center">WO</span>
            <span className="text-sm text-gray-700">Week Off</span>
          </div>
        </div>
      </div>
    </div>
  );
}
