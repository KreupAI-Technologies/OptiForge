'use client';

import { DataGrid } from '@/components/data-grid';
import { Button } from '@/components/ui/button';
import { dateText } from '@/lib/date-text';
import React, { useEffect, useMemo, useState } from 'react';
import { LogisticsService } from '@/services/logistics.service';
import {
  AlertTriangle,
  BarChart3,
  CheckCircle2,
  Clock,
  Download,
  Eye,
  FileText,
  IndianRupee,
  Receipt,
  RefreshCw,
  Search,
  TrendingDown,
  TrendingUp,
  Truck,
} from 'lucide-react';
import { exportToCsv } from '@/lib/export';
import { RecordDetailsDialog } from '@/components/logistics/RecordDialogs';
import { AuditRecord, TOLERANCE, auditSummary, toAuditRecord } from '@/components/logistics/freight-audit';

const inr = (n: number) => `₹${Math.round(n).toLocaleString('en-IN')}`;

const FILTERS = [
  ['all', 'All'],
  ['discrepancies', 'Discrepancies'],
  ['awaiting', 'Awaiting bill'],
  ['pending', 'Pending review'],
  ['approved', 'Approved'],
] as const;
type Filter = (typeof FILTERS)[number][0];

const STATUS_COLOUR: Record<AuditRecord['status'], string> = {
  'Awaiting bill': 'bg-gray-50 text-gray-600 border-gray-200',
  'Pending review': 'bg-yellow-50 text-yellow-700 border-yellow-200',
  Approved: 'bg-green-50 text-green-600 border-green-200',
};

function Stat({ label, value, icon, tone }: { label: string; value: React.ReactNode; icon: React.ReactNode; tone: string }) {
  return (
    <div className="bg-white p-3 rounded-lg border border-gray-100">
      <div className="flex justify-between items-start">
        <div>
          <p className={`text-xs font-semibold uppercase ${tone}`}>{label}</p>
          <p className={`text-xl font-semibold mt-1 ${tone}`}>{value}</p>
        </div>
        <div className="p-2 bg-gray-50 rounded-lg text-gray-600">{icon}</div>
      </div>
    </div>
  );
}

function BillDialog({ record, onClose, onSaved }: { record: AuditRecord; onClose: () => void; onSaved: () => void }) {
  const [invoiceNumber, setInvoiceNumber] = useState(record.invoiceNo);
  const [invoiceDate, setInvoiceDate] = useState(record.invoiceDate?.slice(0, 10) ?? new Date().toISOString().slice(0, 10));
  const [billedAmount, setBilledAmount] = useState(record.billed ? String(record.billed) : '');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const save = async () => {
    setSaving(true);
    setError(null);
    try {
      await LogisticsService.recordAction('freight-charges', record.id, 'bill', { invoiceNumber, invoiceDate, billedAmount: Number(billedAmount) });
      onSaved();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not record the bill');
    } finally {
      setSaving(false);
    }
  };
  const diff = Number(billedAmount) > 0 ? Number(billedAmount) - record.expected : null;
  return (
    <div className="fixed inset-0 bg-gray-950/40 z-50 flex items-center justify-center p-3">
      <div className="bg-white rounded-lg w-full max-w-md p-3 space-y-3">
        <h3 className="text-sm font-semibold text-gray-900">Record carrier bill</h3>
        <p className="text-xs text-gray-500">
          {record.reference} · {record.chargeType} · {record.carrier}. Expected {inr(record.expected)}.
        </p>
        {error && <div className="bg-red-50 border border-red-200 text-red-700 px-3 py-2 rounded text-xs">{error}</div>}
        <label className="block text-xs font-medium text-gray-700">
          Carrier invoice number
          <input className="h-8 mt-1 w-full rounded border border-gray-300 px-2 text-sm" value={invoiceNumber} onChange={(e) => setInvoiceNumber(e.target.value)} />
        </label>
        <label className="block text-xs font-medium text-gray-700">
          Invoice date
          <input type="date" className="h-8 mt-1 w-full rounded border border-gray-300 px-2 text-sm" value={invoiceDate} onChange={(e) => setInvoiceDate(e.target.value)} />
        </label>
        <label className="block text-xs font-medium text-gray-700">
          Amount billed (₹)
          <input type="number" min="0" step="0.01" className="h-8 mt-1 w-full rounded border border-gray-300 px-2 text-sm" value={billedAmount} onChange={(e) => setBilledAmount(e.target.value)} />
        </label>
        {diff !== null && (
          <p className={`text-xs ${Math.abs(diff) <= TOLERANCE ? 'text-green-600' : diff > 0 ? 'text-red-600' : 'text-blue-600'}`}>
            {Math.abs(diff) <= TOLERANCE ? 'Matches the expected amount' : diff > 0 ? `Overbilled by ${inr(diff)}` : `Underbilled by ${inr(-diff)}`}
          </p>
        )}
        <div className="flex justify-end gap-2">
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button
            onClick={save}
            disabled={saving || !invoiceNumber.trim() || !(Number(billedAmount) > 0)}
          >
            {saving ? 'Saving…' : 'Save bill'}
          </Button>
        </div>
      </div>
    </div>
  );
}

