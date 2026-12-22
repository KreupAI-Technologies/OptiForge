'use client';

export const dynamic = 'force-dynamic';

import { dateTimeText, percentOf } from '@/lib/date-text';
import React, { Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  AlertCircle,
  CheckCircle,
  ChevronLeft,
  ChevronRight,
  Download,
  Edit2,
  Eye,
  FolderKanban,
  Loader2,
  Map,
  Navigation,
  Package,
  Plus,
  RefreshCw,
  Search,
  Truck,
} from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { useToast } from '@/hooks/use-toast';
import { gpsTrackingService, LogisticsShipment } from '@/services/gps-tracking.service';
import { projectManagementService, Project } from '@/services/ProjectManagementService';
import { neutralizeCsvFormulas } from '@/lib/csv';

interface ProjectInfo {
  id: string;
  name: string;
  clientName: string;
  status: string;
}

const ALL_PROJECTS: ProjectInfo = { id: '', name: 'All shipments', clientName: '', status: '' };
const PRIORITIES = ['Low', 'Normal', 'High', 'Urgent'];
const STATUS_STYLE: Record<string, string> = {
  Draft: 'bg-gray-100 text-gray-700',
  Confirmed: 'bg-blue-100 text-blue-800',
  Dispatched: 'bg-indigo-100 text-indigo-800',
  'In Transit': 'bg-purple-100 text-purple-800',
  'Out for Delivery': 'bg-orange-100 text-orange-800',
  Delivered: 'bg-green-100 text-green-800',
  'Partially Delivered': 'bg-green-100 text-green-800',
  Failed: 'bg-red-100 text-red-800',
  Cancelled: 'bg-red-100 text-red-800',
  Returned: 'bg-yellow-100 text-yellow-800',
};
const fmt = (v?: string | null) => (v ? dateTimeText(v) : '-');
const eta = (s: LogisticsShipment) => s.estimatedDeliveryDate || s.plannedDeliveryDate || null;
const isLate = (s: LogisticsShipment) =>
  !['Delivered', 'Cancelled', 'Returned'].includes(s.status) && !s.arrivedAt && !!eta(s) && new Date(eta(s)!) < new Date();

