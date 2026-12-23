'use client';

import { DataGrid } from '@/components/data-grid';
import { Button } from '@/components/ui/button';
import { dateTimeText, percentText } from '@/lib/date-text';
import { useState, useEffect, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { Search, Download, Eye, Edit, UserCheck, UserX, RefreshCw } from 'lucide-react';
import { UserManagementService, User as ServiceUser } from '@/services/user-management.service';
import { ItAdminService } from '@/services/it-admin.service';
import { exportToCsv } from '@/lib/export';

interface User {
  id: string;
  displayName: string;
  email: string;
  roleName: string;
  department: string;
  phone?: string;
  lastLogin?: Date;
  accountCreated: string;
  status: 'active' | 'inactive' | 'locked' | 'pending' | 'suspended';
  passwordChangedAt?: Date;
}

export default function UsersPage() {
  const router = useRouter();
  const [users, setUsers] = useState<User[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [roleFilter, setRoleFilter] = useState('all');
  const [actionId, setActionId] = useState<string | null>(null);
  const [banner, setBanner] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const fetchUsers = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const fetchedUsers = await UserManagementService.getAllUsers();

      // Transform service users to page format
      const transformedUsers: User[] = fetchedUsers.map((user: ServiceUser) => ({
        id: user.id,
        displayName: user.displayName || [(user as any).firstName, (user as any).lastName].filter(Boolean).join(' ') || (user as any).username || user.email,
        email: user.email,
        roleName: user.roleName,
        department: user.department,
        phone: user.phone,
        lastLogin: user.lastLogin,
        accountCreated: new Date(user.createdAt).toISOString().split('T')[0],
        // API values are 'Active', 'Inactive', 'Locked', 'Pending Activation', 'Suspended'.
        status: (String(user.status ?? '').toLowerCase().split(' ')[0] || 'inactive') as 'active' | 'inactive' | 'locked' | 'pending' | 'suspended',
        passwordChangedAt: user.passwordChangedAt,
      }));

      setUsers(transformedUsers);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load users');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchUsers();
  }, [fetchUsers]);

  const filteredUsers = users.filter(user => {
    const matchesSearch =
      (user.displayName ?? '').toLowerCase().includes(searchTerm.toLowerCase()) ||
      (user.email ?? '').toLowerCase().includes(searchTerm.toLowerCase()) ||
      (user.id ?? '').toLowerCase().includes(searchTerm.toLowerCase());

    const matchesStatus = statusFilter === 'all' || user.status === statusFilter;
    const matchesRole = roleFilter === 'all' || user.roleName === roleFilter;

    return matchesSearch && matchesStatus && matchesRole;
  });


  const totalUsers = users.length;
  const activeUsers = users.filter(u => u.status === 'active').length;
  const inactiveUsers = users.filter(u => u.status === 'inactive').length;
  const lockedAccounts = users.filter(u => u.status === 'locked').length;

  const getStatusBadgeClass = (status: string) => {
    switch (status) {
      case 'active':
        return 'bg-green-100 text-green-800 border-green-300';
      case 'inactive':
        return 'bg-gray-100 text-gray-800 border-gray-300';
      case 'locked':
        return 'bg-red-100 text-red-800 border-red-300';
      case 'pending':
        return 'bg-yellow-100 text-yellow-800 border-yellow-300';
      default:
        return 'bg-gray-100 text-gray-800 border-gray-300';
    }
  };

  const handleExport = () => {
    exportToCsv('users', filteredUsers as unknown as Record<string, unknown>[]);
  };

  const handleView = (userId: string) => {
    router.push(`/it-admin/users/${userId}`);
  };

  const handleEdit = (userId: string) => {
    router.push(`/it-admin/users/${userId}/edit`);
  };

  const handleDeactivate = async (userId: string) => {
    if (!confirm('Deactivate this user account?')) return;
    setActionId(userId);
    setBanner(null);
    try {
      await ItAdminService.deactivateUser(userId);
      setBanner({ type: 'success', text: 'User deactivated.' });
      await fetchUsers();
    } catch (err) {
      setBanner({ type: 'error', text: err instanceof Error ? err.message : 'Failed to deactivate user' });
    } finally {
      setActionId(null);
    }
  };

  const handleActivate = async (userId: string) => {
    setActionId(userId);
    setBanner(null);
    try {
      await ItAdminService.activateUser(userId);
      setBanner({ type: 'success', text: 'User activated.' });
      await fetchUsers();
    } catch (err) {
      setBanner({ type: 'error', text: err instanceof Error ? err.message : 'Failed to activate user' });
    } finally {
      setActionId(null);
    }
  };

  if (loading) {
    return (
      <div className="p-3 flex items-center justify-center min-h-screen">
        <RefreshCw className="h-5 w-5 text-blue-500 animate-spin" />
      </div>
    );
  }

  if (error) {
    return (
      <div className="p-3">
        <div className="bg-red-50 border border-red-200 text-red-700 px-3 py-2 rounded-lg">
          <p className="font-medium">Error loading users</p>
          <p className="text-sm">{error}</p>
        </div>
      </div>
    );
  }

  return (
    <div className="p-3 space-y-2">
      {/* Header */}
      <div className="flex justify-between items-center">
        <div>
          <h1 className="text-xl font-semibold text-gray-900">User Management</h1>
          <p className="text-gray-600 mt-1">Manage system users and access control</p>
        </div>
      </div>

      {banner && (
        <div
          className={`rounded-lg border px-3 py-2 text-sm ${
            banner.type === 'success'
              ? 'border-green-200 bg-green-50 text-green-700'
              : 'border-red-200 bg-red-50 text-red-700'
          }`}
        >
          {banner.text}
        </div>
      )}

      {/* Stats Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-2">
        <div className="bg-primary-600 rounded-lg p-3 text-white">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-blue-100 text-sm font-medium">Total Users</p>
              <p className="text-xl font-semibold mt-2">{totalUsers}</p>
              <p className="text-blue-100 text-xs mt-2">All registered users</p>
            </div>
            <div className="bg-white/20 rounded-full p-3">
              <svg className="w-8 h-8" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4.354a4 4 0 110 5.292M15 21H3v-1a6 6 0 0112 0v1zm0 0h6v-1a6 6 0 00-9-5.197M13 7a4 4 0 11-8 0 4 4 0 018 0z" />
              </svg>
            </div>
          </div>
        </div>

        <div className="bg-green-600 rounded-lg p-3 text-white">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-green-100 text-sm font-medium">Active Users</p>
              <p className="text-xl font-semibold mt-2">{activeUsers}</p>
              <p className="text-green-100 text-xs mt-2">{percentText(activeUsers, totalUsers, 1)}% of total</p>
            </div>
            <div className="bg-white/20 rounded-full p-3">
              <svg className="w-8 h-8" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
            </div>
          </div>
        </div>

        <div className="bg-gray-600 rounded-lg p-3 text-white">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-gray-100 text-sm font-medium">Inactive</p>
              <p className="text-xl font-semibold mt-2">{inactiveUsers}</p>
              <p className="text-gray-100 text-xs mt-2">Temporarily disabled</p>
            </div>
            <div className="bg-white/20 rounded-full p-3">
              <svg className="w-8 h-8" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M18.364 18.364A9 9 0 005.636 5.636m12.728 12.728A9 9 0 015.636 5.636m12.728 12.728L5.636 5.636" />
              </svg>
            </div>
          </div>
        </div>

        <div className="bg-red-600 rounded-lg p-3 text-white">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-red-100 text-sm font-medium">Locked Accounts</p>
              <p className="text-xl font-semibold mt-2">{lockedAccounts}</p>
              <p className="text-red-100 text-xs mt-2">Security locked</p>
            </div>
            <div className="bg-white/20 rounded-full p-3">
              <svg className="w-8 h-8" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
              </svg>
            </div>
          </div>
        </div>
      </div>

      {/* Filters and Search */}
      <div className="bg-white rounded-lg p-3">
        <div className="flex flex-col lg:flex-row gap-2">
          <div className="flex-1 relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 w-4 h-4" />
            <input
              type="text"
              placeholder="Search by User ID, Username, Name, or Email..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="h-8 w-full pl-8 rounded border border-gray-300 px-2 text-sm"
            />
          </div>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="h-8 rounded border border-gray-300 px-2 text-sm"
          >
            <option value="all">All Status</option>
            <option value="active">Active</option>
            <option value="inactive">Inactive</option>
            <option value="locked">Locked</option>
            <option value="pending">Pending</option>
          </select>

          <select
            value={roleFilter}
            onChange={(e) => setRoleFilter(e.target.value)}
            className="h-8 rounded border border-gray-300 px-2 text-sm"
          >
            <option value="all">All Roles</option>
            <option value="Admin">Admin</option>
            <option value="Manager">Manager</option>
            <option value="Supervisor">Supervisor</option>
            <option value="User">User</option>
            <option value="Viewer">Viewer</option>
          </select>

          <Button
            onClick={handleExport}
          >
            <Download />
            Export Report
          </Button>
        </div>
      </div>

      {/* Users Table */}
    </div>
  );
}
