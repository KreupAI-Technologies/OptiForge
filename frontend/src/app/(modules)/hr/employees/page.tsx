'use client';

import { DataGrid } from '@/components/data-grid';
import { Button } from '@/components/ui/button';
import { useState, useEffect } from 'react';
import { LeaveService } from '@/services/leave.service';
import { useRouter } from 'next/navigation';
import {
  Plus,
  Search,
  Eye,
  Edit,
  Trash2,
  Users,
  Calendar,
  Mail,
  Phone,
  MapPin,
  TrendingUp,
  Download,
  Award,
  Clock,
  Loader2,
} from 'lucide-react';
import { ExportEmployeesModal } from '@/components/hr/EmployeeDirectoryModals';
import { exportToCsv } from '@/lib/export';
import {
  EmployeeService,
  Employee as EmployeeModel,
  EmployeeStatus,
  EmploymentType
} from '@/services/employee.service';
import { currencySign } from '@/lib/currency';

interface Employee {
  id: string;
  employeeId: string;
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  department: string;
  position: string;
  employmentType: 'full_time' | 'part_time' | 'contract' | 'intern';
  status: 'active' | 'on_leave' | 'inactive' | 'terminated';
  joinDate: string;
  manager: string;
  location: string;
  salary: number;
  leaveBalance: number | null;
}

// Transform service employee to page employee format
const transformEmployee = (emp: EmployeeModel): Employee => {
  const statusMap: Record<EmployeeStatus, 'active' | 'on_leave' | 'inactive' | 'terminated'> = {
    [EmployeeStatus.ACTIVE]: 'active',
    [EmployeeStatus.ON_PROBATION]: 'active',
    [EmployeeStatus.ON_LEAVE]: 'on_leave',
    [EmployeeStatus.SUSPENDED]: 'inactive',
    [EmployeeStatus.RESIGNED]: 'inactive',
    [EmployeeStatus.RETIRED]: 'inactive',
    [EmployeeStatus.TERMINATED]: 'terminated',
  };

  const employmentTypeMap: Record<EmploymentType, 'full_time' | 'part_time' | 'contract' | 'intern'> = {
    [EmploymentType.FULL_TIME]: 'full_time',
    [EmploymentType.PART_TIME]: 'part_time',
    [EmploymentType.CONTRACT]: 'contract',
    [EmploymentType.INTERN]: 'intern',
    [EmploymentType.CONSULTANT]: 'contract',
    [EmploymentType.TEMPORARY]: 'contract',
  };

  return {
    id: emp.id,
    employeeId: emp.employeeCode,
    firstName: emp.firstName,
    lastName: emp.lastName,
    email: emp.email,
    phone: emp.phone,
    department: emp.departmentName || 'Unknown',
    position: emp.designation,
    employmentType: employmentTypeMap[emp.employmentType] ?? 'full_time',
    status: statusMap[emp.status] ?? 'inactive',
    joinDate: emp.dateOfJoining ? String(emp.dateOfJoining).slice(0, 10) : '',
    manager: emp.reportingManagerName || 'N/A',
    location: [emp.city, emp.state].filter(Boolean).join(', ') || '—',
    salary: emp.salary,
    leaveBalance: null,
  };
};

const statusColors = {
  active: 'bg-green-100 text-green-700',
  on_leave: 'bg-yellow-100 text-yellow-700',
  inactive: 'bg-gray-100 text-gray-700',
  terminated: 'bg-red-100 text-red-700',
};

const statusLabels = {
  active: 'Active',
  on_leave: 'On Leave',
  inactive: 'Inactive',
  terminated: 'Terminated',
};

const employmentTypeColors = {
  full_time: 'bg-blue-100 text-blue-700',
  part_time: 'bg-purple-100 text-purple-700',
  contract: 'bg-orange-100 text-orange-700',
  intern: 'bg-pink-100 text-pink-700',
};

const employmentTypeLabels = {
  full_time: 'Full Time',
  part_time: 'Part Time',
  contract: 'Contract',
  intern: 'Intern',
};

