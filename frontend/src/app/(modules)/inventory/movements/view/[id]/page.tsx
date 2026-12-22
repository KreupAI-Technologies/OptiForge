'use client';
import { use, useState } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowLeft, Package, CheckCircle, XCircle, Clock, FileText, Download, Send, BookCheck, TrendingUp, TrendingDown } from 'lucide-react';
import { inventoryService, StockEntryImpact } from '@/services/InventoryService';
import { stockEntryService } from '@/services/stock-entry.service';
import { exportToCsv } from '@/lib/export';
import { money, useLoader } from '@/components/ui/LiveTabShell';

interface EntryLine {
  id: string;
  lineNumber: number;
  itemId: string;
  itemCode: string;
  itemName: string;
  quantity: number | string;
  uom: string;
  rate: number | string;
  amount: number | string;
  fromLocationId?: string | null;
  fromLocationName?: string | null;
  toLocationId?: string | null;
  toLocationName?: string | null;
  batchNumber?: string | null;
  serialNumber?: string | null;
  remarks?: string | null;
}

interface Entry {
  id: string;
  entryNumber: string;
  entryType: string;
  movementDirection: string;
  status: string;
  postingDate: string;
  referenceType?: string | null;
  referenceNumber?: string | null;
  fromWarehouseName?: string | null;
  toWarehouseName?: string | null;
  supplierName?: string | null;
  customerName?: string | null;
  projectName?: string | null;
  costCenterName?: string | null;
  vehicleNumber?: string | null;
  lrNumber?: string | null;
  transporterName?: string | null;
  totalValue: number | string;
  currency: string;
  remarks?: string | null;
  isPosted: boolean;
  journalEntryId?: string | null;
  createdBy?: string | null;
  createdAt: string;
  approvedBy?: string | null;
  approvedAt?: string | null;
  postedBy?: string | null;
  postedAt?: string | null;
  updatedAt: string;
  lines: EntryLine[];
}

const n = (v: unknown) => {
  const x = Number(v);
  return Number.isFinite(x) ? x : 0;
};
const when = (v?: string | null) => (v ? String(v).slice(0, 16).replace('T', ' ') : '');
const STATUS_CLASS: Record<string, string> = {
  Draft: 'bg-gray-100 text-gray-700',
  Submitted: 'bg-blue-100 text-blue-700',
  Posted: 'bg-green-100 text-green-700',
  Cancelled: 'bg-red-100 text-red-700',
};

