'use client';

/**
 * Live sections of the HR asset management workspace: asset items with
 * custody actions, vehicles, asset requests (approve / reject / hand over),
 * service requests, AMC contracts and stock audits, all on the NestJS
 * backend (hr/asset-items, hr/asset-request-workflow, hr/asset-maintenance,
 * hr/amc-contracts, hr/asset-audits).
 */
import React, { useState } from 'react';
import Link from 'next/link';
import { CheckCircle, Clock, Filter, Package, Plus, Wrench, XCircle } from 'lucide-react';
import AssetCustodyActions from '@/components/hr/AssetCustodyActions';
import apiClient from '@/lib/api-client';
import {
  HrAssetsService,
  type AmcContract,
  type AssetAllocation,
  type AssetAudit,
  type AssetItem,
  type AssetMaintenance,
  type AssetRequest,
  type Vehicle,
} from '@/services/hr-assets.service';

const day = (v?: string | null) => (v ? String(v).slice(0, 10) : '-');
const today = () => new Date().toISOString().slice(0, 10);
const norm = (v?: string | null) => String(v ?? '').toLowerCase();
const money = (v?: number | string | null) => (v === null || v === undefined || v === '' ? '-' : `₹${Number(v).toLocaleString('en-IN')}`);

export function errorText(e: unknown, fallback: string) {
  const d = (e as any)?.response?.data;
  const msg = Array.isArray(d?.message) ? (d.message ?? []).join('; ') : d?.message;
  return msg || (e instanceof Error ? e.message : fallback);
}

// ---------------------------------------------------------------- primitives

interface Field {
  key: string;
  label: string;
  type?: string;
  options?: string[];
}

function FormDialog({
  title,
  fields,
  initial,
  onSubmit,
  onClose,
}: {
  title: string;
  fields: Field[];
  initial?: Record<string, string>;
  onSubmit: (v: Record<string, string>) => Promise<unknown>;
  onClose: () => void;
}) {
  const [v, setV] = useState<Record<string, string>>(() => Object.fromEntries(fields.map((f) => [f.key, initial?.[f.key] ?? f.options?.[0] ?? ''])));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const save = async () => {
    setBusy(true);
    setError(null);
    try {
      await onSubmit(v);
      onClose();
    } catch (e) {
      setError(errorText(e, 'Failed'));
    } finally {
      setBusy(false);
    }
  };
  const cls = 'w-full rounded-lg border border-gray-600 bg-gray-900 px-3 py-2 text-sm text-white';
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
      <div className="w-full max-w-lg rounded-lg border border-gray-700 bg-gray-800">
        <div className="flex items-center justify-between border-b border-gray-700 px-5 py-3">
          <h3 className="font-semibold text-white">{title}</h3>
          <button onClick={onClose} aria-label="Close" className="text-gray-400 hover:text-gray-200"><XCircle className="h-5 w-5" /></button>
        </div>
        <div className="max-h-[65vh] space-y-3 overflow-y-auto px-5 py-4">
          {fields.map((f) => (
            <label key={f.key} className="block">
              <span className="mb-1 block text-xs text-gray-400">{f.label}</span>
              {f.options ? (
                <select className={cls} value={v[f.key]} onChange={(e) => setV({ ...v, [f.key]: e.target.value })}>
                  {(f.options ?? []).map((o) => <option key={o} value={o}>{o.replace(/_/g, ' ')}</option>)}
                </select>
              ) : (
                <input className={cls} type={f.type ?? 'text'} value={v[f.key]} onChange={(e) => setV({ ...v, [f.key]: e.target.value })} />
              )}
            </label>
          ))}
          {error && <p className="text-sm text-red-400">{error}</p>}
        </div>
        <div className="flex justify-end gap-2 border-t border-gray-700 px-5 py-3">
          <button onClick={onClose} className="rounded-lg bg-gray-700 px-4 py-2 text-sm text-gray-300">Cancel</button>
          <button onClick={save} disabled={busy} className="rounded-lg bg-blue-600 px-4 py-2 text-sm text-white disabled:opacity-50">{busy ? 'Saving…' : 'Save'}</button>
        </div>
      </div>
    </div>
  );
}