export default function EmployeesPage() {
  const router = useRouter();
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [departmentFilter, setDepartmentFilter] = useState<string>('all');

  // Modal states
  const [isExportModalOpen, setIsExportModalOpen] = useState(false);

  // Load employees from service
  useEffect(() => {
    const loadEmployees = async () => {
      try {
        setLoading(true);
        setError(null);
        const [data, balances] = await Promise.all([
          EmployeeService.getAllEmployees(),
          LeaveService.getAllLeaveBalances().catch(() => [] as any[]),
        ]);
        // Free days this year: available minus days held by pending applications.
        const year = new Date().getFullYear();
        const free = new Map<string, number>();
        for (const b of balances as any[]) {
          if (b?.year != null && Number(b.year) !== year) continue;
          free.set(b.employeeId, (free.get(b.employeeId) ?? 0) + Number(b.available ?? 0) - Number(b.pending ?? 0));
        }
        setEmployees(
          data.map((e) => ({ ...transformEmployee(e), leaveBalance: free.has(e.id) ? Math.round(free.get(e.id)! * 10) / 10 : null })),
        );
      } catch (err) {
        console.error('Error loading employees:', err);
        setError('Failed to load employees. Please try again.');
      } finally {
        setLoading(false);
      }
    };

    loadEmployees();
  }, []);

  const filteredEmployees = employees.filter((emp) => {
    const matchesSearch =
      (emp.firstName ?? '').toLowerCase().includes(searchQuery.toLowerCase()) ||
      (emp.lastName ?? '').toLowerCase().includes(searchQuery.toLowerCase()) ||
      (emp.employeeId ?? '').toLowerCase().includes(searchQuery.toLowerCase()) ||
      (emp.email ?? '').toLowerCase().includes(searchQuery.toLowerCase()) ||
      (emp.position ?? '').toLowerCase().includes(searchQuery.toLowerCase());
    const matchesStatus = statusFilter === 'all' || emp.status === statusFilter;
    const matchesDepartment = departmentFilter === 'all' || emp.department === departmentFilter;
    return matchesSearch && matchesStatus && matchesDepartment;
  });


  const stats = {
    totalEmployees: employees.length,
    activeEmployees: employees.filter((e) => e.status === 'active').length,
    onLeave: employees.filter((e) => e.status === 'on_leave').length,
    newThisMonth: employees.filter((e) => {
      const joinDate = new Date(e.joinDate);
      const now = new Date();
      return joinDate.getMonth() === now.getMonth() && joinDate.getFullYear() === now.getFullYear();
    }).length,
  };

  const departments = Array.from(new Set(employees.map((e) => e.department)));

  const handleDelete = async (id: string) => {
    if (confirm('Are you sure you want to delete this employee record?')) {
      try {
        await EmployeeService.deleteEmployee(id);
        setEmployees(employees.filter((e) => e.id !== id));
      } catch (err) {
        console.error('Error deleting employee:', err);
        alert('Failed to delete employee. Please try again.');
      }
    }
  };

  // Show loading state
  if (loading) {
    return (
      <div className="w-full h-full px-3 py-2 max-w-full flex items-center justify-center">
        <div className="flex flex-col items-center gap-2">
          <Loader2 className="h-5 w-5 animate-spin text-blue-600" />
          <p className="text-gray-600">Loading employees...</p>
        </div>
      </div>
    );
  }

  // Show error state
  if (error) {
    return (
      <div className="w-full h-full px-3 py-2 max-w-full flex items-center justify-center">
        <div className="flex flex-col items-center gap-2 text-center">
          <div className="text-red-500 text-base font-medium">{error}</div>
          <Button
            onClick={() => window.location.reload()}
          >
            Retry
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="p-3">
      {/* Stats */}
      <div className="mb-2 flex items-start gap-2">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-2 flex-1">
          <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-gray-600">Total Employees</p>
                <p className="text-xl font-semibold text-gray-900 mt-1">{stats.totalEmployees}</p>
              </div>
              <Users className="h-4 w-4 text-gray-400" />
            </div>
          </div>

          <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-gray-600">Active</p>
                <p className="text-xl font-semibold text-gray-900 mt-1">{stats.activeEmployees}</p>
              </div>
              <TrendingUp className="h-4 w-4 text-gray-400" />
            </div>
          </div>

          <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-gray-600">On Leave</p>
                <p className="text-xl font-semibold text-gray-900 mt-1">{stats.onLeave}</p>
              </div>
              <Calendar className="h-4 w-4 text-gray-400" />
            </div>
          </div>

          <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-gray-600">New This Month</p>
                <p className="text-xl font-semibold text-gray-900 mt-1">{stats.newThisMonth}</p>
              </div>
              <Award className="h-4 w-4 text-gray-400" />
            </div>
          </div>
        </div>

        <Button
          onClick={() => router.push('/hr/employees/add')}
          className="flex-shrink-0"
        >
          <Plus />
          <span>Add Employee</span>
        </Button>
      </div>

      {/* Filters */}
      <div className="flex gap-2 mb-3">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
          <input
            type="text"
            placeholder="Search by name, ID, email, position..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="h-8 w-full pl-8 rounded border border-gray-300 px-2 text-sm"
          />
        </div>
        <select
          value={departmentFilter}
          onChange={(e) => setDepartmentFilter(e.target.value)}
          className="h-8 rounded border border-gray-300 px-2 text-sm"
        >
          <option value="all">All Departments</option>
          {departments.map((dept) => (
            <option key={dept} value={dept}>
              {dept}
            </option>
          ))}
        </select>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="h-8 rounded border border-gray-300 px-2 text-sm"
        >
          <option value="all">All Status</option>
          <option value="active">Active</option>
          <option value="on_leave">On Leave</option>
          <option value="inactive">Inactive</option>
          <option value="terminated">Terminated</option>
        </select>
        <Button
          variant="outline"
          onClick={() => setIsExportModalOpen(true)}
        >
          <Download />
          <span>Export</span>
        </Button>
      </div>

      {/* Table */}
      <div className="bg-white rounded-lg border border-gray-200 overflow-hidden">
        <div className="overflow-x-auto">
          <DataGrid importer="employees" search={false}>
            <thead>
              <tr>
                <th>Employee</th>
                <th>Contact</th>
                <th>Position</th>
                <th>Type</th>
                <th>Salary</th>
                <th>Leave Balance</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {filteredEmployees.map((emp) => (
                <tr key={emp.id}>
                  <td>
                    <div className="flex items-start space-x-3">
                      <div>
                        <div className="font-semibold text-gray-900">
                          {emp.firstName} {emp.lastName}
                        </div>
                        <div className="text-gray-500">{emp.employeeId}</div>
                        <div className="text-xs text-gray-400 mt-0.5 flex items-center">
                          <MapPin className="h-3 w-3 mr-1" />
                          {emp.location}
                        </div>
                      </div>
                    </div>
                  </td>
                  <td>
                    <div className="text-xs text-gray-500 flex items-center">
                      <Mail className="h-3 w-3 mr-1" />
                      {emp.email}
                    </div>
                    <div className="text-xs text-gray-500 flex items-center mt-1">
                      <Phone className="h-3 w-3 mr-1" />
                      {emp.phone}
                    </div>
                    <div className="text-xs text-gray-400 mt-1">
                      Joined: {emp.joinDate}
                    </div>
                  </td>
                  <td>
                    <div className="font-medium text-gray-900">{emp.position}</div>
                    <div className="text-gray-600">{emp.department}</div>
                    <div className="text-xs text-gray-500 mt-1">
                      Reports to: {emp.manager}
                    </div>
                  </td>
                  <td>
                    <span className={`px-1.5 py-0.5 text-xs font-semibold rounded ${employmentTypeColors[emp.employmentType]}`}>
                      {employmentTypeLabels[emp.employmentType]}
                    </span>
                  </td>
                  <td>
                    <div className="font-semibold text-gray-900">
                      {emp.salary > 0 ? `${currencySign()}${(emp.salary ?? 0).toLocaleString('en-IN')}` : '—'}
                    </div>
                    <div className="text-xs text-gray-500 mt-1">CTC</div>
                  </td>
                  <td>
                    <div className="flex items-center space-x-1">
                      <Clock className="h-4 w-4 text-blue-500" />
                      <span className="font-semibold text-gray-900">{emp.leaveBalance == null ? '—' : `${emp.leaveBalance} days`}</span>
                    </div>
                  </td>
                  <td>
                    <span className={`px-1.5 py-0.5 text-xs font-semibold rounded ${statusColors[emp.status]}`}>
                      {statusLabels[emp.status]}
                    </span>
                  </td>
                  <td>
                    <div className="flex items-center space-x-1">
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => router.push(`/hr/employees/view/${emp.id}`)}
                      >
                        <Eye />
                        <span>View</span>
                      </Button>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => router.push(`/hr/employees/edit/${emp.id}`)}
                      >
                        <Edit />
                        <span>Edit</span>
                      </Button>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => handleDelete(emp.id)}
                        className="text-red-700"
                      >
                        <Trash2 />
                        <span>Delete</span>
                      </Button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </DataGrid>
        </div>

        {/* Pagination */}
      </div>

      {/* Export Modal */}
      <ExportEmployeesModal
        isOpen={isExportModalOpen}
        onClose={() => setIsExportModalOpen(false)}
        onExport={() => {
          exportToCsv('employees', filteredEmployees as unknown as Record<string, unknown>[]);
          setIsExportModalOpen(false);
        }}
      />
    </div>
  );
}