export default function StockMovementViewPage({ params: paramsPromise }: { params: Promise<{ id: string }> }) {
  const params = use(paramsPromise);
  const router = useRouter();
  const [tab, setTab] = useState<'lines' | 'impact' | 'history'>('lines');
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const entry = useLoader<Entry>(() => inventoryService.getStockEntry(params.id) as Promise<Entry>, [params.id]);
  const impact = useLoader<StockEntryImpact[]>(() => inventoryService.getStockEntryImpact(params.id), [params.id]);
  const e = entry.data;

  const act = async (fn: () => Promise<unknown>) => {
    setBusy(true);
    setActionError(null);
    try {
      await fn();
      entry.retry();
      impact.retry();
    } catch (err: any) {
      setActionError(err?.response?.data?.message ?? err?.message ?? 'The action failed');
    } finally {
      setBusy(false);
    }
  };

  if (entry.loading && !e) return <div className="p-6 text-gray-600">Loading stock movement…</div>;
  if (entry.error || !e) {
    return (
      <div className="p-6 space-y-3">
        <button onClick={() => router.back()} className="flex items-center gap-2 text-gray-600"><ArrowLeft className="w-4 h-4" /> Back</button>
        <div className="bg-red-50 border border-red-200 text-red-700 rounded-lg p-3 text-sm">{entry.error ?? 'Stock movement not found'}</div>
      </div>
    );
  }

  const lines = [...(e.lines ?? [])].sort((a, b) => a.lineNumber - b.lineNumber);
  const totalQty = lines.reduce((s, l) => s + n(l.quantity), 0);
  const inbound = e.movementDirection === 'In';
  const history = [
    { label: 'Created', at: e.createdAt, by: e.createdBy, icon: FileText },
    ...(e.approvedAt ? [{ label: 'Approved', at: e.approvedAt, by: e.approvedBy, icon: CheckCircle }] : []),
    ...(e.postedAt ? [{ label: 'Posted to stock', at: e.postedAt, by: e.postedBy, icon: BookCheck }] : []),
    ...(e.status === 'Cancelled' ? [{ label: 'Cancelled', at: e.updatedAt, by: null, icon: XCircle }] : []),
    ...(e.status === 'Submitted' ? [{ label: 'Submitted (waiting to be posted)', at: e.updatedAt, by: null, icon: Send }] : []),
  ];

  return (
    <div className="p-6 space-y-3">
      <div className="flex items-start justify-between">
        <div className="flex items-start gap-2">
          <button onClick={() => router.back()} className="p-2 hover:bg-gray-100 rounded-lg"><ArrowLeft className="w-5 h-5 text-gray-600" /></button>
          <div>
            <div className="flex items-center gap-3 mb-1">
              <h1 className="text-3xl font-bold text-gray-900 font-mono">{e.entryNumber}</h1>
              <span className={`px-3 py-1 rounded-full text-sm font-semibold ${STATUS_CLASS[e.status] ?? 'bg-gray-100 text-gray-700'}`}>{e.status}</span>
            </div>
            <div className="flex items-center gap-2 text-sm text-gray-600">
              {inbound ? <TrendingUp className="w-4 h-4 text-green-600" /> : <TrendingDown className="w-4 h-4 text-red-600" />}
              <span>{e.entryType}</span>
              <span>•</span>
              <span>Posting date {String(e.postingDate).slice(0, 10)}</span>
              {e.referenceNumber && <><span>•</span><span>{e.referenceType ? `${e.referenceType} ` : ''}{e.referenceNumber}</span></>}
            </div>
          </div>
        </div>
        <div className="flex gap-2">
          <button
            onClick={() => exportToCsv(`stock-entry-${e.entryNumber}`, lines.map((l) => ({
              line: l.lineNumber, itemCode: l.itemCode, itemName: l.itemName, quantity: n(l.quantity), uom: l.uom, rate: n(l.rate), amount: n(l.amount),
              from: l.fromLocationName ?? l.fromLocationId ?? '', to: l.toLocationName ?? l.toLocationId ?? '', batch: l.batchNumber ?? '',
            })))}
            className="flex items-center gap-2 px-4 py-2 bg-white border border-gray-300 rounded-lg hover:bg-gray-50"
          >
            <Download className="w-4 h-4" /> Export
          </button>
          {e.status === 'Draft' && (
            <button disabled={busy} onClick={() => act(() => stockEntryService.submitStockEntry(e.id))} className="flex items-center gap-2 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-50">
              <Send className="w-4 h-4" /> Submit
            </button>
          )}
          {e.status === 'Submitted' && (
            <button disabled={busy} onClick={() => act(() => stockEntryService.postStockEntry(e.id))} className="flex items-center gap-2 px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 disabled:opacity-50">
              <BookCheck className="w-4 h-4" /> Post to stock
            </button>
          )}
          {(e.status === 'Draft' || e.status === 'Submitted') && (
            <button disabled={busy} onClick={() => act(() => stockEntryService.cancelStockEntry(e.id))} className="flex items-center gap-2 px-4 py-2 border border-red-300 text-red-700 rounded-lg hover:bg-red-50 disabled:opacity-50">
              <XCircle className="w-4 h-4" /> Cancel
            </button>
          )}
        </div>
      </div>

      {actionError && <div className="bg-red-50 border border-red-200 text-red-700 rounded-lg p-3 text-sm">{actionError}</div>}

      <div className="grid grid-cols-4 gap-2">
        <div className="bg-white p-3 rounded-lg border border-gray-200">
          <div className="text-sm text-gray-600">Lines</div>
          <div className="text-2xl font-bold text-gray-900">{lines.length}</div>
        </div>
        <div className="bg-white p-3 rounded-lg border border-gray-200">
          <div className="text-sm text-gray-600">Total quantity</div>
          <div className="text-2xl font-bold text-gray-900">{totalQty.toLocaleString()}</div>
        </div>
        <div className="bg-white p-3 rounded-lg border border-gray-200">
          <div className="text-sm text-gray-600">Value ({e.currency})</div>
          <div className="text-2xl font-bold text-gray-900">{money(n(e.totalValue))}</div>
        </div>
        <div className="bg-white p-3 rounded-lg border border-gray-200">
          <div className="text-sm text-gray-600">Ledger journal</div>
          <div className="text-sm font-semibold text-gray-900 mt-2">{e.isPosted ? (e.journalEntryId ? 'Posted' : 'Queued or not required') : 'Not posted yet'}</div>
        </div>
      </div>

      <div className="bg-white p-3 rounded-lg border border-gray-200 grid grid-cols-3 gap-3 text-sm">
        {([
          ['From warehouse', e.fromWarehouseName],
          ['To warehouse', e.toWarehouseName],
          [inbound ? 'Supplier' : 'Customer', inbound ? e.supplierName : e.customerName],
          ['Project', e.projectName],
          ['Cost centre', e.costCenterName],
          ['Transport', [e.transporterName, e.vehicleNumber, e.lrNumber].filter(Boolean).join(' · ')],
        ] as Array<[string, string | null | undefined]>).map(([label, value]) => (
          <div key={label}><span className="text-gray-500">{label}:</span> <span className="font-medium text-gray-900">{value || '—'}</span></div>
        ))}
        {e.remarks && <div className="col-span-3"><span className="text-gray-500">Remarks:</span> {e.remarks}</div>}
      </div>

      <div className="border-b border-gray-200 flex gap-3">
        {([['lines', `Lines (${lines.length})`], ['impact', 'Stock impact'], ['history', 'History']] as const).map(([key, label]) => (
          <button key={key} onClick={() => setTab(key)} className={`pb-3 px-1 border-b-2 font-medium ${tab === key ? 'border-blue-500 text-blue-600' : 'border-transparent text-gray-500 hover:text-gray-700'}`}>{label}</button>
        ))}
      </div>

      {tab === 'lines' && (
        <div className="bg-white rounded-lg border border-gray-200 overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-gray-50"><tr className="text-left text-gray-600"><th className="p-2">#</th><th>Item</th><th className="text-right">Quantity</th><th className="text-right">Rate</th><th className="text-right">Amount</th><th>From</th><th>To</th><th>Batch / serial</th><th>Remarks</th></tr></thead>
            <tbody>
              {lines.map((l) => (
                <tr key={l.id} className="border-t border-gray-100">
                  <td className="p-2">{l.lineNumber}</td>
                  <td><div className="font-medium flex items-center gap-1"><Package className="w-4 h-4 text-gray-400" />{l.itemName}</div><div className="text-xs text-gray-500 font-mono">{l.itemCode}</div></td>
                  <td className="text-right">{n(l.quantity).toLocaleString()} {l.uom}</td>
                  <td className="text-right">{n(l.rate).toFixed(2)}</td>
                  <td className="text-right">{money(n(l.amount))}</td>
                  <td>{l.fromLocationName ?? l.fromLocationId ?? '—'}</td>
                  <td>{l.toLocationName ?? l.toLocationId ?? '—'}</td>
                  <td>{[l.batchNumber, l.serialNumber].filter(Boolean).join(' / ') || '—'}</td>
                  <td>{l.remarks ?? ''}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {tab === 'impact' && (
        <div className="bg-white rounded-lg border border-gray-200 p-3">
          {!e.isPosted ? (
            <p className="text-sm text-gray-500">Stock moves when the entry is posted. This entry is {(e.status ?? '').toLowerCase()}.</p>
          ) : (impact.data ?? []).length === 0 ? (
            <p className="text-sm text-gray-500">{impact.loading ? 'Loading…' : impact.error ?? 'No stock movement recorded.'}</p>
          ) : (
            <>
              <table className="w-full text-sm">
                <thead><tr className="text-left text-gray-600 border-b"><th className="py-2">Item</th><th>Warehouse</th><th>Movement</th><th className="text-right">Before</th><th className="text-right">After</th></tr></thead>
                <tbody>
                  {(impact.data ?? []).map((r, i) => (
                    <tr key={`${r.itemId}-${r.warehouseId}-${r.direction}-${i}`} className="border-b border-gray-100">
                      <td className="py-2">{r.itemName} <span className="text-xs text-gray-500 font-mono">{r.itemCode}</span></td>
                      <td>{r.warehouse}</td>
                      <td className={r.direction === 'in' ? 'text-green-700' : 'text-red-700'}>{r.direction === 'in' ? '+' : '−'}{(r.quantity ?? 0).toLocaleString()}</td>
                      <td className="text-right">{(r.before ?? 0).toLocaleString()}</td>
                      <td className="text-right font-semibold">{(r.after ?? 0).toLocaleString()}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <p className="text-xs text-gray-500 mt-2">Quantities from the stock ledger of posted entries, before and after this entry.</p>
            </>
          )}
        </div>
      )}

      {tab === 'history' && (
        <div className="bg-white rounded-lg border border-gray-200 p-3 space-y-3">
          {history.map((h, i) => {
            const Icon = h.icon;
            return (
              <div key={i} className="flex items-start gap-3">
                <Icon className="w-5 h-5 text-blue-600 mt-0.5" />
                <div>
                  <div className="font-medium text-gray-900">{h.label}</div>
                  <div className="text-xs text-gray-500 flex items-center gap-1"><Clock className="w-3 h-3" />{when(h.at)}{h.by ? ` · ${h.by}` : ''}</div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