export default function FreightAuditPage() {
  const [filter, setFilter] = useState<Filter>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [records, setRecords] = useState<AuditRecord[]>([]);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [details, setDetails] = useState<AuditRecord | null>(null);
  const [billing, setBilling] = useState<AuditRecord | null>(null);

  useEffect(() => {
    let cancelled = false;
    LogisticsService.getFreightCharges()
      .then((res) => {
        const list = Array.isArray(res) ? res : ((res as any)?.data ?? (res as any)?.items ?? []);
        if (!cancelled) {
          setRecords((list as any[]).map(toAuditRecord));
          setLoadError(null);
        }
      })
      .catch((e) => !cancelled && setLoadError(e instanceof Error ? e.message : 'Failed to load freight charges'));
    return () => {
      cancelled = true;
    };
  }, [reloadKey]);

  const approve = async (id: string) => {
    setLoadError(null);
    try {
      await LogisticsService.recordAction('freight-charges', id, 'approve');
      setReloadKey((k) => k + 1);
    } catch (e) {
      setLoadError(e instanceof Error ? e.message : 'Could not approve the charge');
    }
  };

  const summary = useMemo(() => auditSummary(records), [records]);
  const q = searchQuery.trim().toLowerCase();
  const filtered = records.filter((r) => {
    if (filter === 'discrepancies' && !(r.billed !== null && Math.abs(r.variance) > TOLERANCE)) return false;
    if (filter === 'awaiting' && r.status !== 'Awaiting bill') return false;
    if (filter === 'pending' && r.status !== 'Pending review') return false;
    if (filter === 'approved' && r.status !== 'Approved') return false;
    if (!q) return true;
    return [r.reference, r.invoiceNo, r.carrier, r.chargeType, r.shipmentId].some((v) => v.toLowerCase().includes(q));
  });

  return (
    <div className="p-3 space-y-2 text-sm font-medium">
      {loadError && <div className="bg-red-50 border border-red-200 text-red-700 px-3 py-2 rounded-lg text-sm">{loadError}</div>}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <h1 className="text-xl font-semibold text-gray-900 flex items-center gap-2">
            Freight Audit
          </h1>
          <p className="text-gray-500 mt-1 text-xs">Carrier bills checked against the expected charge. Within {inr(TOLERANCE)} counts as correct.</p>
        </div>
        <div className="flex items-center gap-3">
          <Button
            variant="outline"
            size="sm"
            onClick={() => setReloadKey((k) => k + 1)}
          >
            <RefreshCw /> Refresh
          </Button>
          <Button
            size="sm"
            onClick={() => exportToCsv('freight-audit', filtered)}
          >
            <Download /> Export
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-6 gap-2">
        <Stat label="Bills checked" value={summary.billedCount} icon={<FileText className="w-4 h-4" />} tone="text-gray-900" />
        <Stat label="Discrepancies" value={summary.discrepancies} icon={<AlertTriangle className="w-4 h-4" />} tone="text-red-600" />
        <Stat label="Overbilled" value={inr(summary.overbilledAmount)} icon={<IndianRupee className="w-4 h-4" />} tone="text-red-600" />
        <Stat label="Pending review" value={summary.pendingReview} icon={<Clock className="w-4 h-4" />} tone="text-yellow-600" />
        <Stat label="Bill accuracy" value={summary.accuracy === null ? '—' : `${summary.accuracy}%`} icon={<CheckCircle2 className="w-4 h-4" />} tone="text-blue-600" />
        <Stat
          label="Avg variance"
          value={summary.avgVariancePct === null ? '—' : `${summary.avgVariancePct}%`}
          icon={<BarChart3 className="w-4 h-4" />}
          tone="text-gray-900"
        />
      </div>

      <div className="bg-white rounded-lg border border-gray-100 p-3 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2">
        <div className="flex items-center gap-2 flex-wrap">
          {FILTERS.map(([f, label]) => (
            <button
              key={f}
              onClick={() => setFilter(f)}
              className={`px-3 py-1.5 rounded-lg text-xs ${filter === f ? 'bg-orange-600 text-white' : 'bg-gray-100 text-gray-600 hover:bg-gray-200'}`}
            >
              {label}
              {f === 'awaiting' && summary.awaitingBill ? ` (${summary.awaitingBill})` : ''}
            </button>
          ))}
        </div>
        <div className="relative w-full sm:w-64">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
          <input
            type="text"
            placeholder="Search reference, invoice, carrier…"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="h-8 w-full pl-8 rounded border border-gray-300 px-2 text-sm"
          />
        </div>
      </div>

      <div className="bg-white rounded-lg border border-gray-100 overflow-x-auto">
        <DataGrid search={false}>
          <thead className="font-semibold text-gray-400">
            <tr>
              <th>Charge</th>
              <th>Carrier invoice</th>
              <th>Carrier</th>
              <th className="text-right">Expected</th>
              <th className="text-right">Billed</th>
              <th className="text-right">Variance</th>
              <th className="text-center">Status</th>
              <th className="text-right">Actions</th>
            </tr>
          </thead>
          <tbody>
            {filtered.length === 0 && (
              <tr>
                <td colSpan={8} className="text-center text-gray-400">
                  {records.length ? 'No charges match.' : 'No freight charges yet.'}
                </td>
              </tr>
            )}
            {filtered.map((r) => (
              <tr key={r.id}>
                <td>
                  <p className="font-semibold text-gray-900">{r.reference}</p>
                  <p className="text-xs text-gray-400">{r.chargeType}</p>
                </td>
                <td>
                  <p className="font-semibold text-gray-900">{r.invoiceNo || '—'}</p>
                  <p className="text-gray-400">{r.invoiceDate ? dateText(r.invoiceDate, 'en-IN') : ''}</p>
                </td>
                <td className="text-gray-700">{r.carrier}</td>
                <td className="text-right text-gray-600">{inr(r.expected)}</td>
                <td className="text-right text-gray-900">{r.billed === null ? '—' : inr(r.billed)}</td>
                <td className="text-right">
                  <span
                    className={`font-semibold flex items-center justify-end gap-1 ${
                      r.varianceType === 'Overbilled' ? 'text-red-600' : r.varianceType === 'Underbilled' ? 'text-blue-600' : 'text-green-600'
                    }`}
                  >
                    {r.varianceType === 'Overbilled' && <TrendingUp className="w-3 h-3" />}
                    {r.varianceType === 'Underbilled' && <TrendingDown className="w-3 h-3" />}
                    {r.billed === null ? '' : inr(Math.abs(r.variance))}
                  </span>
                  <p className="text-xs text-gray-400">{r.varianceType}</p>
                </td>
                <td className="text-center">
                  <span className={`inline-block px-2 py-0.5 rounded text-xs border ${STATUS_COLOUR[r.status]}`}>{r.status}</span>
                </td>
                <td className="text-right">
                  <div className="flex items-center gap-2 justify-end">
                    <Button variant="ghost" size="icon" title="Details" onClick={() => setDetails(r)} className="h-7 w-7">
                      <Eye />
                    </Button>
                    {r.status !== 'Approved' && (
                      <Button variant="ghost" size="icon" title="Record carrier bill" onClick={() => setBilling(r)} className="h-7 w-7">
                        <Receipt />
                      </Button>
                    )}
                    {r.status === 'Pending review' && (
                      <Button variant="ghost" size="icon" title="Approve" onClick={() => approve(r.id)} className="h-7 w-7">
                        <CheckCircle2 />
                      </Button>
                    )}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </DataGrid>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
        <div className="bg-red-50 p-3 rounded-lg border border-red-100">
          <h4 className="text-sm font-semibold text-red-800 mb-2 flex items-center gap-2 capitalize">
            <AlertTriangle className="w-4 h-4" /> Discrepancies by charge type
          </h4>
          {(summary.topTypes ?? []).length === 0 ? (
            <p className="text-xs text-red-700">None.</p>
          ) : (
            <ul className="space-y-2 text-xs text-red-700">
              {(summary.topTypes ?? []).map((t) => (
                <li key={t.type} className="flex justify-between">
                  <span>{t.type}</span>
                  <span className="font-semibold">{t.count}</span>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="bg-orange-50 p-3 rounded-lg border border-orange-100">
          <h4 className="text-sm font-semibold text-orange-800 mb-2 flex items-center gap-2 capitalize">
            <IndianRupee className="w-4 h-4" /> Overbilled (by invoice date)
          </h4>
          <ul className="space-y-2 text-xs text-orange-800">
            <li className="flex justify-between"><span>This month</span><span className="font-semibold">{inr(summary.overbilled.thisMonth)}</span></li>
            <li className="flex justify-between"><span>Last month</span><span className="font-semibold">{inr(summary.overbilled.lastMonth)}</span></li>
            <li className="flex justify-between"><span>This year</span><span className="font-semibold">{inr(summary.overbilled.yearToDate)}</span></li>
          </ul>
        </div>

        <div className="bg-blue-50 p-3 rounded-lg border border-blue-100">
          <h4 className="text-sm font-semibold text-blue-800 mb-2 flex items-center gap-2 capitalize">
            <Truck className="w-4 h-4" /> Carrier bill accuracy
          </h4>
          {(summary.carrierAccuracy ?? []).length === 0 ? (
            <p className="text-xs text-blue-700">No carrier bills recorded yet.</p>
          ) : (
            <ul className="space-y-2 text-xs text-blue-700">
              {summary.carrierAccuracy.slice(0, 5).map((c) => (
                <li key={c.carrier} className="flex justify-between">
                  <span>
                    {c.carrier} <span className="text-blue-400">({c.billed} bills)</span>
                  </span>
                  <span className="font-semibold">{c.accuracy}%</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
      {details && (
        <RecordDetailsDialog title="Freight charge" record={details as unknown as Record<string, unknown>} onClose={() => setDetails(null)} />
      )}
      {billing && (
        <BillDialog
          record={billing}
          onClose={() => setBilling(null)}
          onSaved={() => {
            setBilling(null);
            setReloadKey((k) => k + 1);
          }}
        />
      )}
    </div>
  );
}