function LogisticsTracking() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { toast } = useToast();

  const [projects, setProjects] = useState<ProjectInfo[]>([]);
  const [project, setProject] = useState<ProjectInfo | null>(null);
  const [projectSearch, setProjectSearch] = useState('');
  const [loadingProjects, setLoadingProjects] = useState(true);

  const [shipments, setShipments] = useState<LogisticsShipment[]>([]);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [priorityFilter, setPriorityFilter] = useState('all');
  const [page, setPage] = useState(1);
  const perPage = 10;

  const [edit, setEdit] = useState<{ id: string; priority: string; plannedDeliveryDate: string; notes: string } | null>(null);
  const [savingEdit, setSavingEdit] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      try {
        const all = await projectManagementService.getProjects();
        const infos = all.map((p: Project) => ({
          id: p.id,
          name: p.name || `Project ${p.id}`,
          clientName: p.clientName || '',
          status: p.status || 'active',
        }));
        setProjects(infos);
        const pid = searchParams.get('projectId');
        const found = pid ? infos.find((p) => p.id === pid) : undefined;
        if (found) setProject(found);
      } catch {
        setProjects([]);
      } finally {
        setLoadingProjects(false);
      }
    })();
  }, [searchParams]);

  const load = useCallback(async () => {
    if (!project) return;
    setLoading(true);
    setLoadError(null);
    try {
      setShipments(await gpsTrackingService.shipments(project.id ? { projectId: project.id } : undefined));
    } catch (e: any) {
      setLoadError(e?.response?.data?.message || e?.message || 'Failed to load shipments');
    } finally {
      setLoading(false);
    }
  }, [project]);

  useEffect(() => {
    load();
  }, [load]);

  const filtered = useMemo(
    () =>
      shipments.filter((s) => {
        const q = search.toLowerCase();
        const match =
          !q ||
          [s.shipmentNumber, s.trackingNumber, s.referenceNumber, s.destinationName, s.destinationCity, s.transportCompanyName].some(
            (v) => v && v.toLowerCase().includes(q),
          );
        return match && (statusFilter === 'all' || s.status === statusFilter) && (priorityFilter === 'all' || s.priority === priorityFilter);
      }),
    [shipments, search, statusFilter, priorityFilter],
  );
  const totalPages = Math.max(1, Math.ceil(filtered.length / perPage));
  const rows = filtered.slice((page - 1) * perPage, page * perPage);
  const today = new Date().toDateString();
  const stats = {
    tracked: shipments.length,
    moving: shipments.filter((s) => ['Dispatched', 'In Transit', 'Out for Delivery'].includes(s.status)).length,
    deliveredToday: shipments.filter((s) => s.actualDeliveryDate && new Date(s.actualDeliveryDate).toDateString() === today).length,
    late: shipments.filter(isLate).length,
    onTime: (() => {
      const done = shipments.filter((s) => s.status === 'Delivered' && s.actualDeliveryDate && eta(s));
      if (!done.length) return null;
      return percentOf(done.filter((s) => new Date(s.actualDeliveryDate!) <= new Date(eta(s)!)).length, done.length);
    })(),
  };

  const exportCsv = () => {
    if (!filtered.length) {
      toast({ title: 'Nothing to export', description: 'No shipments match the current filters.' });
      return;
    }
    const head = ['Shipment', 'Tracking', 'Status', 'Priority', 'Origin', 'Destination', 'Carrier', 'ETA', 'Arrived', 'Delivered', 'Received by'];
    const q = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const lines = filtered.map((s) =>
      [s.shipmentNumber, s.trackingNumber, s.status, s.priority, s.originCity || s.originName, s.destinationCity || s.destinationName, s.transportCompanyName, eta(s), s.arrivedAt, s.actualDeliveryDate, s.deliveredToName]
        .map(q)
        .join(','),
    );
    const blob = new Blob([neutralizeCsvFormulas([head.join(','), ...lines].join('\n'))], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `shipment_tracking_${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const advance = async (s: LogisticsShipment) => {
    setBusy(s.id);
    try {
      if (s.status === 'Draft' || s.status === 'Confirmed') await gpsTrackingService.confirmAndDispatch(s);
      else if (s.status === 'Dispatched') await gpsTrackingService.markInTransit(s.id);
      toast({ title: 'Shipment updated' });
      await load();
    } catch (e: any) {
      toast({ title: 'Could not update the shipment', description: e?.response?.data?.message || e?.message, variant: 'destructive' });
    } finally {
      setBusy(null);
    }
  };

  const saveEdit = async () => {
    if (!edit) return;
    setSavingEdit(true);
    try {
      await gpsTrackingService.updateShipment(edit.id, {
        priority: edit.priority,
        plannedDeliveryDate: edit.plannedDeliveryDate || undefined,
        notes: edit.notes || undefined,
      });
      toast({ title: 'Shipment updated' });
      setEdit(null);
      await load();
    } catch (e: any) {
      toast({ title: 'Could not save', description: e?.response?.data?.message || e?.message, variant: 'destructive' });
    } finally {
      setSavingEdit(false);
    }
  };

  if (!project) {
    const shown = projects.filter((p) =>
      [p.name, p.clientName].some((v) => v.toLowerCase().includes(projectSearch.toLowerCase())),
    );
    return (
      <div className="h-screen w-full overflow-y-auto bg-gray-50">
        <div className="space-y-4 px-4 py-4">
          <div className="flex items-center justify-between rounded-lg border bg-white p-4">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-blue-100">
                <Navigation className="h-5 w-5 text-blue-600" />
              </div>
              <div>
                <h1 className="text-2xl font-bold text-gray-900">Logistics Tracking</h1>
                <p className="text-sm text-gray-600">Select a project, or track every shipment</p>
              </div>
            </div>
            <Button variant="outline" onClick={() => setProject(ALL_PROJECTS)}>All shipments</Button>
          </div>
          <div className="relative">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
            <input
              value={projectSearch}
              onChange={(e) => setProjectSearch(e.target.value)}
              placeholder="Search projects..."
              className="w-full rounded-lg border py-2 pl-10 pr-4"
            />
          </div>
          {loadingProjects ? (
            <div className="flex items-center gap-2 text-sm text-gray-500"><Loader2 className="h-4 w-4 animate-spin" /> Loading projects...</div>
          ) : shown.length === 0 ? (
            <p className="text-sm text-gray-500">No projects found.</p>
          ) : (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
              {shown.map((p) => (
                <Card key={p.id} className="transition-shadow hover:shadow-lg">
                  <CardHeader>
                    <CardTitle className="flex items-center gap-2 text-lg"><FolderKanban className="h-5 w-5 text-blue-600" />{p.name}</CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-3">
                    <div className="flex justify-between text-sm text-gray-600">
                      <span>{p.clientName || '-'}</span>
                      <Badge variant="outline" className="capitalize">{p.status}</Badge>
                    </div>
                    <Button className="w-full bg-blue-600 hover:bg-blue-700" onClick={() => setProject(p)}>Select Project</Button>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="h-screen w-full overflow-y-auto bg-gray-50">
      <div className="space-y-4 px-4 py-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h1 className="text-2xl font-bold text-gray-900">Shipment Tracking</h1>
            <p className="text-sm text-gray-600">{project.id ? `${project.name}${project.clientName ? ` · ${project.clientName}` : ''}` : 'All shipments'}</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" onClick={() => setProject(null)}>Change project</Button>
            <Button variant="outline" onClick={load} disabled={loading}>
              <RefreshCw className={`mr-2 h-4 w-4 ${loading ? 'animate-spin' : ''}`} /> Refresh
            </Button>
            <Link href="/logistics/fleet/tracking" className="flex items-center rounded-md border px-3 py-2 text-sm"><Truck className="mr-2 h-4 w-4" />Fleet map</Link>
            <Link href="/logistics/tracking/exceptions" className="flex items-center rounded-md border px-3 py-2 text-sm"><AlertCircle className="mr-2 h-4 w-4" />Exceptions</Link>
            <Link
              href={`/logistics/shipping/add${project.id ? `?projectId=${project.id}` : ''}`}
              className="flex items-center rounded-md bg-blue-600 px-3 py-2 text-sm text-white"
            >
              <Plus className="mr-2 h-4 w-4" /> New shipment
            </Link>
          </div>
        </div>

        {loadError && <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-2 text-sm text-red-700">{loadError}</div>}

        <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
          {[
            ['Tracked', stats.tracked, <Package key="a" className="h-5 w-5 text-blue-600" />],
            ['On the road', stats.moving, <Navigation key="b" className="h-5 w-5 text-purple-600" />],
            ['Delivered today', stats.deliveredToday, <CheckCircle key="c" className="h-5 w-5 text-green-600" />],
            ['Past ETA', stats.late, <AlertCircle key="d" className="h-5 w-5 text-red-600" />],
            ['On-time rate', stats.onTime == null ? '-' : `${stats.onTime}%`, <CheckCircle key="e" className="h-5 w-5 text-teal-600" />],
          ].map(([label, value, icon]) => (
            <div key={String(label)} className="rounded-lg border bg-white p-3">
              <div className="flex items-center justify-between text-sm text-gray-600">{label}{icon}</div>
              <div className="mt-1 text-2xl font-bold">{value as React.ReactNode}</div>
            </div>
          ))}
        </div>

        <div className="flex flex-wrap gap-2 rounded-lg border bg-white p-3">
          <div className="relative min-w-[220px] flex-1">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
            <input
              value={search}
              onChange={(e) => { setSearch(e.target.value); setPage(1); }}
              placeholder="Shipment, tracking number, destination, carrier"
              className="w-full rounded-lg border py-2 pl-9 pr-3 text-sm"
            />
          </div>
          <select value={statusFilter} onChange={(e) => { setStatusFilter(e.target.value); setPage(1); }} className="rounded-lg border px-3 py-2 text-sm">
            <option value="all">All statuses</option>
            {Object.keys(STATUS_STYLE).map((s) => <option key={s}>{s}</option>)}
          </select>
          <select value={priorityFilter} onChange={(e) => { setPriorityFilter(e.target.value); setPage(1); }} className="rounded-lg border px-3 py-2 text-sm">
            <option value="all">All priorities</option>
            {PRIORITIES.map((p) => <option key={p}>{p}</option>)}
          </select>
          <button onClick={exportCsv} className="flex items-center gap-2 rounded-lg border px-3 py-2 text-sm hover:bg-gray-50">
            <Download className="h-4 w-4" /> Export
          </button>
        </div>

        <div className="overflow-x-auto rounded-lg border bg-white">
          <table className="w-full text-sm">
            <thead className="bg-gray-50 text-left text-xs uppercase text-gray-500">
              <tr>
                <th className="px-3 py-2">Shipment</th>
                <th className="px-3 py-2">Status</th>
                <th className="px-3 py-2">Route</th>
                <th className="px-3 py-2">ETA</th>
                <th className="px-3 py-2">Priority</th>
                <th className="px-3 py-2">Actions</th>
              </tr>
            </thead>
            <tbody>
              {rows.length === 0 && (
                <tr><td colSpan={6} className="px-3 py-8 text-center text-gray-500">{loading ? 'Loading...' : 'No shipments'}</td></tr>
              )}
              {rows.map((s) => (
                <tr key={s.id} className="border-t">
                  <td className="px-3 py-2">
                    <div className="font-mono font-semibold">{s.shipmentNumber}</div>
                    <div className="text-xs text-gray-500">{s.trackingNumber || s.transportCompanyName || ''}</div>
                  </td>
                  <td className="px-3 py-2">
                    <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${STATUS_STYLE[s.status] ?? 'bg-gray-100'}`}>{s.status}</span>
                    {s.arrivedAt && s.status !== 'Delivered' && <div className="mt-1 text-xs text-green-700">At destination</div>}
                  </td>
                  <td className="px-3 py-2 text-xs">
                    {s.originCity || s.originName || '-'} → {s.destinationCity || s.destinationName || '-'}
                  </td>
                  <td className={`px-3 py-2 text-xs ${isLate(s) ? 'font-semibold text-red-600' : ''}`}>
                    {s.status === 'Delivered' ? `Delivered ${fmt(s.actualDeliveryDate)}` : fmt(eta(s))}
                  </td>
                  <td className="px-3 py-2 text-xs">{s.priority}</td>
                  <td className="px-3 py-2">
                    <div className="flex items-center gap-1">
                      <button title="View tracking" onClick={() => router.push(`/logistics/tracking/view/${s.id}`)} className="rounded p-1.5 text-blue-600 hover:bg-blue-50"><Eye className="h-4 w-4" /></button>
                      <button title="Map trace" onClick={() => router.push(`/logistics/tracking/trace?shipmentId=${s.id}`)} className="rounded p-1.5 text-green-600 hover:bg-green-50"><Map className="h-4 w-4" /></button>
                      <button
                        title="Edit"
                        onClick={() => setEdit({ id: s.id, priority: s.priority || 'Normal', plannedDeliveryDate: (s.plannedDeliveryDate || '').slice(0, 10), notes: s.notes || '' })}
                        className="rounded p-1.5 text-orange-600 hover:bg-orange-50"
                      >
                        <Edit2 className="h-4 w-4" />
                      </button>
                      {['Draft', 'Confirmed', 'Dispatched'].includes(s.status) && (
                        <button onClick={() => advance(s)} disabled={busy === s.id} className="rounded border px-2 py-1 text-xs hover:bg-gray-50 disabled:opacity-50">
                          {s.status === 'Dispatched' ? 'In transit' : 'Dispatch'}
                        </button>
                      )}
                      {['Dispatched', 'In Transit', 'Out for Delivery'].includes(s.status) && (
                        <Link href={`/logistics/tracking/pod?shipmentId=${s.id}`} className="rounded border border-green-300 px-2 py-1 text-xs text-green-700">POD</Link>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className="flex items-center justify-between border-t px-3 py-2 text-sm text-gray-600">
            <span>{filtered.length} shipments</span>
            <div className="flex items-center gap-2">
              <button onClick={() => setPage(Math.max(1, page - 1))} disabled={page === 1} className="rounded border p-1 disabled:opacity-40" aria-label="Previous"><ChevronLeft className="h-4 w-4" /></button>
              <span>{page} / {totalPages}</span>
              <button onClick={() => setPage(Math.min(totalPages, page + 1))} disabled={page === totalPages} className="rounded border p-1 disabled:opacity-40" aria-label="Next"><ChevronRight className="h-4 w-4" /></button>
            </div>
          </div>
        </div>
      </div>

      <Dialog open={!!edit} onOpenChange={(o) => !o && setEdit(null)}>
        <DialogContent>
          <DialogHeader><DialogTitle>Edit shipment</DialogTitle></DialogHeader>
          {edit && (
            <div className="space-y-3">
              <div>
                <Label>Priority</Label>
                <select value={edit.priority} onChange={(e) => setEdit({ ...edit, priority: e.target.value })} className="mt-1 w-full rounded-md border px-3 py-2 text-sm">
                  {PRIORITIES.map((p) => <option key={p}>{p}</option>)}
                </select>
              </div>
              <div>
                <Label>Planned delivery date</Label>
                <Input type="date" value={edit.plannedDeliveryDate} onChange={(e) => setEdit({ ...edit, plannedDeliveryDate: e.target.value })} />
              </div>
              <div>
                <Label>Notes</Label>
                <Textarea value={edit.notes} onChange={(e) => setEdit({ ...edit, notes: e.target.value })} rows={3} />
              </div>
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setEdit(null)} disabled={savingEdit}>Cancel</Button>
            <Button onClick={saveEdit} disabled={savingEdit}>{savingEdit ? 'Saving...' : 'Save'}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

export default function LogisticsTrackingPage() {
  return (
    <Suspense fallback={<div className="p-6 text-sm text-gray-500">Loading...</div>}>
      <LogisticsTracking />
    </Suspense>
  );
}
