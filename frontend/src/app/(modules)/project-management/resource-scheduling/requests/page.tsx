'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowLeft, Check, X, Clock, User, Calendar, Briefcase, Plus, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Shell } from '@/components/sales/DialogShell';
import {
  apiError,
  pmPlanningService,
  ProjectOption,
  ResourceRequest,
} from '@/services/pm-planning.service';

const STATUSES = ['pending', 'approved', 'rejected', ''] as const;
const label = (s: string) => (s ? s[0].toUpperCase() + s.slice(1) : 'All');
const days = (a?: string | null, b?: string | null) => {
  if (!a || !b) return '—';
  const n = Math.round((new Date(b).getTime() - new Date(a).getTime()) / 86_400_000) + 1;
  return Number.isFinite(n) ? `${n} day${n === 1 ? '' : 's'}` : '—';
};
const input = 'w-full px-3 py-2 border border-gray-300 rounded-lg text-sm';

export default function ResourceRequestsPage() {
  const router = useRouter();
  const [status, setStatus] = useState<string>('pending');
  const [requests, setRequests] = useState<ResourceRequest[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [projects, setProjects] = useState<ProjectOption[]>([]);
  const [people, setPeople] = useState<Array<{ id: string; name: string }>>([]);
  const [dialog, setDialog] = useState<null | { kind: 'new' } | { kind: 'approve' | 'reject'; request: ResourceRequest }>(null);
  const [form, setForm] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setIsLoading(true);
    setLoadError(null);
    try {
      setRequests(await pmPlanningService.listResourceRequests(status || undefined));
    } catch (e) {
      setLoadError(apiError(e, 'Failed to load'));
      setRequests([]);
    } finally {
      setIsLoading(false);
    }
  }, [status]);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    pmPlanningService.listProjects().then(setProjects).catch(() => setProjects([]));
    pmPlanningService.listPeople().then(setPeople);
  }, []);

  const open = (d: NonNullable<typeof dialog>) => {
    setFormError(null);
    setForm(
      d.kind === 'new'
        ? { quantity: '1', allocationPercentage: '100', priority: 'medium' }
        : d.kind === 'approve'
          ? { allocationPercentage: String(d.request.allocationPercentage ?? 100) }
          : {},
    );
    setDialog(d);
  };
  const set = (k: string) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) =>
    setForm((f) => ({ ...f, [k]: e.target.value }));

  const submit = async () => {
    if (!dialog) return;
    setBusy(true);
    setFormError(null);
    try {
      if (dialog.kind === 'new') {
        const project = projects.find((p) => p.id === form.projectId);
        await pmPlanningService.createResourceRequest({
          projectId: form.projectId || undefined,
          projectName: project?.name,
          resourceType: form.resourceType,
          role: form.role || undefined,
          skillsRequired: form.skillsRequired || undefined,
          quantity: Number(form.quantity || 1),
          startDate: form.startDate || undefined,
          endDate: form.endDate || undefined,
          allocationPercentage: Number(form.allocationPercentage || 100),
          priority: form.priority,
          justification: form.justification || undefined,
        });
        setStatus('pending');
      } else if (dialog.kind === 'approve') {
        const person = people.find((p) => p.name === form.resourceName);
        await pmPlanningService.approveResourceRequest(dialog.request.id, {
          resourceName: form.resourceName ?? '',
          resourceId: person?.id,
          allocationPercentage: Number(form.allocationPercentage || 100),
        });
      } else {
        await pmPlanningService.rejectResourceRequest(dialog.request.id, form.reason ?? '');
      }
      setDialog(null);
      await load();
    } catch (e) {
      setFormError(apiError(e));
    } finally {
      setBusy(false);
    }
  };

  const withdraw = async (r: ResourceRequest) => {
    if (!window.confirm('Withdraw this resource request?')) return;
    try {
      await pmPlanningService.withdrawResourceRequest(r.id);
      await load();
    } catch (e) {
      setLoadError(apiError(e));
    }
  };

  return (
    <div className="min-h-screen bg-gray-50 flex flex-col">
      <div className="bg-white border-b border-gray-200 sticky top-0 z-10">
        <div className=" px-3 py-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Button variant="ghost" size="sm" onClick={() => router.back()}>
                <ArrowLeft className="h-4 w-4 mr-2" />
                Back
              </Button>
              <div>
                <h1 className="text-xl font-bold text-gray-900">Resource Requests</h1>
                <p className="text-sm text-gray-500">Request resources; approving one assigns a person and creates the allocation</p>
              </div>
            </div>
            <Button className="bg-blue-600 hover:bg-blue-700" onClick={() => open({ kind: 'new' })}>
              <Plus className="h-4 w-4 mr-2" />
              New Request
            </Button>
          </div>
          <div className="flex gap-2 mt-4">
            {STATUSES.map((s) => (
              <Button key={s || 'all'} size="sm" variant={status === s ? 'default' : 'outline'} onClick={() => setStatus(s)}>
                {label(s)}
              </Button>
            ))}
          </div>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-3 sm:p-6 lg:p-8">
        <div className=" space-y-3">
          {isLoading && <div className="text-sm text-gray-500 py-4">Loading requests…</div>}
          {loadError && <div className="text-sm text-red-600 py-4">{loadError}</div>}
          {!isLoading && !loadError && requests.length === 0 && (
            <div className="text-sm text-gray-500 py-4">No {status || ''} resource requests.</div>
          )}
          <div className="space-y-2">
            {requests.map((request) => (
              <Card key={request.id} className="hover:shadow-md transition-shadow">
                <CardContent className="p-6">
                  <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                    <div className="flex items-start gap-2">
                      <div className="h-12 w-12 rounded-full bg-blue-100 flex items-center justify-center text-blue-600 font-bold text-lg">
                        {(request.requestedBy ?? '?').slice(0, 2).toUpperCase()}
                      </div>
                      <div>
                        <div className="flex items-center gap-2 flex-wrap">
                          <h3 className="text-lg font-semibold text-gray-900">
                            {request.resourceType || request.role}
                            {request.role && request.resourceType ? ` · ${request.role}` : ''}
                          </h3>
                          <Badge variant={request.priority === 'high' || request.priority === 'critical' ? 'destructive' : request.priority === 'medium' ? 'default' : 'secondary'}>
                            {label(request.priority)} Priority
                          </Badge>
                          <Badge
                            variant="outline"
                            className={
                              request.status === 'approved'
                                ? 'text-green-600 border-green-200 bg-green-50'
                                : request.status === 'rejected'
                                  ? 'text-red-600 border-red-200 bg-red-50'
                                  : 'text-amber-600 border-amber-200 bg-amber-50'
                            }
                          >
                            {label(request.status)}
                          </Badge>
                        </div>
                        <p className="text-sm text-gray-500 mt-1">
                          Requested by {request.requestedBy ?? '—'}
                          {request.skillsRequired ? ` • Skills: ${request.skillsRequired}` : ''}
                        </p>
                        {request.status === 'approved' && (
                          <p className="text-sm text-green-700 mt-1">
                            Assigned {request.resourceName} (approved by {request.approvedBy})
                          </p>
                        )}
                        {request.status === 'rejected' && (
                          <p className="text-sm text-red-700 mt-1">
                            Rejected by {request.rejectedBy}: {request.rejectionReason}
                          </p>
                        )}
                        <div className="flex flex-wrap items-center gap-2 mt-3 text-sm text-gray-600">
                          <div className="flex items-center gap-1">
                            <Briefcase className="h-4 w-4 text-gray-400" />
                            {request.projectName || 'No project'}
                          </div>
                          <div className="flex items-center gap-1">
                            <Calendar className="h-4 w-4 text-gray-400" />
                            Starts {request.startDate || '—'}
                          </div>
                          <div className="flex items-center gap-1">
                            <Clock className="h-4 w-4 text-gray-400" />
                            Duration: {days(request.startDate, request.endDate)} at {request.allocationPercentage}%
                          </div>
                          <div className="flex items-center gap-1">
                            <User className="h-4 w-4 text-gray-400" />
                            Qty: {request.quantity}
                          </div>
                        </div>
                      </div>
                    </div>

                    {request.status === 'pending' && (
                      <div className="flex items-center gap-3 w-full lg:w-auto pt-4 lg:pt-0 border-t lg:border-t-0 border-gray-100">
                        <Button variant="ghost" size="sm" onClick={() => withdraw(request)} title="Withdraw request">
                          <Trash2 className="h-4 w-4" />
                        </Button>
                        <Button
                          variant="outline"
                          className="flex-1 lg:flex-none text-red-600 hover:text-red-700 hover:bg-red-50 border-red-200"
                          onClick={() => open({ kind: 'reject', request })}
                        >
                          <X className="h-4 w-4 mr-2" />
                          Reject
                        </Button>
                        <Button className="flex-1 lg:flex-none bg-green-600 hover:bg-green-700" onClick={() => open({ kind: 'approve', request })}>
                          <Check className="h-4 w-4 mr-2" />
                          Approve
                        </Button>
                      </div>
                    )}
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        </div>
      </div>

      {dialog?.kind === 'new' && (
        <Shell title="New Resource Request" onClose={() => setDialog(null)} onSubmit={submit} submitLabel="Submit Request" busy={busy} error={formError} wide>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <label className="text-sm">
              Project
              <select className={input} value={form.projectId ?? ''} onChange={set('projectId')}>
                <option value="">— none —</option>
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.projectCode ? `${p.projectCode} · ` : ''}
                    {p.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="text-sm">
              Resource type *
              <input className={input} required value={form.resourceType ?? ''} onChange={set('resourceType')} placeholder="e.g. Installer, Welder, Designer" />
            </label>
            <label className="text-sm">
              Role
              <input className={input} value={form.role ?? ''} onChange={set('role')} placeholder="e.g. Installation Lead" />
            </label>
            <label className="text-sm">
              Skills required
              <input className={input} value={form.skillsRequired ?? ''} onChange={set('skillsRequired')} />
            </label>
            <label className="text-sm">
              Start date
              <input type="date" className={input} value={form.startDate ?? ''} onChange={set('startDate')} />
            </label>
            <label className="text-sm">
              End date
              <input type="date" className={input} value={form.endDate ?? ''} onChange={set('endDate')} />
            </label>
            <label className="text-sm">
              Quantity
              <input type="number" min={1} className={input} value={form.quantity ?? '1'} onChange={set('quantity')} />
            </label>
            <label className="text-sm">
              Allocation %
              <input type="number" min={1} max={100} className={input} value={form.allocationPercentage ?? '100'} onChange={set('allocationPercentage')} />
            </label>
            <label className="text-sm">
              Priority
              <select className={input} value={form.priority ?? 'medium'} onChange={set('priority')}>
                {['low', 'medium', 'high', 'critical'].map((p) => (
                  <option key={p} value={p}>
                    {label(p)}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <label className="text-sm block">
            Justification
            <textarea className={input} rows={3} value={form.justification ?? ''} onChange={set('justification')} />
          </label>
        </Shell>
      )}

      {dialog?.kind === 'approve' && (
        <Shell
          title="Approve Request"
          subtitle={`${dialog.request.resourceType ?? dialog.request.role} for ${dialog.request.projectName ?? 'no project'}`}
          onClose={() => setDialog(null)}
          onSubmit={submit}
          submitLabel="Approve and Allocate"
          busy={busy}
          error={formError}
        >
          <label className="text-sm block">
            Assign person *
            <input className={input} required list="pm-people" value={form.resourceName ?? ''} onChange={set('resourceName')} />
            <datalist id="pm-people">
              {people.map((p) => (
                <option key={p.id} value={p.name} />
              ))}
            </datalist>
          </label>
          <label className="text-sm block">
            Allocation %
            <input type="number" min={1} max={100} className={input} value={form.allocationPercentage ?? '100'} onChange={set('allocationPercentage')} />
          </label>
          <p className="text-xs text-gray-500">
            Creates an active allocation from {dialog.request.startDate || '—'} to {dialog.request.endDate || '—'}. Overlaps with the
            person&apos;s other bookings show up under Conflicts.
          </p>
        </Shell>
      )}

      {dialog?.kind === 'reject' && (
        <Shell title="Reject Request" onClose={() => setDialog(null)} onSubmit={submit} submitLabel="Reject" busy={busy} error={formError}>
          <label className="text-sm block">
            Reason *
            <textarea className={input} required rows={3} value={form.reason ?? ''} onChange={set('reason')} />
          </label>
        </Shell>
      )}
    </div>
  );
}
