'use client';

import { DataGrid } from '@/components/data-grid';
import { Button } from '@/components/ui/button';
import { dateTimeText } from '@/lib/date-text';
import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { Download, Users } from 'lucide-react';
import { exportToCsv } from '@/lib/export';
import { ItAdminService, LicenceDto, SeatHolderDto } from '@/services/it-admin.service';
import { seatText } from '@/components/it-admin/licence';

const DORMANT_DAYS = 60;

export default function SeatHoldersPage() {
  const [licence, setLicence] = useState<LicenceDto | null>(null);
  const [users, setUsers] = useState<SeatHolderDto[]>([]);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const [l, u] = await Promise.all([ItAdminService.getLicence(), ItAdminService.getSeatHolders()]);
      setLicence(l);
      setUsers(u);
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not load seats');
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const dormantBefore = Date.now() - DORMANT_DAYS * 86_400_000;
  const dormant = users.filter((u) => !u.lastLoginAt || new Date(u.lastLoginAt).getTime() < dormantBefore);

  return (
    <div className="p-3 max-w-[1200px] space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div>
            <h1 className="text-xl font-semibold text-gray-900">User Seats</h1>
            <p className="text-sm text-gray-600">
              Every user who can sign in (active, waiting for activation or temporarily locked) holds a seat.
              Deactivate users under{' '}
              <Link href="/it-admin/users" className="text-blue-600 hover:underline">
                Users
              </Link>{' '}
              to free seats.
            </p>
          </div>
        </div>
        <Button
          variant="outline"
          onClick={() =>
            exportToCsv(
              'seat-holders',
              users.map((u) => ({ username: u.username, name: u.fullName, email: u.email, status: u.status, lastSignIn: u.lastLoginAt ?? '' })),
            )
          }
          disabled={!users.length}
        >
          <Download /> Export CSV
        </Button>
      </div>

      {error && <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{error}</div>}

      {licence && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
          <div className="bg-white rounded-lg border border-gray-200 p-3">
            <div className="text-xs text-gray-600">Seats</div>
            <div className="text-xl font-semibold text-gray-900">{seatText(licence.seatsUsed, licence.seatLimit)}</div>
          </div>
          <div className="bg-white rounded-lg border border-gray-200 p-3">
            <div className="text-xs text-gray-600">Free seats</div>
            <div className="text-xl font-semibold text-gray-900">
              {licence.seatLimit == null ? 'Unlimited' : Math.max(0, licence.seatLimit - licence.seatsUsed)}
            </div>
          </div>
          <div className="bg-white rounded-lg border border-gray-200 p-3">
            <div className="text-xs text-gray-600">Not signed in for {DORMANT_DAYS} days</div>
            <div className="text-xl font-semibold text-gray-900">{dormant.length}</div>
          </div>
        </div>
      )}

      <div className="bg-white rounded-lg border border-gray-200 p-3 overflow-x-auto">
        <DataGrid>
          <thead>
            <tr className="text-gray-500">
              <th className="pr-3">User</th>
              <th className="pr-3">Email</th>
              <th className="pr-3">Status</th>
              <th className="pr-3">Last sign-in</th>
            </tr>
          </thead>
          <tbody>
            {users.map((u) => {
              const idle = !u.lastLoginAt || new Date(u.lastLoginAt).getTime() < dormantBefore;
              return (
                <tr key={u.id}>
                  <td className="pr-3">
                    <div className="font-medium text-gray-900">{u.fullName || u.username}</div>
                    <div className="text-xs text-gray-500">{u.username}</div>
                  </td>
                  <td className="pr-3">{u.email}</td>
                  <td className="pr-3">{u.status}</td>
                  <td className="pr-3">
                    {u.lastLoginAt ? dateTimeText(u.lastLoginAt) : 'Never'}
                    {idle && <span className="ml-2 text-xs text-orange-700">dormant</span>}
                  </td>
                </tr>
              );
            })}
            {!users.length && (
              <tr>
                <td colSpan={4} className="text-center text-gray-500">
                  No users hold a seat.
                </td>
              </tr>
            )}
          </tbody>
        </DataGrid>
      </div>
    </div>
  );
}
