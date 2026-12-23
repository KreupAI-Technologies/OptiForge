'use client';

import { Button, buttonVariants } from '@/components/ui/button';
import { dateTimeText } from '@/lib/date-text';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  AlertCircle,
  AlertTriangle,
  ArrowUpCircle,
  CheckCircle2,
  Clock,
  Eye,
  MapPin,
  Phone,
  Plus,
  RefreshCw,
  Search,
  ShieldCheck,
} from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import {
  ExceptionStatus,
  gpsTrackingService,
  LogisticsShipment,
  osmUrl,
  toNum,
  TrackingException,
} from '@/services/gps-tracking.service';

const fmt = (v?: string | null) => (v ? dateTimeText(v) : '-');
const SEVERITY: Record<string, string> = {
  Critical: 'bg-red-50 text-red-700 border-red-200',
  Error: 'bg-orange-50 text-orange-700 border-orange-200',
  Warning: 'bg-yellow-50 text-yellow-700 border-yellow-200',
  Info: 'bg-gray-50 text-gray-600 border-gray-200',
};
const STATUS_DOT: Record<ExceptionStatus, string> = {
  Open: 'bg-red-500',
  Acknowledged: 'bg-blue-500',
  Escalated: 'bg-purple-500',
  Resolved: 'bg-green-500',
};
const TYPES = ['Delay', 'Damage', 'Route Deviation', 'Documentation', 'Temperature', 'Customer', 'Accident', 'Breakdown', 'Other'];

type Action = { kind: 'acknowledge' | 'escalate' | 'resolve'; exc: TrackingException };

