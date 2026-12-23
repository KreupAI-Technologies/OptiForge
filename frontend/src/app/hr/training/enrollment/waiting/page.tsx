'use client';

import { DataGrid } from '@/components/data-grid';
import { Button } from '@/components/ui/button';
import { useState, useEffect } from 'react';
import { TrainingDevelopmentService } from '@/services/training-development.service';
import { Mail, AlertCircle, ArrowUpCircle } from 'lucide-react';

interface WaitlistEntry {
  id: string;
  name: string;
  program: string;
  dateAdded: string;
  priority: 'High' | 'Normal' | 'Low';
  position: number;
}

export default function WaitingListPage() {
  const [waitlist, setWaitlist] = useState<WaitlistEntry[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [actionId, setActionId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [actionSuccess, setActionSuccess] = useState<string | null>(null);

  const load = async () => {
    setIsLoading(true);
    setLoadError(null);
    try {
      const [rows, programs] = await Promise.all([
        TrainingDevelopmentService.getWaitlist(''),
        TrainingDevelopmentService.getTrainingPrograms().then((r: any) => (Array.isArray(r) ? r : (r?.data ?? [])) as any[]).catch(() => [] as any[]),
      ]);
      const mapped: WaitlistEntry[] = (Array.isArray(rows) ? rows : []).map((r: any) => ({
        id: String(r.id ?? ''),
        name: r.employeeName ?? '',
        program: programs.find((p) => p.id === r.programId)?.title ?? '',
        dateAdded: (r.createdAt ?? '').toString().split('T')[0] ?? '',
        priority: 'Normal',
        position: Number(r.position ?? 0),
      }));
      setWaitlist(mapped);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Failed to load data');
      setWaitlist([]);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handlePromote = async (id: string, name: string) => {
    if (!confirm(`Promote ${name} to enrolled status?`)) return;
    setActionId(id);
    setActionError(null);
    setActionSuccess(null);
    try {
      await TrainingDevelopmentService.updateWaitlistEntry(id, { status: 'enrolled' });
      setActionSuccess(`${name} has been promoted to the main list.`);
      await load();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : `Failed to promote ${name}.`);
    } finally {
      setActionId(null);
    }
  };

  const handleNotify = async (id: string, name: string) => {
    setActionId(id);
    setActionError(null);
    setActionSuccess(null);
    try {
      await TrainingDevelopmentService.notifyWaitlist(id);
      setActionSuccess(`${name} has been notified.`);
      await load();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : `Failed to notify ${name}.`);
    } finally {
      setActionId(null);
    }
  };

  return (
    <div className="p-3 space-y-2">
      <div className="flex justify-between items-start">
        <div>
          <h1 className="text-xl font-semibold text-gray-900 flex items-center gap-2">
            Waiting List
          </h1>
          <p className="text-gray-500 mt-1">Manage employees waiting for training spots.</p>
        </div>
      </div>

      {loadError && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700 flex items-center gap-2">
          <AlertCircle className="h-4 w-4" />{loadError}
        </div>
      )}
      {actionError && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{actionError}</div>
      )}
      {actionSuccess && (
        <div className="rounded-lg border border-green-200 bg-green-50 px-3 py-2 text-sm text-green-700">{actionSuccess}</div>
      )}

      <div className="bg-white rounded-lg border border-gray-200 overflow-hidden">
        <div className="overflow-x-auto">
          <DataGrid>
            <thead>
              <tr className="text-gray-500 bg-gray-50/50">
                <th className="pl-6">Position</th>
                <th>Employee</th>
                <th>Program</th>
                <th>Date Added</th>
                <th>Priority</th>
                <th className="text-right pr-6">Actions</th>
              </tr>
            </thead>
            <tbody>
              {waitlist.length === 0 ? (
                <tr>
                  <td colSpan={6} className="text-center text-gray-500">No employees on the waiting list.</td>
                </tr>
              ) : (
                waitlist.map((entry) => (
                  <tr key={entry.id}>
                    <td className="pl-6">
                      <span className="flex items-center justify-center w-8 h-8 rounded-full bg-gray-100 font-semibold text-gray-600">
                        {entry.position}
                      </span>
                    </td>
                    <td className="font-medium text-gray-900">{entry.name}</td>
                    <td className="text-gray-600">{entry.program}</td>
                    <td className="text-gray-500">{entry.dateAdded}</td>
                    <td>
                      <span className={`px-1.5 py-0.5 rounded text-xs font-medium ${entry.priority === 'High' ? 'bg-red-100 text-red-700' :
                          entry.priority === 'Normal' ? 'bg-blue-100 text-blue-700' :
                            'bg-gray-100 text-gray-700'
                        }`}>
                        {entry.priority}
                      </span>
                    </td>
                    <td className="pr-6 text-right">
                      <div className="flex items-center justify-end gap-2">
                        <Button
                          variant="ghost"
                          size="icon"
                          onClick={() => handleNotify(entry.id, entry.name)}
                          disabled={actionId === entry.id}
                          className="h-7 w-7"
                          title="Notify Employee"
                        >
                          <Mail />
                        </Button>
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => handlePromote(entry.id, entry.name)}
                          disabled={actionId === entry.id}
                        >
                          <ArrowUpCircle />
                          {actionId === entry.id ? 'Promoting…' : 'Promote'}
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </DataGrid>
        </div>
      </div>
    </div>
  );
}
