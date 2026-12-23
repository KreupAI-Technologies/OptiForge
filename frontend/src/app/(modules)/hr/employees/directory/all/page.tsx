'use client';

import { Button, buttonVariants } from '@/components/ui/button';
import { dateText } from '@/lib/date-text';
import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { exportToCsv } from '@/lib/export';
import {
  Plus,
  Search,
  Filter,
  Download,
  Mail,
  Phone,
  MapPin,
  MoreVertical,
  Briefcase,
  Calendar,
  UserX,
  AlertCircle,
  Loader2,
} from 'lucide-react';
import { hrMastersService } from '@/services/hr-masters.service';

interface Employee {
    id: string;
    employeeId: string;
    name: string;
    designation: string;
    department: string;
    email: string;
    phone: string;
    location: string;
    joiningDate: string;
    status: 'Active' | 'Inactive' | 'On Leave' | 'Probation';
    avatar?: string;
}

export default function EmployeeDirectoryPage() {
    const [searchTerm, setSearchTerm] = useState('');
    const [departmentFilter, setDepartmentFilter] = useState('all');
    const [statusFilter, setStatusFilter] = useState('all');
    const [employees, setEmployees] = useState<Employee[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);

    useEffect(() => {
        let cancelled = false;
        const load = async () => {
            setLoading(true);
            setError(null);
            try {
                // Backend returns the common-masters Employee shape (firstName/
                // lastName/employeeCode/designation{name}/department{name}/branch/
                // status/createdAt). Map it defensively to this page's model.
                // companyId '1' is the seeded main company (see seed.ts).
                const raw = (await hrMastersService.getAllEmployees('1')) as any[];
                const statusMap: Record<string, Employee['status']> = {
                    active: 'Active',
                    inactive: 'Inactive',
                    on_leave: 'On Leave',
                    onleave: 'On Leave',
                    probation: 'Probation',
                };
                const mapped: Employee[] = (raw ?? []).map((e) => {
                    const first = e.firstName ?? '';
                    const last = e.lastName ?? '';
                    const rawStatus = String(e.status ?? '').toLowerCase();
                    return {
                        id: String(e.id ?? ''),
                        employeeId: e.employeeCode ?? '',
                        name: e.fullName ?? (`${first} ${last}`.trim() || 'Unknown'),
                        designation: e.designation?.name ?? 'Unassigned',
                        department: e.department?.name ?? 'Unassigned',
                        email: e.email ?? '',
                        phone: e.phone ?? '',
                        location: e.branch?.name ?? '',
                        joiningDate: e.createdAt ? String(e.createdAt).split('T')[0] : '',
                        status: statusMap[rawStatus] ?? 'Active',
                    };
                });
                if (!cancelled) setEmployees(mapped);
            } catch (err) {
                if (!cancelled) {
                    setError(err instanceof Error ? err.message : 'Failed to load employees');
                    setEmployees([]);
                }
            } finally {
                if (!cancelled) setLoading(false);
            }
        };
        load();
        return () => {
            cancelled = true;
        };
    }, []);

    const filteredEmployees = employees.filter(emp => {
        const matchesSearch = (emp.name ?? '').toLowerCase().includes(searchTerm.toLowerCase()) ||
            (emp.email ?? '').toLowerCase().includes(searchTerm.toLowerCase()) ||
            (emp.employeeId ?? '').toLowerCase().includes(searchTerm.toLowerCase());
        const matchesDept = departmentFilter === 'all' || emp.department === departmentFilter;
        const matchesStatus = statusFilter === 'all' || emp.status === statusFilter;
        return matchesSearch && matchesDept && matchesStatus;
    });

    const getStatusColor = (status: string) => {
        switch (status) {
            case 'Active': return 'bg-green-50 text-green-700';
            case 'Inactive': return 'bg-red-50 text-red-700';
            case 'On Leave': return 'bg-yellow-50 text-yellow-700';
            case 'Probation': return 'bg-blue-50 text-blue-700';
            default: return 'bg-gray-500/20 text-gray-600';
        }
    };

    return (
        <div className="p-3 bg-white">
            <div className="w-full space-y-3">

                {/* Header */}
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-2">
                    <div>
                        <h1 className="text-xl font-semibold text-gray-900 flex items-center gap-3">
                            Employee Directory
                        </h1>
                        <p className="text-gray-600 mt-1">Manage your workforce, view profiles, and track status.</p>
                    </div>
                    <div className="flex gap-3">
                        <Button variant="outline" onClick={() => exportToCsv('employees', filteredEmployees as unknown as Record<string, unknown>[])}>
                            <Download />
                            Export
                        </Button>
                        <Link href="/hr/employees/add" className={buttonVariants()}>
                            <Plus />
                            Add Employee
                        </Link>
                    </div>
                </div>

                {/* Filters */}
                <div className="bg-white rounded-lg p-3 border border-gray-200 flex flex-wrap gap-2 items-center">
                    <div className="flex-1 min-w-[300px] relative">
                        <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-600 w-4 h-4" />
                        <input
                            type="text"
                            placeholder="Search by name, ID, or email..."
                            value={searchTerm}
                            onChange={(e) => setSearchTerm(e.target.value)}
                            className="h-8 w-full pl-8 placeholder-gray-400 rounded border border-gray-300 px-2 text-sm"
                        />
                    </div>
                    <div className="flex items-center gap-2">
                        <Filter className="w-4 h-4 text-gray-600" />
                        <select
                            value={departmentFilter}
                            onChange={(e) => setDepartmentFilter(e.target.value)}
                            className="h-8 rounded border border-gray-300 px-2 text-sm"
                        >
                            <option value="all">All Departments</option>
                            <option value="Human Resources">Human Resources</option>
                            <option value="Production">Production</option>
                            <option value="Quality Assurance">Quality Assurance</option>
                            <option value="Procurement">Procurement</option>
                        </select>
                        <select
                            value={statusFilter}
                            onChange={(e) => setStatusFilter(e.target.value)}
                            className="h-8 rounded border border-gray-300 px-2 text-sm"
                        >
                            <option value="all">All Status</option>
                            <option value="Active">Active</option>
                            <option value="Inactive">Inactive</option>
                            <option value="On Leave">On Leave</option>
                            <option value="Probation">Probation</option>
                        </select>
                    </div>
                </div>

                {loading && (
                    <div className="flex items-center gap-2 rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-sm text-blue-700">
                        <Loader2 className="w-4 h-4 animate-spin" />
                        Loading employees…
                    </div>
                )}
                {error && !loading && (
                    <div className="flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
                        <AlertCircle className="w-4 h-4" />
                        {error}
                    </div>
                )}

                {/* Employee Grid */}
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2">
                    {filteredEmployees.map((employee) => (
                        <div key={employee.id} className="bg-white rounded-lg border border-gray-200 overflow-hidden hover:border-gray-300 group">
                            <div className="p-3">
                                <div className="flex justify-between items-start mb-2">
                                    <div className="flex items-center gap-2">
                                        <div className="w-12 h-12 rounded-full flex items-center justify-center font-semibold text-base bg-primary-100 text-primary-800">
                                            {(employee.name ?? '').charAt(0)}
                                        </div>
                                        <div>
                                            <h3 className="text-sm font-semibold text-gray-900 group-hover:text-blue-700 transition-colors">{employee.name}</h3>
                                            <p className="text-sm text-gray-600">{employee.designation}</p>
                                        </div>
                                    </div>
                                    <Link href={`/hr/employees/view/${employee.id}`} aria-label={`Open ${employee.name}`} className="text-gray-600 hover:text-gray-900">
                                        <MoreVertical className="w-4 h-4" />
                                    </Link>
                                </div>

                                <div className="space-y-2">
                                    <div className="flex items-center gap-3 text-sm text-gray-700">
                                        <Briefcase className="w-4 h-4 text-gray-500" />
                                        {employee.department}
                                    </div>
                                    <div className="flex items-center gap-3 text-sm text-gray-700">
                                        <Mail className="w-4 h-4 text-gray-500" />
                                        {employee.email}
                                    </div>
                                    <div className="flex items-center gap-3 text-sm text-gray-700">
                                        <Phone className="w-4 h-4 text-gray-500" />
                                        {employee.phone}
                                    </div>
                                    <div className="flex items-center gap-3 text-sm text-gray-700">
                                        <MapPin className="w-4 h-4 text-gray-500" />
                                        {employee.location}
                                    </div>
                                    <div className="flex items-center gap-3 text-sm text-gray-700">
                                        <Calendar className="w-4 h-4 text-gray-500" />
                                        Joined: {dateText(employee.joiningDate)}
                                    </div>
                                </div>

                                <div className="mt-3 flex items-center justify-between pt-3 border-t border-gray-200">
                                    <span className={`px-1.5 py-0.5 rounded text-xs font-medium ${getStatusColor(employee.status)}`}>
                                        {employee.status}
                                    </span>
                                    <div className="text-xs text-gray-500 font-mono">
                                        {employee.employeeId}
                                    </div>
                                </div>
                            </div>
                        </div>
                    ))}
                </div>

                {!loading && !error && filteredEmployees.length === 0 && (
                    <div className="text-center py-3">
                        <UserX className="w-4 h-4 text-gray-600 mb-2" />
                        <p className="text-gray-600 text-base">No employees found</p>
                        <p className="text-gray-500 text-sm mt-2">Try adjusting your search or filters</p>
                    </div>
                )}
            </div>
        </div>
    );
}