export default function TrackingExceptionsPage() {
  const { toast } = useToast();
  const [rows, setRows] = useState<TrackingException[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<'all' | 'critical' | 'open' | 'in-progress' | 'resolved'>('open');
  const [search, setSearch] = useState('');
  const [action, setAction] = useState<Action | null>(null);
  const [text, setText] = useState('');
  const [escalateTo, setEscalateTo] = useState('');
  const [saving, setSaving] = useState(false);
  const [report, setReport] = useState<{ shipmentId: string; exceptionType: string; severity: string; description: string; locationName: string } | null>(null);
  const [shipments, setShipments] = useState<LogisticsShipment[]>([]);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setRows(await gpsTrackingService.exceptions('all'));
    } catch (e: any) {
      setError(e?.response?.data?.message || e?.message || 'Failed to load exceptions');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const scan = async () => {
    setLoading(true);
    try {
      const r = await gpsTrackingService.scanExceptions();
      toast({ title: r.raised ? `${r.raised} new exception${r.raised > 1 ? 's' : ''}` : 'No new exceptions', description: 'Checked GPS silence and overdue ETAs' });
    } catch (e: any) {
      toast({ title: 'Scan failed', description: e?.response?.data?.message || e?.message, variant: 'destructive' });
    }
    await load();
  };

  const shown = useMemo(
    () =>
      rows.filter((r) => {
        const f =
          filter === 'all' ||
          (filter === 'critical' && r.severity === 'Critical' && r.exceptionStatus !== 'Resolved') ||
          (filter === 'open' && r.exceptionStatus !== 'Resolved') ||
          (filter === 'in-progress' && (r.exceptionStatus === 'Acknowledged' || r.exceptionStatus === 'Escalated')) ||
          (filter === 'resolved' && r.exceptionStatus === 'Resolved');
        const q = search.toLowerCase();
        const m =
          !q ||
          [r.shipmentNumber, r.tripNumber, r.exceptionType, r.description, r.customerName, r.driverName, r.vehicleNumber].some(
            (v) => v && v.toLowerCase().includes(q),
          );
        return f && m;
      }),
    [rows, filter, search],
  );

  const resolved = rows.filter((r) => r.exceptionStatus === 'Resolved' && r.resolvedAt);
  const avgHours = resolved.length
    ? resolved.reduce((s, r) => s + (new Date(r.resolvedAt!).getTime() - new Date(r.eventTimestamp).getTime()), 0) / (resolved.length || 1) / 3_600_000
    : null;
  const stats = {
    open: rows.filter((r) => r.exceptionStatus === 'Open').length,
    critical: rows.filter((r) => r.severity === 'Critical' && r.exceptionStatus !== 'Resolved').length,
    inProgress: rows.filter((r) => r.exceptionStatus === 'Acknowledged' || r.exceptionStatus === 'Escalated').length,
    resolved: resolved.length,
  };

  const openAction = (kind: Action['kind'], exc: TrackingException) => {
    setAction({ kind, exc });
    setText('');
    setEscalateTo(exc.escalatedTo ?? '');
  };

  const submitAction = async () => {
    if (!action) return;
    if (action.kind === 'resolve' && !text.trim()) return toast({ title: 'Describe how it was resolved', variant: 'destructive' });
    if (action.kind === 'escalate' && !escalateTo.trim()) return toast({ title: 'Say who it is escalated to', variant: 'destructive' });
    setSaving(true);
    try {
      if (action.kind === 'acknowledge') await gpsTrackingService.acknowledge(action.exc.id, text || undefined);
      if (action.kind === 'escalate') await gpsTrackingService.escalate(action.exc.id, escalateTo.trim(), text || undefined);
      if (action.kind === 'resolve') await gpsTrackingService.resolve(action.exc.id, text.trim());
      toast({ title: `Exception ${action.kind === 'acknowledge' ? 'acknowledged' : action.kind === 'escalate' ? 'escalated' : 'resolved'}` });
      setAction(null);
      await load();
    } catch (e: any) {
      toast({ title: 'Could not update the exception', description: e?.response?.data?.message || e?.message, variant: 'destructive' });
    } finally {
      setSaving(false);
    }
  };

  const openReport = async () => {
    setReport({ shipmentId: '', exceptionType: 'Delay', severity: 'Warning', description: '', locationName: '' });
    if (!shipments.length) {
      try {
        setShipments(await gpsTrackingService.shipments());
      } catch {
        setShipments([]);
      }
    }
  };

  const submitReport = async () => {
    if (!report) return;
    if (!report.shipmentId || !report.description.trim()) return toast({ title: 'Pick a shipment and describe the exception', variant: 'destructive' });
    setSaving(true);
    try {
      await gpsTrackingService.reportException({
        shipmentId: report.shipmentId,
        exceptionType: report.exceptionType,
        severity: report.severity as 'Info' | 'Warning' | 'Error' | 'Critical',
        description: (report.description ?? '').trim(),
        locationName: report.locationName || undefined,
      });
      toast({ title: 'Exception reported' });
      setReport(null);
      setFilter('open');
      await load();
    } catch (e: any) {
      toast({ title: 'Could not report the exception', description: e?.response?.data?.message || e?.message, variant: 'destructive' });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="p-3 space-y-2 text-sm">
      {error && <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-red-700">{error}</div>}
      <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-center">
        <div>
          <h1 className="flex items-center gap-2 text-xl font-semibold text-gray-900">
            <AlertTriangle className="h-5 w-5 text-orange-600" /> Tracking Exceptions
          </h1>
          <p className="text-gray-500">Delays, silent GPS and incidents on the road: acknowledge, escalate and resolve</p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" onClick={scan} disabled={loading}>
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} /> Refresh &amp; scan
          </Button>
          <Button onClick={openReport}>
            <Plus /> Report Exception
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2 md:grid-cols-5">
        {[
          { label: 'Open', value: stats.open, f: 'open' as const, icon: <AlertCircle className="h-4 w-4 text-red-600" /> },
          { label: 'Critical', value: stats.critical, f: 'critical' as const, icon: <AlertTriangle className="h-4 w-4 text-red-700" /> },
          { label: 'In progress', value: stats.inProgress, f: 'in-progress' as const, icon: <Clock className="h-4 w-4 text-blue-600" /> },
          { label: 'Resolved', value: stats.resolved, f: 'resolved' as const, icon: <CheckCircle2 className="h-4 w-4 text-green-600" /> },
          { label: 'Avg resolution', value: avgHours == null ? '-' : `${avgHours.toFixed(1)} h`, f: 'all' as const, icon: <ShieldCheck className="h-4 w-4 text-gray-600" /> },
        ].map((c) => (
          <button key={c.label} onClick={() => setFilter(c.f)} className={`rounded-lg border p-3 text-left ${filter === c.f ? 'border-orange-400 bg-orange-50' : 'border-gray-200 bg-white'}`}>
            <div className="flex items-center justify-between text-gray-600">{c.label}{c.icon}</div>
            <div className="mt-1 text-xl font-semibold text-gray-900">{c.value}</div>
          </button>
        ))}
      </div>

      <div className="flex items-center gap-2 rounded-lg border border-gray-200 bg-white p-3">
        <Search className="h-4 w-4 text-gray-400" />
        <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search shipment, trip, driver, type" className="flex-1 outline-none" />
        <select value={filter} onChange={(e) => setFilter(e.target.value as typeof filter)} className="h-8 rounded border border-gray-300 px-2 text-sm">
          <option value="open">Not resolved</option>
          <option value="critical">Critical</option>
          <option value="in-progress">In progress</option>
          <option value="resolved">Resolved</option>
          <option value="all">All</option>
        </select>
      </div>

      <div className="space-y-2">
        {shown.length === 0 && <p className="rounded-lg border border-dashed p-3 text-center text-gray-500">{loading ? 'Loading...' : 'No exceptions'}</p>}
        {shown.map((r) => {
          const lat = toNum(r.latitude);
          const lng = toNum(r.longitude);
          return (
            <div key={r.id} className="rounded-lg border border-gray-200 bg-white p-3">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className={`h-2 w-2 rounded-full ${STATUS_DOT[r.exceptionStatus]}`} />
                    <span className="font-semibold text-gray-900">{r.exceptionType || r.eventType}</span>
                    <span className={`rounded border px-2 py-0.5 text-xs ${SEVERITY[r.severity] ?? SEVERITY.Info}`}>{r.severity}</span>
                    <span className="text-xs text-gray-500">{r.exceptionStatus}</span>
                    <span className="font-mono text-xs text-gray-400">{r.eventNumber}</span>
                  </div>
                  <p className="text-gray-700">{r.description}</p>
                  <div className="flex flex-wrap gap-3 text-xs text-gray-500">
                    {r.shipmentNumber && <span>Shipment {r.shipmentNumber}</span>}
                    {r.tripNumber && <span>Trip {r.tripNumber}</span>}
                    {r.customerName && <span>{r.customerName}</span>}
                    {r.vehicleNumber && <span>{r.vehicleNumber}</span>}
                    {r.driverName && <span>{r.driverName}</span>}
                    {r.delayMinutes ? <span className="text-red-600">{r.delayMinutes} min late</span> : null}
                    <span>Raised {fmt(r.eventTimestamp)}</span>
                    {lat != null && lng != null && (
                      <a href={osmUrl(lat, lng)} target="_blank" rel="noopener noreferrer" className="flex items-center gap-1 text-blue-600 hover:underline">
                        <MapPin className="h-3 w-3" /> {r.locationName || `${lat.toFixed(4)}, ${lng.toFixed(4)}`}
                      </a>
                    )}
                  </div>
                  {(r.acknowledgedAt || r.escalatedAt || r.resolvedAt) && (
                    <div className="text-xs text-gray-500">
                      {r.acknowledgedAt && <span className="mr-3">Acknowledged by {r.acknowledgedBy} {fmt(r.acknowledgedAt)}</span>}
                      {r.escalatedAt && <span className="mr-3">Escalated to {r.escalatedTo} by {r.escalatedBy} {fmt(r.escalatedAt)}</span>}
                      {r.resolvedAt && <span>Resolved by {r.resolvedBy} {fmt(r.resolvedAt)}: {r.resolutionAction}</span>}
                    </div>
                  )}
                  {r.notes && <pre className="whitespace-pre-wrap font-sans text-xs text-gray-500">{r.notes}</pre>}
                </div>
                <div className="flex flex-wrap gap-2">
                  {r.driverPhone && (
                    <a href={`tel:${r.driverPhone}`} title="Call driver" className={buttonVariants({ variant: 'ghost', size: 'icon' })}><Phone /></a>
                  )}
                  {r.shipmentId ? (
                    <Link href={`/logistics/tracking/view/${r.shipmentId}`} title="View shipment" className={buttonVariants({ variant: 'ghost', size: 'icon' })}><Eye /></Link>
                  ) : r.tripId ? (
                    <Link href={`/logistics/tracking/trace?tripId=${r.tripId}`} title="View trip" className={buttonVariants({ variant: 'ghost', size: 'icon' })}><Eye /></Link>
                  ) : null}
                  {r.exceptionStatus === 'Open' && (
                    <Button variant="outline" size="sm" onClick={() => openAction('acknowledge', r)}>Acknowledge</Button>
                  )}
                  {r.exceptionStatus !== 'Resolved' && (
                    <>
                      <Button variant="outline" size="sm" onClick={() => openAction('escalate', r)}>
                        <ArrowUpCircle /> Escalate
                      </Button>
                      <Button size="sm" onClick={() => openAction('resolve', r)}>
                        <CheckCircle2 /> Resolve
                      </Button>
                    </>
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {action && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-gray-950/40 p-3">
          <div className="w-full max-w-md space-y-3 rounded-lg bg-white p-3">
            <h3 className="text-sm font-semibold capitalize">{action.kind} exception</h3>
            <p className="text-gray-600">{action.exc.exceptionType}: {action.exc.description}</p>
            {action.kind === 'escalate' && (
              <label className="block">
                <span className="text-gray-700">Escalate to</span>
                <input value={escalateTo} onChange={(e) => setEscalateTo(e.target.value)} placeholder="Person or team" className="h-8 mt-1 w-full rounded border border-gray-300 px-2 text-sm" />
              </label>
            )}
            <label className="block">
              <span className="text-gray-700">{action.kind === 'resolve' ? 'Resolution' : 'Note (optional)'}</span>
              <textarea value={text} onChange={(e) => setText(e.target.value)} rows={3} className="py-1.5 mt-1 w-full rounded border border-gray-300 px-2 text-sm" />
            </label>
            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={() => setAction(null)}>Cancel</Button>
              <Button onClick={submitAction} disabled={saving}>{saving ? 'Saving...' : 'Confirm'}</Button>
            </div>
          </div>
        </div>
      )}

      {report && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-gray-950/40 p-3">
          <div className="w-full max-w-md space-y-3 rounded-lg bg-white p-3">
            <h3 className="text-sm font-semibold">Report exception</h3>
            <label className="block">
              <span className="text-gray-700">Shipment</span>
              <select value={report.shipmentId} onChange={(e) => setReport({ ...report, shipmentId: e.target.value })} className="h-8 mt-1 w-full rounded border border-gray-300 px-2 text-sm">
                <option value="">Select...</option>
                {shipments.map((s) => (
                  <option key={s.id} value={s.id}>{s.shipmentNumber} · {s.status} · {s.destinationName || s.destinationCity || ''}</option>
                ))}
              </select>
            </label>
            <div className="grid grid-cols-2 gap-2">
              <label className="block">
                <span className="text-gray-700">Type</span>
                <select value={report.exceptionType} onChange={(e) => setReport({ ...report, exceptionType: e.target.value })} className="h-8 mt-1 w-full rounded border border-gray-300 px-2 text-sm">
                  {TYPES.map((t) => <option key={t}>{t}</option>)}
                </select>
              </label>
              <label className="block">
                <span className="text-gray-700">Severity</span>
                <select value={report.severity} onChange={(e) => setReport({ ...report, severity: e.target.value })} className="h-8 mt-1 w-full rounded border border-gray-300 px-2 text-sm">
                  {['Info', 'Warning', 'Error', 'Critical'].map((t) => <option key={t}>{t}</option>)}
                </select>
              </label>
            </div>
            <label className="block">
              <span className="text-gray-700">Location (optional)</span>
              <input value={report.locationName} onChange={(e) => setReport({ ...report, locationName: e.target.value })} className="h-8 mt-1 w-full rounded border border-gray-300 px-2 text-sm" />
            </label>
            <label className="block">
              <span className="text-gray-700">What happened</span>
              <textarea value={report.description} onChange={(e) => setReport({ ...report, description: e.target.value })} rows={3} className="py-1.5 mt-1 w-full rounded border border-gray-300 px-2 text-sm" />
            </label>
            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={() => setReport(null)}>Cancel</Button>
              <Button onClick={submitReport} disabled={saving}>{saving ? 'Saving...' : 'Report'}</Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
