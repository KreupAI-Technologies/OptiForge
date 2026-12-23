'use client';

import { Button } from '@/components/ui/button';
import { dateText, percentText } from '@/lib/date-text';
import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import {
  Users,
  Calendar,
  DollarSign,
  TrendingUp,
  TrendingDown,
  Clock,
  CheckCircle,
  XCircle,
  AlertTriangle,
  Briefcase,
  UserPlus,
  FileText,
  BarChart3,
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
      currency: 'INR',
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
        return DollarSign;
      case 'recruitment':
        return UserPlus;
      default:
        return FileText;
    }
  };

  const getStatusBadge = (status: string) => {
    const styles = {
      pending: 'bg-yellow-500/20 text-yellow-400',
      approved: 'bg-green-500/20 text-green-400',
      completed: 'bg-blue-500/20 text-blue-400',
      rejected: 'bg-red-500/20 text-red-400'
    };

    return (
      <span className={`px-1.5 py-0.5 rounded text-xs font-medium ${styles[status as keyof typeof styles]}`}>
        {status.charAt(0).toUpperCase() + status.slice(1)}
      </span>
    );
  };

  return (
    <div className="p-3 bg-gray-900">
      <div className="w-full space-y-2">
        {/* Header */}
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-xl font-semibold text-white mb-2">Human Resources Dashboard</h1>
            <p className="text-gray-400">Manage workforce, payroll, and employee lifecycle</p>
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
                icon={DollarSign}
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
          <div className="bg-gray-800/50 rounded-lg p-3 border border-gray-700">
            <div className="flex items-center justify-between mb-2">
              <div className="flex items-center gap-3">
                <div className="flex-shrink-0 text-gray-400">
                  <UserPlus className="h-4 w-4" />
                </div>
                <div>
                  <div className="text-xl font-semibold text-white">{stats.newHiresThisMonth}</div>
                  <div className="text-sm text-gray-400">New Hires</div>
                </div>
              </div>
              <TrendingUp className="w-4 h-4 text-green-400" />
            </div>
            <div className="text-xs text-gray-500">This month</div>
          </div>

          <div className="bg-gray-800/50 rounded-lg p-3 border border-gray-700">
            <div className="flex items-center justify-between mb-2">
              <div className="flex items-center gap-3">
                <div className="flex-shrink-0 text-gray-400">
                  <TrendingDown className="h-4 w-4" />
                </div>
                <div>
                  <div className="text-xl font-semibold text-white">{stats.attritionRate}%</div>
                  <div className="text-sm text-gray-400">Attrition Rate</div>
                </div>
              </div>
              <TrendingDown className="w-4 h-4 text-red-400" />
            </div>
            <div className="text-xs text-gray-500">Last 12 months</div>
          </div>

          <div className="bg-gray-800/50 rounded-lg p-3 border border-gray-700">
            <div className="flex items-center justify-between mb-2">
              <div className="flex items-center gap-3">
                <div className="flex-shrink-0 text-gray-400">
                  <Award className="h-4 w-4" />
                </div>
                <div>
                  <div className="text-xl font-semibold text-white">
                    {percentText(stats.activeEmployees, stats.totalEmployees, 1)}%
                  </div>
                  <div className="text-sm text-gray-400">Active Rate</div>
                </div>
              </div>
              <CheckCircle className="w-4 h-4 text-green-400" />
            </div>
            <div className="text-xs text-gray-500">Currently active</div>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-2">
          {/* Department Distribution */}
          <div className="bg-gray-800/50 rounded-lg p-3 border border-gray-700">
            <h3 className="text-sm font-semibold text-white mb-2 flex items-center gap-2">
              Department Distribution
            </h3>
            <div className="space-y-2">
              {departmentStats.map((dept, index) => (
                <div key={index} className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-white text-sm font-medium">{dept.name}</span>
                    <span className="text-gray-400 text-sm">{dept.count} employees</span>
                  </div>
                  <div className="w-full bg-gray-700 rounded-full h-2">
                    <div
                      className={` ${dept.color} h-2 rounded-full`}
                      style={{ width: `${(dept.count / stats.totalEmployees) * 100}%` }}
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
          <div className="bg-gray-800/50 rounded-lg p-3 border border-gray-700">
            <h3 className="text-sm font-semibold text-white mb-2 flex items-center gap-2">
              Recent Activities
            </h3>
            <div className="space-y-2">
              {recentActivities.map((activity) => {
                const Icon = getActivityIcon(activity.type);
                return (
                  <div
                    key={activity.id}
                    className="flex items-start gap-3 p-3 bg-gray-900/50 rounded-lg hover:bg-gray-900/70 transition-colors"
                  >
                    <div className="flex-shrink-0 text-gray-400">
                      <Icon className="h-4 w-4" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between mb-1">
                        <h4 className="text-white text-sm font-medium">{activity.title}</h4>
                        {getStatusBadge(activity.status)}
                      </div>
                      <p className="text-gray-400 text-xs mb-1">{activity.description}</p>
                      <span className="text-gray-500 text-xs">{activity.timestamp}</span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* Quick Actions */}
        <div className="bg-gray-800/50 rounded-lg p-3 border border-gray-700">
          <h3 className="text-sm font-semibold text-white mb-2">Quick Actions</h3>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
            <button
              onClick={() => router.push('/hr/employees')}
              className="flex flex-col items-center gap-3 p-3 bg-gray-900/50 rounded-lg hover:bg-gray-900/70 transition-colors"
            >
              <Users className="w-5 h-5 text-blue-400" />
              <span className="text-white text-sm font-medium">Manage Employees</span>
            </button>
            <button
              onClick={() => router.push('/hr/attendance')}
              className="flex flex-col items-center gap-3 p-3 bg-gray-900/50 rounded-lg hover:bg-gray-900/70 transition-colors"
            >
              <Clock className="w-5 h-5 text-green-400" />
              <span className="text-white text-sm font-medium">Attendance</span>
            </button>
            <button
              onClick={() => router.push('/hr/leave')}
              className="flex flex-col items-center gap-3 p-3 bg-gray-900/50 rounded-lg hover:bg-gray-900/70 transition-colors"
            >
              <Calendar className="w-5 h-5 text-purple-400" />
              <span className="text-white text-sm font-medium">Leave Management</span>
            </button>
            <button
              onClick={() => router.push('/hr/payroll')}
              className="flex flex-col items-center gap-3 p-3 bg-gray-900/50 rounded-lg hover:bg-gray-900/70 transition-colors"
            >
              <DollarSign className="w-5 h-5 text-orange-400" />
              <span className="text-white text-sm font-medium">Payroll</span>
            </button>
          </div>
        </div>

        {/* Upcoming Events */}
        <div className="bg-gray-800/50 rounded-lg p-3 border border-gray-700">
          <h3 className="text-sm font-semibold text-white mb-2 flex items-center gap-2">
            Upcoming Events
          </h3>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-2">
            {upcomingEvents.length === 0 && (
              <div className="text-sm text-gray-400">No upcoming holidays, trainings or review deadlines.</div>
            )}
            {upcomingEvents.map((event, index) => (
              <div
                key={index}
                className="p-3 bg-gray-900/50 rounded-lg border border-gray-700 hover:border-indigo-500/50 transition-colors"
              >
                <div className="text-indigo-400 text-xs font-medium mb-2">
                  {dateText(event.date)}
                </div>
                <h4 className="text-white font-medium mb-1">{event.title}</h4>
                <div className="text-gray-400 text-xs capitalize">{event.type}</div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
