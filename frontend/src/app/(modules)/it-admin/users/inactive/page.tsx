'use client';

import { Button } from '@/components/ui/button';
import { dateText } from '@/lib/date-text';
import React, { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { Users, Search, Plus, Download, Filter, MoreVertical, UserX, Mail, RotateCcw, Eye } from 'lucide-react';
import { UserManagementService, UserStatus } from '@/services/user-management.service';
import { exportReport } from '@/lib/report-export';

interface InactiveUser {
  id: string;
  name: string;
  email: string;
  phone: string;
  department: string;
  role: string;
  deactivatedDate: string;
  deactivationReason: string;
  avatar: string;
}

export default function InactiveUsersPage() {
  const router = useRouter();
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedReason, setSelectedReason] = useState('all');
  const [inactiveUsers, setInactiveUsers] = useState<InactiveUser[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      setIsLoading(true);
      setLoadError(null);
      try {
        const raw = (await UserManagementService.getAllUsers({ status: UserStatus.INACTIVE })) as any[];
        const list = (Array.isArray(raw) ? raw : []).filter(
          (u: any) =>
            (u.status ?? '').toString().toLowerCase() === 'inactive' || u.isActive === false
        );
        const mapped: InactiveUser[] = list.map((u: any) => ({
          id: (u.id ?? '').toString(),
          name:
            (u.displayName ||
              [u.firstName, u.lastName].filter(Boolean).join(' ').trim() ||
              u.name ||
              '') as string,
          email: (u.email ?? '') as string,
          phone: (u.phone ?? '') as string,
          department: (u.department ?? '') as string,
          role: (u.roleName ?? u.role ?? '') as string,
          deactivatedDate: (u.updatedAt ?? u.deactivatedDate ?? '').toString(),
          deactivationReason: (u.deactivationReason ?? u.reason ?? '') as string,
          avatar: (u.avatar ?? '') as string,
        }));
        if (!cancelled) setInactiveUsers(mapped);
      } catch (err) {
        if (!cancelled) {
          setLoadError(err instanceof Error ? err.message : 'Failed to load users');
          setInactiveUsers([]);
        }
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    };
    load();
    return () => {
      cancelled = true;
    };
  }, []);

  const reasons = ['all', 'Left Organization', 'Maternity Leave', 'Medical Leave', 'Extended Leave'];

  const filteredUsers = inactiveUsers.filter(user => {
    const matchSearch = (user.name ?? '').toLowerCase().includes(searchTerm.toLowerCase()) ||
                       (user.email ?? '').toLowerCase().includes(searchTerm.toLowerCase());
    const matchReason = selectedReason === 'all' || user.deactivationReason === selectedReason;
    return matchSearch && matchReason;
  });

  return (
    <div className="p-3">
      <div className="w-full">
        {isLoading && (
          <div className="mb-2 flex items-center gap-2 rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-sm text-blue-700">
            <div className="h-4 w-4 animate-spin rounded-full border-2 border-blue-300 border-t-blue-600" />
            Loading users…
          </div>
        )}
        {loadError && !isLoading && (
          <div className="mb-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
            {loadError}
          </div>
        )}
        {actionError && (
          <div className="mb-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
            {actionError}
          </div>
        )}
        {/* Header */}
        <div className="flex items-center justify-between mb-2">
          <div>
            <h1 className="text-xl font-semibold text-slate-900 flex items-center gap-3">
              Inactive Users
            </h1>
            <p className="text-slate-600 mt-2">{filteredUsers.length} inactive users in system</p>
          </div>
          <Button
            variant="outline"
            onClick={() => exportReport('Inactive Users', filteredUsers.map(({ avatar: _a, ...u }) => u))}
          >
            <Download />
            Export Report
          </Button>
        </div>

        {/* Search & Filters */}
        <div className="bg-white rounded-lg border border-slate-200 p-3 mb-3">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
            {/* Search */}
            <div className="relative">
              <Search className="absolute left-3 top-3 w-4 h-4 text-slate-400" />
              <input
                type="text"
                placeholder="Search by name or email..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="h-8 w-full pl-8 rounded border border-gray-300 px-2 text-sm"
              />
            </div>

            {/* Reason Filter */}
            <select
              value={selectedReason}
              onChange={(e) => setSelectedReason(e.target.value)}
              className="h-8 rounded border border-gray-300 px-2 text-sm"
            >
              {reasons.map(reason => (
                <option key={reason} value={reason}>
                  {reason === 'all' ? 'All Reasons' : reason}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Users List */}
        <div className="space-y-2">
          {filteredUsers.map(user => (
            <div key={user.id} className="bg-white rounded-lg border border-slate-200 p-3 transition">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3 flex-1">
                  <div className="text-xl">{user.avatar}</div>
                  <div className="flex-1">
                    <h3 className="text-sm font-semibold text-slate-900">{user.name}</h3>
                    <p className="text-slate-600">{user.email} • {user.phone}</p>
                    <div className="flex gap-2 mt-2">
                      <span className="text-sm text-slate-600"><span className="font-medium">Department:</span> {user.department}</span>
                      <span className="text-sm text-slate-600"><span className="font-medium">Role:</span> {user.role}</span>
                      <span className="text-sm text-slate-600"><span className="font-medium">Deactivated:</span> {dateText(user.deactivatedDate, 'en-IN')}</span>
                    </div>
                  </div>
                  <div className="text-center">
                    <div className="px-3 py-1 bg-red-50 rounded-lg border border-red-200 mb-2">
                      <p className="text-sm font-medium text-red-700">{user.deactivationReason}</p>
                    </div>
                  </div>
                </div>

                <div className="flex gap-2">
                  <Button
                    variant="outline" 
                    onClick={() => router.push(`/it-admin/users/${user.id}`)}
                  >
                    <Eye />
                    View
                  </Button>
                  <Button
                    variant="outline"
                    disabled={busyId === user.id}
                    onClick={async () => {
                      setBusyId(user.id);
                      setActionError(null);
                      try {
                        await UserManagementService.activateUser(user.id);
                        setInactiveUsers((list) => list.filter((u) => u.id !== user.id));
                      } catch (e) {
                        setActionError(e instanceof Error ? e.message : 'Could not reactivate the user');
                      } finally {
                        setBusyId(null);
                      }
                    }}
                  >
                    <RotateCcw />
                    Reactivate
                  </Button>
                </div>
              </div>
            </div>
          ))}
        </div>

        {filteredUsers.length === 0 && (
          <div className="text-center py-6 bg-white rounded-lg border border-slate-200">
            <UserX className="w-5 h-5 text-slate-400 mb-2" />
            <p className="text-slate-600">No inactive users found matching your filters</p>
          </div>
        )}
      </div>
    </div>
  );
}