function StatusFilter({ value, onChange, values }: { value: string; onChange: (v: string) => void; values: string[] }) {
  return (
    <label className="flex items-center gap-2 rounded-lg bg-gray-700 px-3 py-2 text-sm text-gray-300">
      <Filter className="h-4 w-4" />
      <select value={value} onChange={(e) => onChange(e.target.value)} className="bg-transparent focus:outline-none">
        <option value="" className="bg-gray-800">All statuses</option>
        {values.map((s) => <option key={s} value={s} className="bg-gray-800">{s.replace(/_/g, ' ')}</option>)}
      </select>
    </label>
  );
}

const statuses = (rows: { status?: string }[]) => Array.from(new Set(rows.map((r) => norm(r.status)).filter(Boolean))).sort();

function Header({ title, children }: { title: string; children?: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between">
      <h3 className="text-lg font-semibold text-white">{title}</h3>
      <div className="flex gap-2">{children}</div>
    </div>
  );
}

const primary = 'flex items-center gap-2 px-3 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 text-sm';
const pill = (s?: string) => {
  const v = norm(s);
  const c = ['available', 'approved', 'active', 'completed', 'fulfilled'].includes(v)
    ? 'bg-green-900 text-green-300'
    : ['allocated', 'in_progress', 'scheduled'].includes(v)
      ? 'bg-blue-900 text-blue-300'
      : ['pending', 'maintenance', 'open', 'expiring'].includes(v)
        ? 'bg-yellow-900 text-yellow-300'
        : ['rejected', 'retired', 'expired', 'missing'].includes(v)
          ? 'bg-red-900 text-red-300'
          : 'bg-gray-700 text-gray-300';
  return <span className={`px-2 py-1 rounded text-xs ${c}`}>{(s ?? '-').replace(/_/g, ' ')}</span>;
};

// --------------------------------------------------------------- dashboard

export interface LiveAssetStats {
  totalAssets: number;
  available: number;
  allocated: number;
  maintenance: number;
  pendingRequests: number;
  openServiceRequests: number;
  expiringAmcs: number;
  recentAllocations: AssetAllocation[];
}

export async function loadAssetStats(): Promise<LiveAssetStats> {
  const [items, requests, service, amcs, allocations] = await Promise.all([
    HrAssetsService.getAssetItems(),
    HrAssetsService.getAssetRequests(),
    HrAssetsService.getAssetMaintenance(),
    HrAssetsService.getAmcContracts(),
    HrAssetsService.getAssetAllocations(),
  ]);
  const soon = new Date(Date.now() + 60 * 86_400_000).toISOString().slice(0, 10);
  return {
    totalAssets: items.length,
    available: items.filter((i) => norm(i.status) === 'available').length,
    allocated: items.filter((i) => norm(i.status) === 'allocated').length,
    maintenance: items.filter((i) => norm(i.status) === 'maintenance').length,
    pendingRequests: requests.filter((r) => ['pending', 'approved'].includes(norm(r.status))).length,
    openServiceRequests: service.filter((m) => !['completed', 'closed', 'cancelled'].includes(norm(m.status))).length,
    expiringAmcs: amcs.filter((a) => a.endDate && day(a.endDate) >= today() && day(a.endDate) <= soon).length,
    recentAllocations: [...allocations].sort((a, b) => String(b.allocationDate ?? '').localeCompare(String(a.allocationDate ?? ''))).slice(0, 5),
  };
}

