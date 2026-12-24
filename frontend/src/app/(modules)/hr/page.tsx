'use client';

import { Button } from '@/components/ui/button';
import { dateText, percentText } from '@/lib/date-text';
import React, { useState, useEffect } from 'react';
import {
  Users,
  Calendar,
  Banknote,
  TrendingUp,
  TrendingDown,
  Clock,
  CheckCircle,
  AlertTriangle,
  UserPlus,
  FileText,
  Award,
} from 'lucide-react';
import { useRouter } from 'next/navigation';
import { KPICard, CardSkeleton } from '@/components/ui';
import { EmployeeService } from '@/services/employee.service';
import { DepartmentService } from '@/services/department.service';
import { AttendanceService } from '@/services/attendance.service';
import { LeaveService, LeaveApplicationStatus, isLeaveAwaitingDecision } from '@/services/leave.service';
import { PayrollService } from '@/services/payroll.service';
import { fetchUpcomingHrEvents, type UpcomingHrEvent } from '@/services/hr-upcoming-events.service';
import { companyCurrency } from '@/lib/currency';

interface DashboardStats {
  totalEmployees: number;
  activeEmployees: number;
  onLeaveToday: number;
  pendingApprovals: number;
  monthlyPayroll: number;
  averageSalary: number;
  newHiresThisMonth: number;
  attritionRate: number;
}

interface RecentActivity {
  id: string;
  type: 'leave' | 'attendance' | 'payroll' | 'recruitment';
  title: string;
  description: string;
  timestamp: string;
  status: 'pending' | 'approved' | 'completed' | 'rejected';
}

interface DepartmentStat {
  name: string;
  count: number;
  color: string;
}

