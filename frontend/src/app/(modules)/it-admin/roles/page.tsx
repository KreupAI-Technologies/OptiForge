'use client';

import { DataGrid } from '@/components/data-grid';
import { Button } from '@/components/ui/button';
import { percentText } from '@/lib/date-text';
import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { Search, Download, Eye, Edit, Copy, CheckCircle, XCircle, AlertCircle, RefreshCw } from 'lucide-react';
import { exportToCsv } from '@/lib/export';
import { RoleService, Role as ServiceRole } from '@/services/role.service';

interface Role {
  id: string;
  roleName: string;
  roleType: 'system' | 'custom';
  usersCount: number;
  permissionsCount: number;
  description: string;
  createdDate: string;
  createdBy: string;
  lastModified: string;
  status: 'active' | 'inactive';
}

export default function RolesPage() {
  const router = useRouter();
  const [roles, setRoles] = useState<Role[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [roleTypeFilter, setRoleTypeFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [toast, setToast] = useState<{ message: string; type: 'success' | 'error' | 'info' } | null>(null);

  const fetchRoles = async () => {
    setLoading(true);
    setError(null);
    try {
      const fetchedRoles = await RoleService.getAllRoles();

      // Transform service roles to page format
      const transformedRoles: Role[] = fetchedRoles.map((role: ServiceRole) => ({
        id: role.id,
        roleName: role.name,
        roleType: role.isSystemRole ? 'system' as const : 'custom' as const,
        usersCount: role.userCount || 0,
        permissionsCount: role.permissions?.length || 0,
        description: role.description,
        createdDate: new Date(role.createdAt).toISOString().split('T')[0],
        createdBy: role.createdBy || 'System',
        lastModified: new Date(role.updatedAt).toISOString().split('T')[0],
        status: (String(role.status ?? '').toLowerCase() === 'active' ? 'active' : 'inactive') as 'active' | 'inactive',
      }));

      setRoles(transformedRoles);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load roles');
      console.error('Error fetching roles:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchRoles();
  }, []);

  useEffect(() => {
    if (toast) {
      const timer = setTimeout(() => setToast(null), 3000);
      return () => clearTimeout(timer);
    }
  }, [toast]);

  const showToast = (message: string, type: 'success' | 'error' | 'info') => {
    setToast({ message, type });
  };

  const handleExport = () => {
    exportToCsv('roles', filteredRoles as unknown as Record<string, unknown>[]);
  };

  const handleView = (roleId: string) => {
    router.push(`/it-admin/roles/create?roleId=${encodeURIComponent(roleId)}&mode=view`);
  };

  const handleEdit = (roleId: string) => {
    router.push(`/it-admin/roles/create?roleId=${encodeURIComponent(roleId)}&mode=edit`);
  };

  const handleDuplicate = async (roleId: string) => {
    try {
      const source = await RoleService.getRoleById(roleId);
      await RoleService.createRole({
        code: `${source.code}_COPY_${Date.now().toString().slice(-4)}`,
        name: `${source.name} (Copy)`,
        description: source.description,
        level: source.level,
        permissionIds: (source.permissions || []).map((p) => p.id),
      });
      showToast(`Role duplicated from ${source.name}`, 'success');
      await fetchRoles();
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'Failed to duplicate role',
        'error',
      );
    }
  };

  const filteredRoles = roles.filter(role => {
    const matchesSearch =
      (role.roleName ?? '').toLowerCase().includes(searchTerm.toLowerCase()) ||
      (role.id ?? '').toLowerCase().includes(searchTerm.toLowerCase()) ||
      (role.description ?? '').toLowerCase().includes(searchTerm.toLowerCase());

    const matchesRoleType = roleTypeFilter === 'all' || role.roleType === roleTypeFilter;
    const matchesStatus = statusFilter === 'all' || role.status === statusFilter;

    return matchesSearch && matchesRoleType && matchesStatus;
  });


  const totalRoles = roles.length;
  const activeRoles = roles.filter(r => r.status === 'active').length;
  const customRoles = roles.filter(r => r.roleType === 'custom').length;
  const avgPermissions = roles.length > 0 ? Math.round(roles.reduce((sum, r) => sum + (Number(r.permissionsCount) || 0), 0) / (roles.length || 1)) : 0;

  const getStatusBadgeClass = (status: string) => {
    switch (status) {
      case 'active':
        return 'bg-green-100 text-green-800 border-green-300';
      case 'inactive':
        return 'bg-gray-100 text-gray-800 border-gray-300';
      default:
        return 'bg-gray-100 text-gray-800 border-gray-300';
    }
  };

  const getRoleTypeBadgeClass = (roleType: string) => {
    switch (roleType) {
      case 'system':
        return 'bg-blue-100 text-blue-800 border-blue-300';
      case 'custom':
        return 'bg-purple-100 text-purple-800 border-purple-300';
      default:
        return 'bg-gray-100 text-gray-800 border-gray-300';
    }
  };

  if (loading) {
    return (
      <div className="h-screen flex items-center justify-center bg-white border border-gray-200">
        <RefreshCw className="h-5 w-5 text-teal-500 animate-spin" />
      </div>
    );
  }

  if (error) {
    return (
      <div className="p-3 bg-gray-50 min-h-screen">
        <div className="bg-red-50 border border-red-200 text-red-700 px-3 py-2 rounded-lg">
          <p className="font-medium">Error loading roles</p>
          <p className="text-sm">{error}</p>
        </div>
      </div>
    );
  }

  return (
    <div className="h-screen flex flex-col overflow-hidden bg-white border border-gray-200">
      {/* Toast Notification */}
      {toast && (
        <div className="fixed top-4 right-4 z-50 flex items-center gap-2 bg-white px-3 py-2 rounded-lg shadow-xl border border-gray-200">
          {toast.type === 'success' && <CheckCircle className="h-4 w-4 text-green-500" />}
          {toast.type === 'error' && <XCircle className="h-4 w-4 text-red-500" />}
          {toast.type === 'info' && <AlertCircle className="h-4 w-4 text-blue-500" />}
          <span className="text-sm font-medium text-gray-900">{toast.message}</span>
        </div>
      )}

      {/* Header Section */}
      <div className="flex-none p-3 pb-3 space-y-2">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-2">
          <div>
            <h1 className="text-xl font-semibold text-gray-900">Role Management</h1>
            <p className="text-gray-600 mt-1">Manage user roles and permissions</p>
          </div>
          <div className="flex gap-3">
            <Button
              variant="outline" 
              onClick={handleExport}
            >
              <Download />
              Export
            </Button>
            <Button
              onClick={() => router.push('/it-admin/roles/create')}
            >
              <span>Add Role</span>
            </Button>
          </div>
        </div>

        {/* Stats Cards */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-2">
        <div className="rounded-lg text-gray-600 px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-gray-600 text-sm font-medium">Total Roles</p>
              <p className="text-xl font-semibold text-gray-900 mt-2">{totalRoles}</p>
              <p className="text-gray-600 text-xs mt-2">All defined roles</p>
            </div>
            <div className="bg-gray-100 rounded-full p-3">
              <svg className="w-8 h-8 text-gray-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z" />
              </svg>
            </div>
          </div>
        </div>

        <div className="rounded-lg text-gray-600 px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-gray-600 text-sm font-medium">Active Roles</p>
              <p className="text-xl font-semibold text-gray-900 mt-2">{activeRoles}</p>
              <p className="text-gray-600 text-xs mt-2">{percentText(activeRoles, totalRoles, 1)}% of total</p>
            </div>
            <div className="bg-gray-100 rounded-full p-3">
              <svg className="w-8 h-8 text-gray-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
            </div>
          </div>
        </div>

        <div className="rounded-lg text-gray-600 px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-gray-600 text-sm font-medium">Custom Roles</p>
              <p className="text-xl font-semibold text-gray-900 mt-2">{customRoles}</p>
              <p className="text-gray-600 text-xs mt-2">User-defined roles</p>
            </div>
            <div className="bg-gray-100 rounded-full p-3">
              <svg className="w-8 h-8 text-gray-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 6V4m0 2a2 2 0 100 4m0-4a2 2 0 110 4m-6 8a2 2 0 100-4m0 4a2 2 0 110-4m0 4v2m0-6V4m6 6v10m6-2a2 2 0 100-4m0 4a2 2 0 110-4m0 4v2m0-6V4" />
              </svg>
            </div>
          </div>
        </div>

        <div className="rounded-lg text-gray-600 px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-gray-600 text-sm font-medium">Avg Permissions</p>
              <p className="text-xl font-semibold text-gray-900 mt-2">{avgPermissions}</p>
              <p className="text-gray-600 text-xs mt-2">Per role average</p>
            </div>
            <div className="bg-gray-100 rounded-full p-3">
              <svg className="w-8 h-8 text-gray-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
              </svg>
            </div>
          </div>
        </div>
      </div>
      </div>

      {/* Scrollable Content Area */}
      <div className="flex-1 overflow-hidden px-3">
        <div className="h-full flex flex-col bg-white rounded-lg border border-gray-200 overflow-hidden">
          {/* Filters Section */}
          <div className="flex-none p-3 border-b border-gray-200">
            <div className="flex flex-col lg:flex-row gap-2">
              <div className="flex-1 relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 w-4 h-4" />
                <input
                  type="text"
                  placeholder="Search by Role ID, Name, or Description..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="h-8 w-full pl-8 rounded border border-gray-300 px-2 text-sm"
                />
              </div>

              <select
                value={roleTypeFilter}
                onChange={(e) => setRoleTypeFilter(e.target.value)}
                className="h-8 rounded border border-gray-300 px-2 text-sm"
              >
                <option value="all">All Types</option>
                <option value="system">System</option>
                <option value="custom">Custom</option>
              </select>

              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="h-8 rounded border border-gray-300 px-2 text-sm"
              >
                <option value="all">All Status</option>
                <option value="active">Active</option>
                <option value="inactive">Inactive</option>
              </select>
            </div>
          </div>

          {/* DataTable - Scrollable */}
      </div>
    </div>
    </div>
  );
}