export function LiveAssetDashboard({ stats }: { stats: LiveAssetStats | null }) {
  if (!stats) return <div className="py-8 text-center text-gray-500">Loading dashboard...</div>;
  const tiles = [
    ['Total assets', stats.totalAssets, 'text-white'],
    ['Available', stats.available, 'text-green-400'],
    ['Allocated', stats.allocated, 'text-blue-400'],
    ['In maintenance', stats.maintenance, 'text-orange-400'],
    ['Open requests', stats.pendingRequests, 'text-yellow-400'],
    ['Open service requests', stats.openServiceRequests, 'text-yellow-400'],
    ['AMCs ending in 60 days', stats.expiringAmcs, 'text-red-400'],
  ] as const;
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-7 gap-3">
        {tiles.map(([label, value, color]) => (
          <div key={label} className="rounded-lg border border-gray-700 bg-gray-800 p-3">
            <p className="text-xs text-gray-400">{label}</p>
            <p className={`text-2xl font-bold ${color}`}>{value}</p>
          </div>
        ))}
      </div>
      {(stats.recentAllocations ?? []).length > 0 && (
        <div className="rounded-lg border border-gray-700 bg-gray-800 p-4">
          <h3 className="mb-3 font-semibold text-white">Recent allocations</h3>
          {(stats.recentAllocations ?? []).map((a) => (
            <div key={a.id} className="flex justify-between border-b border-gray-700 py-2 text-sm last:border-0">
              <span className="text-white">{a.employeeName} <span className="text-gray-400">· {a.assetName ?? a.assetTag}</span></span>
              <span className="text-gray-400">{day(a.allocationDate)}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

// ------------------------------------------------------------- asset items

export const IT_CLASSES = ['laptop', 'desktop', 'monitor', 'mobile'];

export function LiveAssetList({ title, items, classes, onReload }: { title: string; items: AssetItem[]; classes: string[]; onReload: () => void }) {
  const [filter, setFilter] = useState('');
  const [openId, setOpenId] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const rows = items.filter((i) => (!filter || norm(i.status) === filter));
  const label = (i: AssetItem) => [i.brand, i.model ?? i.item].filter(Boolean).join(' ') || i.assetTag || 'Asset';
  return (
    <div className="space-y-4">
      <Header title={title}>
        <StatusFilter value={filter} onChange={setFilter} values={statuses(items)} />
        <button onClick={() => setAdding(true)} className={primary}><Plus className="h-4 w-4" />Add Asset</button>
      </Header>
      {adding && (
        <FormDialog
          title="Add Asset"
          fields={[
            { key: 'assetClass', label: 'Class', options: classes },
            { key: 'assetTag', label: 'Asset tag *' },
            { key: 'brand', label: 'Brand' },
            { key: 'model', label: 'Model / item' },
            { key: 'serialNumber', label: 'Serial number' },
            { key: 'purchaseDate', label: 'Purchase date', type: 'date' },
            { key: 'cost', label: 'Cost', type: 'number' },
            { key: 'warranty', label: 'Warranty until', type: 'date' },
            { key: 'location', label: 'Location' },
          ]}
          onClose={() => setAdding(false)}
          onSubmit={async (v) => {
            if (!v.assetTag.trim()) throw new Error('Give the asset a tag');
            if (items.some((i) => norm(i.assetTag) === norm(v.assetTag))) throw new Error(`${v.assetTag} is already used`);
            await apiClient.post('/hr/asset-items', {
              assetClass: v.assetClass,
              assetTag: (v.assetTag ?? '').trim(),
              brand: v.brand || undefined,
              model: v.model || undefined,
              item: v.assetClass === 'furniture' ? v.model || undefined : undefined,
              serialNumber: v.serialNumber || undefined,
              purchaseDate: v.purchaseDate || undefined,
              cost: v.cost ? Number(v.cost) : undefined,
              warranty: v.warranty || undefined,
              location: v.location || undefined,
              status: 'available',
              condition: 'good',
            });
            onReload();
          }}
        />
      )}
      <div className="overflow-hidden rounded-lg border border-gray-700 bg-gray-800">
        <table className="w-full text-sm">
          <thead className="bg-gray-900 text-xs uppercase text-gray-400">
            <tr>{['Tag', 'Asset', 'Class', 'Status', 'Condition', 'With', ''].map((h) => <th key={h} className="px-4 py-3 text-left">{h}</th>)}</tr>
          </thead>
          <tbody className="divide-y divide-gray-700">
            {rows.length === 0 && <tr><td colSpan={7} className="px-4 py-8 text-center text-gray-500">No assets</td></tr>}
            {rows.map((i) => (
              <React.Fragment key={i.id}>
                <tr>
                  <td className="px-4 py-3 font-mono text-blue-400">{i.assetTag ?? '-'}</td>
                  <td className="px-4 py-3 text-white">{label(i)}<div className="text-xs text-gray-500">{i.serialNumber}</div></td>
                  <td className="px-4 py-3 capitalize text-gray-300">{i.assetClass}</td>
                  <td className="px-4 py-3">{pill(i.status)}</td>
                  <td className="px-4 py-3 capitalize text-gray-300">{i.condition ?? '-'}</td>
                  <td className="px-4 py-3 text-gray-300">{i.assignedTo || '-'}</td>
                  <td className="px-4 py-3">
                    <button onClick={() => setOpenId(openId === i.id ? null : i.id)} className="text-blue-400 hover:text-blue-300">{openId === i.id ? 'Hide' : 'View'}</button>
                  </td>
                </tr>
                {openId === i.id && (
                  <tr>
                    <td colSpan={7} className="bg-white px-4 py-3">
                      <div className="mb-2 grid grid-cols-2 gap-2 text-xs text-gray-600 md:grid-cols-4">
                        <span>Purchased {day(i.purchaseDate)} · {money(i.cost)}</span>
                        <span>Warranty {i.warranty ?? '-'}</span>
                        <span>Location {i.location ?? '-'}</span>
                        <span>Department {i.department ?? '-'}</span>
                      </div>
                      <AssetCustodyActions item={{ ...i, status: i.status ?? 'available' }} label={label(i)} onChanged={() => onReload()} />
                    </td>
                  </tr>
                )}
              </React.Fragment>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export function LiveVehicleList({ vehicles }: { vehicles: Vehicle[] }) {
  const [filter, setFilter] = useState('');
  const rows = vehicles.filter((v) => !filter || norm(v.status) === filter);
  return (
    <div className="space-y-4">
      <Header title="Vehicles">
        <StatusFilter value={filter} onChange={setFilter} values={statuses(vehicles)} />
        <Link href="/hr/assets/vehicles/list" className={primary}><Plus className="h-4 w-4" />Manage fleet</Link>
      </Header>
      <div className="overflow-hidden rounded-lg border border-gray-700 bg-gray-800">
        <table className="w-full text-sm">
          <thead className="bg-gray-900 text-xs uppercase text-gray-400">
            <tr>{['Number', 'Vehicle', 'Status', 'With', 'Insurance until', 'PUC until'].map((h) => <th key={h} className="px-4 py-3 text-left">{h}</th>)}</tr>
          </thead>
          <tbody className="divide-y divide-gray-700">
            {rows.length === 0 && <tr><td colSpan={6} className="px-4 py-8 text-center text-gray-500">No vehicles</td></tr>}
            {rows.map((v) => (
              <tr key={v.id}>
                <td className="px-4 py-3 font-mono text-blue-400">{v.vehicleNumber ?? v.registrationNumber ?? '-'}</td>
                <td className="px-4 py-3 text-white">{[v.make, v.model, v.year].filter(Boolean).join(' ')}</td>
                <td className="px-4 py-3">{pill(v.status)}</td>
                <td className="px-4 py-3 text-gray-300">{v.assignedTo ?? '-'}</td>
                <td className={`px-4 py-3 ${v.insuranceExpiry && day(v.insuranceExpiry) < today() ? 'text-red-400' : 'text-gray-300'}`}>{day(v.insuranceExpiry)}</td>
                <td className={`px-4 py-3 ${v.pucExpiry && day(v.pucExpiry) < today() ? 'text-red-400' : 'text-gray-300'}`}>{day(v.pucExpiry)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- requests

export function LiveAssetRequests({ requests, onReload }: { requests: AssetRequest[]; onReload: () => void }) {
  const [dialog, setDialog] = useState<null | { kind: 'new' } | { kind: 'reject' | 'handover'; req: AssetRequest }>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const approve = async (r: AssetRequest) => {
    setError(null);
    try {
      await HrAssetsService.approveAssetRequest(r.id);
      onReload();
    } catch (e) {
      setError(errorText(e, 'Could not approve'));
    }
  };
  return (
    <div className="space-y-4">
      <Header title="Asset Requests">
        <button onClick={() => setDialog({ kind: 'new' })} className={primary}><Plus className="h-4 w-4" />New Request</button>
      </Header>
      {error && <p className="text-sm text-red-400">{error}</p>}
      {dialog?.kind === 'new' && (
        <FormDialog
          title="New Asset Request"
          fields={[
            { key: 'requester', label: 'For (employee) *' },
            { key: 'employeeCode', label: 'Employee code' },
            { key: 'department', label: 'Department' },
            { key: 'assetCategory', label: 'Asset *', options: ['laptop', 'desktop', 'monitor', 'mobile', 'furniture', 'other'] },
            { key: 'assetName', label: 'Specification' },
            { key: 'quantity', label: 'Quantity', type: 'number' },
            { key: 'priority', label: 'Priority', options: ['medium', 'high', 'urgent', 'low'] },
            { key: 'purpose', label: 'Why is it needed? *' },
          ]}
          initial={{ quantity: '1' }}
          onClose={() => setDialog(null)}
          onSubmit={async (v) => {
            if (!v.requester.trim() || !v.purpose.trim()) throw new Error('Say who it is for and why');
            await HrAssetsService.fileAssetRequest({
              requester: v.requester,
              employeeCode: v.employeeCode || undefined,
              department: v.department || undefined,
              assetCategory: v.assetCategory,
              assetName: v.assetName || undefined,
              quantity: Number(v.quantity) || 1,
              priority: v.priority,
              purpose: v.purpose,
            });
            onReload();
          }}
        />
      )}
      {dialog?.kind === 'reject' && (
        <FormDialog
          title={`Reject ${dialog.req.requestId ?? 'request'}`}
          fields={[{ key: 'reason', label: 'Reason *' }]}
          onClose={() => setDialog(null)}
          onSubmit={async (v) => {
            await HrAssetsService.rejectAssetRequest(dialog.req.id, v.reason);
            onReload();
          }}
        />
      )}
      {dialog?.kind === 'handover' && (
        <FormDialog
          title={`Hand over for ${dialog.req.requestId ?? 'request'}`}
          fields={[
            { key: 'tags', label: 'Asset tag(s), comma separated *' },
            { key: 'expectedReturnDate', label: 'Expected return', type: 'date' },
          ]}
          onClose={() => setDialog(null)}
          onSubmit={async (v) => {
            await HrAssetsService.fulfilAssetRequestByTags(dialog.req.id, (v.tags ?? '').split(/[,\s]+/), v.expectedReturnDate || undefined);
            onReload();
          }}
        />
      )}
      <div className="space-y-3">
        {requests.length === 0 && <p className="py-8 text-center text-gray-500">No asset requests</p>}
        {requests.map((r) => (
          <div key={r.id} className="rounded-lg border border-gray-700 bg-gray-800 p-4">
            <div className="flex items-start justify-between">
              <div>
                <div className="mb-1 flex items-center gap-2">
                  <span className="font-mono text-sm text-blue-400">{r.requestId ?? '-'}</span>
                  {pill(r.status)}
                  <span className="text-xs text-gray-400">{r.priority}</span>
                </div>
                <p className="font-medium text-white">{r.quantity ?? 1} × {r.assetCategory}{r.assetName ? ` (${r.assetName})` : ''}</p>
                <p className="text-sm text-gray-400">{r.requester} · {r.department ?? '-'} · {day(r.requestDate)}</p>
              </div>
              <div className="flex gap-3 text-sm">
                {norm(r.status) === 'pending' && <button onClick={() => approve(r)} className="text-green-400 hover:text-green-300">Approve</button>}
                {['pending', 'approved'].includes(norm(r.status)) && <button onClick={() => setDialog({ kind: 'reject', req: r })} className="text-red-400 hover:text-red-300">Reject</button>}
                {norm(r.status) === 'approved' && <button onClick={() => setDialog({ kind: 'handover', req: r })} className="text-blue-400 hover:text-blue-300">Hand over</button>}
                <button onClick={() => setOpenId(openId === r.id ? null : r.id)} className="text-gray-300 hover:text-white">{openId === r.id ? 'Hide' : 'View'}</button>
              </div>
            </div>
            {openId === r.id && (
              <div className="mt-3 grid grid-cols-2 gap-2 border-t border-gray-700 pt-3 text-sm text-gray-300 md:grid-cols-4">
                <span>Purpose: {r.purpose ?? '-'}</span>
                <span>Approver: {r.approver ?? '-'}</span>
                <span>Decided: {day(r.approvalDate)}</span>
                <span>Fulfilled: {day(r.fulfillmentDate)}</span>
                {r.remarks && <span className="col-span-full">Remarks: {r.remarks}</span>}
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

// ------------------------------------------------------------- maintenance

export function LiveServiceRequests({ rows, onReload }: { rows: AssetMaintenance[]; onReload: () => void }) {
  const [adding, setAdding] = useState(false);
  const [openId, setOpenId] = useState<string | null>(null);
  const [filter, setFilter] = useState('');
  const shown = rows.filter((r) => !filter || norm(r.status) === filter);
  return (
    <div className="space-y-4">
      <Header title="Service Requests">
        <StatusFilter value={filter} onChange={setFilter} values={statuses(rows)} />
        <button onClick={() => setAdding(true)} className={primary}><Plus className="h-4 w-4" />New Request</button>
      </Header>
      {adding && (
        <FormDialog
          title="New Service Request"
          fields={[
            { key: 'assetTag', label: 'Asset tag *' },
            { key: 'issueType', label: 'Issue', options: ['hardware', 'software', 'damage', 'performance', 'other'] },
            { key: 'issueDescription', label: 'What is wrong? *' },
            { key: 'priority', label: 'Priority', options: ['medium', 'high', 'critical', 'low'] },
            { key: 'reportedBy', label: 'Reported by' },
          ]}
          onClose={() => setAdding(false)}
          onSubmit={async (v) => {
            if (!v.assetTag.trim() || !v.issueDescription.trim()) throw new Error('Asset tag and the problem are required');
            const items = await HrAssetsService.getAssetItems();
            const item = items.find((i) => norm(i.assetTag) === norm((v.assetTag ?? '').trim()));
            if (!item) throw new Error(`No asset is tagged ${v.assetTag}`);
            await HrAssetsService.createAssetMaintenance({
              recordType: 'request',
              assetTag: item.assetTag,
              assetName: [item.brand, item.model ?? item.item].filter(Boolean).join(' '),
              assetCategory: item.assetClass,
              issueType: v.issueType,
              issueDescription: v.issueDescription,
              priority: v.priority,
              reportedBy: v.reportedBy || undefined,
              reportedDate: today(),
              requestDate: today(),
              status: 'open',
            });
            onReload();
          }}
        />
      )}
      <div className="space-y-3">
        {shown.length === 0 && <p className="py-8 text-center text-gray-500">No service requests</p>}
        {shown.map((m) => (
          <div key={m.id} className="rounded-lg border border-gray-700 bg-gray-800 p-4">
            <div className="flex items-start justify-between">
              <div>
                <div className="mb-1 flex items-center gap-2">
                  <Wrench className="h-4 w-4 text-orange-400" />
                  <span className="font-mono text-sm text-blue-400">{m.requestId ?? m.ticketId ?? m.assetTag}</span>
                  {pill(m.status)}
                </div>
                <p className="text-white">{m.assetName ?? m.assetTag} · {m.issueType}</p>
                <p className="text-sm text-gray-400">{m.issueDescription}</p>
              </div>
              <button onClick={() => setOpenId(openId === m.id ? null : m.id)} className="text-sm text-blue-400 hover:text-blue-300">{openId === m.id ? 'Hide' : 'View'}</button>
            </div>
            {openId === m.id && (
              <div className="mt-3 grid grid-cols-2 gap-2 border-t border-gray-700 pt-3 text-sm text-gray-300 md:grid-cols-4">
                <span>Reported {day(m.reportedDate ?? m.requestDate)} by {m.reportedBy ?? m.requestedBy ?? '-'}</span>
                <span>Assigned: {m.assignedTo ?? '-'}</span>
                <span>Vendor: {m.vendor ?? '-'}</span>
                <span>Estimate: {money(m.estimatedCost)}</span>
                <span>Expected: {day(m.expectedDate)}</span>
                <span>Completed: {day(m.completionDate)}</span>
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

// --------------------------------------------------------------------- AMC

export function LiveAmcContracts({ contracts, onReload }: { contracts: AmcContract[]; onReload: () => void }) {
  const [adding, setAdding] = useState(false);
  return (
    <div className="space-y-4">
      <Header title="AMC Contracts">
        <button onClick={() => setAdding(true)} className={primary}><Plus className="h-4 w-4" />Add Contract</button>
      </Header>
      {adding && (
        <FormDialog
          title="Add AMC Contract"
          fields={[
            { key: 'vendor', label: 'Vendor *' },
            { key: 'assetCategory', label: 'Covers', options: ['laptop', 'desktop', 'monitor', 'mobile', 'furniture', 'vehicle', 'other'] },
            { key: 'numberOfAssets', label: 'Number of assets', type: 'number' },
            { key: 'startDate', label: 'Start *', type: 'date' },
            { key: 'endDate', label: 'End *', type: 'date' },
            { key: 'contractValue', label: 'Value', type: 'number' },
            { key: 'responseTime', label: 'Response time' },
            { key: 'contactPerson', label: 'Vendor contact' },
          ]}
          onClose={() => setAdding(false)}
          onSubmit={async (v) => {
            if (!v.vendor.trim() || !v.startDate || !v.endDate) throw new Error('Vendor and contract dates are required');
            if (v.endDate <= v.startDate) throw new Error('The contract must end after it starts');
            await HrAssetsService.createAmcContract({
              vendor: v.vendor,
              assetCategory: v.assetCategory,
              numberOfAssets: v.numberOfAssets ? Number(v.numberOfAssets) : undefined,
              startDate: v.startDate,
              endDate: v.endDate,
              renewalDate: v.endDate,
              contractValue: v.contractValue ? Number(v.contractValue) : undefined,
              responseTime: v.responseTime || undefined,
              contactPerson: v.contactPerson || undefined,
              status: v.startDate > today() ? 'upcoming' : 'active',
            });
            onReload();
          }}
        />
      )}
      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
        {contracts.length === 0 && <p className="col-span-full py-8 text-center text-gray-500">No AMC contracts</p>}
        {contracts.map((c) => {
          const ended = c.endDate && day(c.endDate) < today();
          return (
            <div key={c.id} className="rounded-lg border border-gray-700 bg-gray-800 p-4">
              <div className="mb-1 flex items-center justify-between">
                <span className="font-medium text-white">{c.vendor}</span>
                {pill(ended ? 'expired' : c.status)}
              </div>
              <p className="text-sm text-gray-400">{c.contractId ?? ''} · {c.assetCategory} · {c.numberOfAssets ?? '-'} assets</p>
              <p className="text-sm text-gray-300">{day(c.startDate)} to {day(c.endDate)} · {money(c.contractValue)}</p>
            </div>
          );
        })}
      </div>
    </div>
  );
}

// -------------------------------------------------------------- stock audit

export function LiveStockAudits({ audits, onReload }: { audits: AssetAudit[]; onReload: () => void }) {
  const [dialog, setDialog] = useState<null | { kind: 'new' } | { kind: 'complete'; audit: AssetAudit }>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  return (
    <div className="space-y-4">
      <Header title="Stock Audits">
        <button onClick={() => setDialog({ kind: 'new' })} className={primary}><Plus className="h-4 w-4" />New Audit</button>
      </Header>
      {dialog?.kind === 'new' && (
        <FormDialog
          title="Schedule Stock Audit"
          fields={[
            { key: 'auditDate', label: 'Audit date *', type: 'date' },
            { key: 'auditType', label: 'Type', options: ['physical', 'cycle', 'spot'] },
            { key: 'location', label: 'Location' },
            { key: 'auditor', label: 'Auditor *' },
          ]}
          onClose={() => setDialog(null)}
          onSubmit={async (v) => {
            if (!v.auditDate || !v.auditor.trim()) throw new Error('Date and auditor are required');
            const items = await HrAssetsService.getAssetItems();
            const inScope = items.filter((i) => !v.location || norm(i.location) === norm(v.location));
            await HrAssetsService.createAssetAudit({
              auditDate: v.auditDate,
              auditType: v.auditType,
              location: v.location || undefined,
              auditor: v.auditor,
              totalAssets: inScope.length,
              status: 'scheduled',
            });
            onReload();
          }}
        />
      )}
      {dialog?.kind === 'complete' && (
        <FormDialog
          title={`Record audit ${dialog.audit.auditId ?? ''}`}
          fields={[
            { key: 'verified', label: 'Verified *', type: 'number' },
            { key: 'missing', label: 'Missing', type: 'number' },
            { key: 'damaged', label: 'Damaged', type: 'number' },
            { key: 'remarks', label: 'Remarks' },
          ]}
          initial={{ verified: String(dialog.audit.totalAssets ?? 0), missing: '0', damaged: '0' }}
          onClose={() => setDialog(null)}
          onSubmit={async (v) => {
            const verified = Number(v.verified || 0);
            const missing = Number(v.missing || 0);
            const damaged = Number(v.damaged || 0);
            const total = Number(dialog.audit.totalAssets ?? 0);
            if ([verified, missing, damaged].some((n) => n < 0)) throw new Error('Counts cannot be negative');
            if (total && verified + missing > total) throw new Error(`Verified plus missing cannot exceed the ${total} assets in scope`);
            if (damaged > verified) throw new Error('Damaged assets must be among the verified ones');
            await HrAssetsService.updateAssetAudit(dialog.audit.id, { verified, missing, damaged, remarks: v.remarks || undefined, status: 'completed', completionDate: today() });
            onReload();
          }}
        />
      )}
      <div className="space-y-3">
        {audits.length === 0 && <p className="py-8 text-center text-gray-500">No stock audits</p>}
        {audits.map((a) => (
          <div key={a.id} className="rounded-lg border border-gray-700 bg-gray-800 p-4">
            <div className="flex items-start justify-between">
              <div>
                <div className="mb-1 flex items-center gap-2">
                  <Package className="h-4 w-4 text-blue-400" />
                  <span className="font-mono text-sm text-blue-400">{a.auditId ?? '-'}</span>
                  {pill(a.status)}
                </div>
                <p className="text-white">{day(a.auditDate)} · {a.auditType} · {a.location ?? 'All locations'}</p>
                <p className="text-sm text-gray-400">Auditor {a.auditor ?? '-'} · {a.totalAssets ?? 0} assets in scope</p>
              </div>
              <div className="flex gap-3 text-sm">
                {norm(a.status) !== 'completed' && (
                  <button onClick={() => setDialog({ kind: 'complete', audit: a })} className="flex items-center gap-1 text-green-400 hover:text-green-300"><CheckCircle className="h-4 w-4" />Record results</button>
                )}
                <button onClick={() => setOpenId(openId === a.id ? null : a.id)} className="text-blue-400 hover:text-blue-300">{openId === a.id ? 'Hide' : 'View'}</button>
              </div>
            </div>
            {openId === a.id && (
              <div className="mt-3 flex gap-4 border-t border-gray-700 pt-3 text-sm">
                <span className="text-green-400">{a.verified ?? 0} verified</span>
                <span className="text-red-400">{a.missing ?? 0} missing</span>
                <span className="text-orange-400">{a.damaged ?? 0} damaged</span>
                <span className="flex items-center gap-1 text-gray-400"><Clock className="h-4 w-4" />{a.completionDate ? `Completed ${day(a.completionDate)}` : 'Not yet completed'}</span>
                {a.remarks && <span className="text-gray-300">{a.remarks}</span>}
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