export default function HRDashboardPage() {
  const router = useRouter();
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [stats, setStats] = useState<DashboardStats>({
    totalEmployees: 0,
    activeEmployees: 0,
    onLeaveToday: 0,
    pendingApprovals: 0,
    monthlyPayroll: 0,
    averageSalary: 0,
    newHiresThisMonth: 0,
    attritionRate: 0
  });
  const [departmentStats, setDepartmentStats] = useState<DepartmentStat[]>([]);
  const [recentActivities, setRecentActivities] = useState<RecentActivity[]>([]);

  useEffect(() => {
    const loadDashboardData = async () => {
      try {
        setIsLoading(true);
        setError(null);

        // Fetch data from all services in parallel
        const [
          employeeStats,
          departmentData,
          attendanceStats,
          leaveStats,
          payrollStats,
          recentLeaves
        ] = await Promise.all([
          EmployeeService.getStatistics(),
          DepartmentService.getAllDepartments(),
          AttendanceService.getTodayStatistics(),
          LeaveService.getStatistics(),
          PayrollService.getStatistics(),
          LeaveService.getLeaveApplications({ limit: 4 })
        ]);

        // Calculate dashboard stats
        const totalPayroll = payrollStats.averageMonthlyPayroll || 0;
        const avgSalary = employeeStats.totalEmployees > 0
          ? Math.round(totalPayroll / employeeStats.totalEmployees)
          : 0;

        setStats({
          totalEmployees: employeeStats.totalEmployees,
          activeEmployees: employeeStats.activeEmployees,
          onLeaveToday: attendanceStats.onLeave,
          pendingApprovals: leaveStats.pendingApplications,
          monthlyPayroll: totalPayroll,
          averageSalary: avgSalary,
          newHiresThisMonth: employeeStats.newHiresThisMonth,
          attritionRate: employeeStats.attritionRate
        });

        // Transform department data for display
        const colors = [
          'bg-primary-600',
          'bg-green-600',
          'bg-primary-600',
          'bg-orange-600',
          'bg-primary-600',
          'bg-primary-600'
        ];
        const deptStats = departmentData
          .filter(dept => dept.employeeCount > 0)
          .slice(0, 6)
          .map((dept, index) => ({
            name: dept.name,
            count: dept.employeeCount,
            color: colors[index % colors.length]
          }));
        setDepartmentStats(deptStats);

        // Transform recent leave applications to activities
        const activities: RecentActivity[] = recentLeaves.slice(0, 4).map(leave => ({
          id: leave.id,
          type: 'leave' as const,
          title: leave.leaveTypeName || 'Leave Request',
          description: `${leave.employeeName} requested ${leave.totalDays} day(s) leave`,
          timestamp: leave.appliedAt ? dateText(leave.appliedAt) : '',
          status: isLeaveAwaitingDecision(leave.status) ? 'pending' :
                 leave.status === LeaveApplicationStatus.APPROVED ? 'approved' :
                 leave.status === LeaveApplicationStatus.REJECTED ? 'rejected' : 'completed'
        }));
        setRecentActivities(activities);

      } catch (err) {
        console.error('Error loading dashboard data:', err);
        setError('Failed to load dashboard data. Please try again.');
      } finally {
        setIsLoading(false);
      }
    };

    loadDashboardData();
  }, []);

  const [upcomingEvents, setUpcomingEvents] = useState<UpcomingHrEvent[]>([]);
  useEffect(() => {
    fetchUpcomingHrEvents().then(setUpcomingEvents).catch(() => setUpcomingEvents([]));
  }, []);

  const formatCurrency = (amount: number) => {
    return new Intl.NumberFormat('en-IN', {
      style: 'currency',
      currency: companyCurrency(),
      minimumFractionDigits: 0,
      maximumFractionDigits: 0
    }).format(amount);
  };

  const getActivityIcon = (type: string) => {
    switch (type) {
      case 'leave':
        return Calendar;
      case 'attendance':
        return Clock;
      case 'payroll':
        return Banknote;
      case 'recruitment':
        return UserPlus;
      default:
        return FileText;
    }
  };

  const getStatusBadge = (status: string) => {
    const styles = {
      pending: 'bg-yellow-50 text-yellow-700',
      approved: 'bg-green-50 text-green-700',
      completed: 'bg-blue-50 text-blue-700',
      rejected: 'bg-red-50 text-red-700'
    };

    return (
      <span className={`px-1.5 py-0.5 rounded text-xs font-medium ${styles[status as keyof typeof styles]}`}>
        {status.charAt(0).toUpperCase() + status.slice(1)}
      </span>
    );
  };

  return (
    <div className="p-3 bg-white">
      <div className="w-full space-y-2">
        {/* Header */}
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-xl font-semibold text-gray-900 mb-2">Human Resources Dashboard</h1>
            <p className="text-gray-600">Manage workforce, payroll, and employee lifecycle</p>
          </div>
          <div className="flex gap-3">
            <Button
              onClick={() => router.push('/hr/employees/add')}
            >
              <UserPlus />
              Add Employee
            </Button>
          </div>
        </div>

        {/* Main Statistics Cards */}
        <div className="grid grid-cols-1 md:grid-cols-4 gap-2">
          {isLoading ? (
            <>
              <CardSkeleton />
              <CardSkeleton />
              <CardSkeleton />
              <CardSkeleton />
            </>
          ) : (
            <>
              <KPICard

                value={stats.totalEmployees}
                icon={Users}
                color="blue"
                description={`${stats.activeEmployees} active`}
                onClick={() => router.push('/hr/employees')}
              />
              <KPICard

                value={stats.onLeaveToday}
                icon={Clock}
                color="green"
                description={`${percentText(stats.onLeaveToday, stats.totalEmployees, 1)}% of workforce`}
                onClick={() => router.push('/hr/attendance')}
              />
              <KPICard

                value={formatCurrency(stats.monthlyPayroll)}
                icon={Banknote}
                color="purple"
                description={`Avg: ${formatCurrency(stats.averageSalary)}`}
                onClick={() => router.push('/hr/payroll')}
              />
              <KPICard

                value={stats.pendingApprovals}
                icon={AlertTriangle}
                color="red"
                description="Requires action"
                onClick={() => router.push('/hr/leave')}
              />
            </>
          )}
        </div>

        {/* Secondary Stats */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
          <div className="bg-white rounded-lg p-3 border border-gray-200">
            <div className="flex items-center justify-between mb-2">
              <div className="flex items-center gap-3">
                <div className="flex-shrink-0 text-gray-600">
                  <UserPlus className="h-4 w-4" />
                </div>
                <div>
                  <div className="text-xl font-semibold text-gray-900">{stats.newHiresThisMonth}</div>
                  <div className="text-sm text-gray-600">New Hires</div>
                </div>
              </div>
              <TrendingUp className="w-4 h-4 text-green-700" />
            </div>
            <div className="text-xs text-gray-500">This month</div>
          </div>

          <div className="bg-white rounded-lg p-3 border border-gray-200">
            <div className="flex items-center justify-between mb-2">
              <div className="flex items-center gap-3">
                <div className="flex-shrink-0 text-gray-600">
                  <TrendingDown className="h-4 w-4" />
                </div>
                <div>
                  <div className="text-xl font-semibold text-gray-900">{stats.attritionRate}%</div>
                  <div className="text-sm text-gray-600">Attrition Rate</div>
                </div>
              </div>
              <TrendingDown className="w-4 h-4 text-red-700" />
            </div>
            <div className="text-xs text-gray-500">Last 12 months</div>
          </div>

          <div className="bg-white rounded-lg p-3 border border-gray-200">
            <div className="flex items-center justify-between mb-2">
              <div className="flex items-center gap-3">
                <div className="flex-shrink-0 text-gray-600">
                  <Award className="h-4 w-4" />
                </div>
                <div>
                  <div className="text-xl font-semibold text-gray-900">
                    {percentText(stats.activeEmployees, stats.totalEmployees, 1)}%
                  </div>
                  <div className="text-sm text-gray-600">Active Rate</div>
                </div>
              </div>
              <CheckCircle className="w-4 h-4 text-green-700" />
            </div>
            <div className="text-xs text-gray-500">Currently active</div>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-2">
          {/* Department Distribution */}
          <div className="bg-white rounded-lg p-3 border border-gray-200">
            <h3 className="text-sm font-semibold text-gray-900 mb-2 flex items-center gap-2">
              Department Distribution
            </h3>
            <div className="space-y-2">
              {departmentStats.map((dept, index) => (
                <div key={index} className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-gray-900 text-sm font-medium">{dept.name}</span>
                    <span className="text-gray-600 text-sm">{dept.count} employees</span>
                  </div>
                  <div className="w-full bg-gray-100 rounded-full h-2">
                    <div
                      className={` ${dept.color} h-2 rounded-full`}
                      style={{ width: `${(dept.count / (stats.totalEmployees || 1)) * 100}%` }}
                    />
                  </div>
                  <div className="text-xs text-gray-500">
                    {percentText(dept.count, stats.totalEmployees, 1)}% of total
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Recent Activities */}
          <div className="bg-white rounded-lg p-3 border border-gray-200">
            <h3 className="text-sm font-semibold text-gray-900 mb-2 flex items-center gap-2">
              Recent Activities
            </h3>
            <div className="space-y-2">
              {recentActivities.map((activity) => {
                const Icon = getActivityIcon(activity.type);
                return (
                  <div
                    key={activity.id}
                    className="flex items-start gap-3 p-3 bg-gray-50 rounded-lg hover:bg-gray-50 transition-colors"
                  >
                    <div className="flex-shrink-0 text-gray-600">
                      <Icon className="h-4 w-4" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between mb-1">
                        <h4 className="text-gray-900 text-sm font-medium">{activity.title}</h4>
                        {getStatusBadge(activity.status)}
                      </div>
                      <p className="text-gray-600 text-xs mb-1">{activity.description}</p>
                      <span className="text-gray-500 text-xs">{activity.timestamp}</span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* Quick Actions */}
        <div className="bg-white rounded-lg p-3 border border-gray-200">
          <h3 className="text-sm font-semibold text-gray-900 mb-2">Quick Actions</h3>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
            <button
              onClick={() => router.push('/hr/employees')}
              className="flex flex-col items-center gap-3 p-3 bg-gray-50 rounded-lg hover:bg-gray-50 transition-colors"
            >
              <Users className="w-4 h-4 text-blue-700" />
              <span className="text-gray-900 text-sm font-medium">Manage Employees</span>
            </button>
            <button
              onClick={() => router.push('/hr/attendance')}
              className="flex flex-col items-center gap-3 p-3 bg-gray-50 rounded-lg hover:bg-gray-50 transition-colors"
            >
              <Clock className="w-4 h-4 text-green-700" />
              <span className="text-gray-900 text-sm font-medium">Attendance</span>
            </button>
            <button
              onClick={() => router.push('/hr/leave')}
              className="flex flex-col items-center gap-3 p-3 bg-gray-50 rounded-lg hover:bg-gray-50 transition-colors"
            >
              <Calendar className="w-4 h-4 text-purple-700" />
              <span className="text-gray-900 text-sm font-medium">Leave Management</span>
            </button>
            <button
              onClick={() => router.push('/hr/payroll')}
              className="flex flex-col items-center gap-3 p-3 bg-gray-50 rounded-lg hover:bg-gray-50 transition-colors"
            >
              <Banknote className="w-4 h-4 text-orange-700" />
              <span className="text-gray-900 text-sm font-medium">Payroll</span>
            </button>
          </div>
        </div>

        {/* Upcoming Events */}
        <div className="bg-white rounded-lg p-3 border border-gray-200">
          <h3 className="text-sm font-semibold text-gray-900 mb-2 flex items-center gap-2">
            Upcoming Events
          </h3>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-2">
            {upcomingEvents.length === 0 && (
              <div className="text-sm text-gray-600">No upcoming holidays, trainings or review deadlines.</div>
            )}
            {upcomingEvents.map((event, index) => (
              <div
                key={index}
                className="p-3 bg-gray-50 rounded-lg border border-gray-200 hover:border-indigo-200 transition-colors"
              >
                <div className="text-indigo-700 text-xs font-medium mb-2">
                  {dateText(event.date)}
                </div>
                <h4 className="text-gray-900 font-medium mb-1">{event.title}</h4>
                <div className="text-gray-600 text-xs capitalize">{event.type}</div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
