'use client';

import React, { useState } from 'react';
import apiClient from '@/lib/api-client';
import { Field, ReasonDialog, Shell, day, errText, input } from '@/components/hr/recruitment/ui';

export interface CustodyItem {
  id: string;
  status: string;
  condition?: string | null;
  assignedTo?: string | null;
  employeeCode?: string | null;
  department?: string | null;
}

interface Allocation {
  id: string;
  allocationId: string;
  employeeName: string;
  employeeCode?: string;
  department?: string;
  allocationDate?: string;
  expectedReturnDate?: string;
  actualReturnDate?: string;
  status: string;
  condition?: string;
  allocatedBy?: string;
  remarks?: string;
}

async function call<T>(fn: () => Promise<{ data: T }>, fallback: string): Promise<T> {
  try {
    return (await fn()).data;
  } catch (err: any) {
    const d = err?.response?.data;
    const msg = Array.isArray(d?.message) ? (d.message ?? []).join('; ') : d?.message;
    throw new Error(msg || err?.message || fallback);
  }
}

const B = '/hr/asset-items';
export const assetCustody = {
  history: (id: string) => call<Allocation[]>(() => apiClient.get(`${B}/${id}/allocations`), 'Could not load the history'),
  allocate: (id: string, body: Record<string, unknown>) => call<CustodyItem>(() => apiClient.post(`${B}/${id}/allocate`, body), 'Could not allocate'),
  return: (id: string, body: Record<string, unknown>) =>
    call<{ item: CustodyItem; returnId: string }>(() => apiClient.post(`${B}/${id}/return`, body), 'Could not record the return'),
  repair: (id: string, remarks: string) => call<CustodyItem>(() => apiClient.post(`${B}/${id}/repair`, { remarks }), 'Could not send for repair'),
  repaired: (id: string) => call<CustodyItem>(() => apiClient.post(`${B}/${id}/repaired`, {}), 'Could not mark repaired'),
  retire: (id: string, reason: string) => call<CustodyItem>(() => apiClient.post(`${B}/${id}/retire`, { reason }), 'Could not retire'),
};

const btn = {
  base: 'px-4 py-2 rounded-lg font-medium text-sm disabled:opacity-50',
  outline: 'border border-gray-300 text-gray-700 hover:bg-gray-50',
};

/**
 * Allocate, return, repair and retire buttons for one asset, with the
 * allocation history behind "View Details". `onChanged` receives the item
 * as the server left it so the page can update its row.
 */
export default function AssetCustodyActions({
  item,
  label,
  onChanged,
}: {
  item: CustodyItem;
  label: string;
  onChanged: (item: CustodyItem) => void;
}) {
  const [open, setOpen] = useState<null | 'details' | 'allocate' | 'return' | 'repair' | 'retire'>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const status = String(item.status || '').toLowerCase();
  const real = /^[0-9a-f-]{36}$/i.test(item.id);

  const quick = async (fn: () => Promise<CustodyItem>) => {
    setBusy(true);
    setError(null);
    try {
      onChanged(await fn());
    } catch (e) {
      setError(errText(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-2">
        <button type="button" className={`${btn.base} ${btn.outline}`} onClick={() => setOpen('details')} disabled={!real}>
          View Details
        </button>
        {status === 'available' && (
          <>
            <button type="button" className={`${btn.base} bg-blue-600 text-white hover:bg-blue-700`} onClick={() => setOpen('allocate')} disabled={!real}>
              Allocate
            </button>
            <button type="button" className={`${btn.base} ${btn.outline}`} onClick={() => setOpen('repair')} disabled={!real}>
              Send for repair
            </button>
          </>
        )}
        {status === 'allocated' && (
          <button type="button" className={`${btn.base} bg-orange-600 text-white hover:bg-orange-700`} onClick={() => setOpen('return')} disabled={!real}>
            Return
          </button>
        )}
        {status === 'maintenance' && (
          <button
            type="button"
            className={`${btn.base} bg-green-600 text-white hover:bg-green-700`}
            disabled={busy || !real}
            onClick={() => quick(() => assetCustody.repaired(item.id))}
          >
            Mark Repaired
          </button>
        )}
        {(status === 'available' || status === 'maintenance') && (
          <button type="button" className={`${btn.base} text-red-600 hover:bg-red-50`} onClick={() => setOpen('retire')} disabled={!real}>
            Retire
          </button>
        )}
      </div>
      {error && <p className="text-xs text-red-600">{error}</p>}

      {open === 'details' && <DetailsDialog item={item} label={label} onClose={() => setOpen(null)} />}
      {open === 'allocate' && <AllocateDialog item={item} label={label} onClose={() => setOpen(null)} onDone={onChanged} />}
      {open === 'return' && <ReturnDialog item={item} label={label} onClose={() => setOpen(null)} onDone={onChanged} />}
      {open === 'repair' && (
        <ReasonDialog
          title={`Send ${label} for repair`}
          label="What needs repairing"
          submitLabel="Send for repair"
          onClose={() => setOpen(null)}
          onSubmit={async (r) => onChanged(await assetCustody.repair(item.id, r))}
        />
      )}
      {open === 'retire' && (
        <ReasonDialog
          title={`Retire ${label}`}
          submitLabel="Retire asset"
          onClose={() => setOpen(null)}
          onSubmit={async (r) => onChanged(await assetCustody.retire(item.id, r))}
        />
      )}
    </div>
  );
}

function DetailsDialog({ item, label, onClose }: { item: CustodyItem; label: string; onClose: () => void }) {
  const [rows, setRows] = useState<Allocation[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  React.useEffect(() => {
    assetCustody.history(item.id).then(setRows).catch((e) => setError(errText(e)));
  }, [item.id]);
  return (
    <Shell title={label} subtitle={`Status: ${item.status}${item.assignedTo ? ` · with ${item.assignedTo}` : ''}`} onClose={onClose} onSubmit={onClose} submitLabel="Close" busy={false} error={error} wide>
      <h4 className="text-sm font-semibold text-gray-700 mb-2">Allocation history</h4>
      {!rows && !error && <p className="text-sm text-gray-500">Loading…</p>}
      {rows && rows.length === 0 && <p className="text-sm text-gray-500">Never allocated.</p>}
      {rows && rows.length > 0 && (
        <table className="w-full text-sm">
          <thead className="text-left text-xs uppercase text-gray-500">
            <tr>
              <th className="py-1">Allocation</th>
              <th className="py-1">Employee</th>
              <th className="py-1">From</th>
              <th className="py-1">Returned</th>
              <th className="py-1">Condition</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id} className="border-t border-gray-100">
                <td className="py-1">{r.allocationId}</td>
                <td className="py-1">
                  {r.employeeName}
                  {r.employeeCode ? ` (${r.employeeCode})` : ''}
                </td>
                <td className="py-1">{day(r.allocationDate)}</td>
                <td className="py-1">{r.status === 'active' ? 'With employee' : day(r.actualReturnDate)}</td>
                <td className="py-1 capitalize">{r.condition ?? '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </Shell>
  );
}

function AllocateDialog({ item, label, onClose, onDone }: { item: CustodyItem; label: string; onClose: () => void; onDone: (i: CustodyItem) => void }) {
  const [f, setF] = useState({ employeeName: '', employeeCode: '', department: item.department ?? '', designation: '', expectedReturnDate: '', remarks: '' });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement>) => setF((p) => ({ ...p, [k]: e.target.value }));
  return (
    <Shell
      title={`Allocate ${label}`}
      onClose={onClose}
      submitLabel="Allocate"
      busy={busy}
      error={error}
      onSubmit={async () => {
        if (!f.employeeName.trim()) return setError('Name the employee');
        setBusy(true);
        setError(null);
        try {
          const body = Object.fromEntries(Object.entries(f).filter(([, v]) => v.trim() !== ''));
          onDone(await assetCustody.allocate(item.id, body));
          onClose();
        } catch (e) {
          setError(errText(e));
        } finally {
          setBusy(false);
        }
      }}
    >
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        <Field label="Employee name">
          <input className={input} value={f.employeeName} onChange={set('employeeName')} />
        </Field>
        <Field label="Employee code">
          <input className={input} value={f.employeeCode} onChange={set('employeeCode')} />
        </Field>
        <Field label="Department">
          <input className={input} value={f.department} onChange={set('department')} />
        </Field>
        <Field label="Designation">
          <input className={input} value={f.designation} onChange={set('designation')} />
        </Field>
        <Field label="Expected return">
          <input className={input} type="date" value={f.expectedReturnDate} onChange={set('expectedReturnDate')} />
        </Field>
        <Field label="Remarks">
          <input className={input} value={f.remarks} onChange={set('remarks')} />
        </Field>
      </div>
    </Shell>
  );
}

function ReturnDialog({ item, label, onClose, onDone }: { item: CustodyItem; label: string; onClose: () => void; onDone: (i: CustodyItem) => void }) {
  const [condition, setCondition] = useState<'good' | 'fair' | 'damaged'>('good');
  const [returnReason, setReason] = useState('');
  const [remarks, setRemarks] = useState('');
  const [accessories, setAccessories] = useState('');
  const [charges, setCharges] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  return (
    <Shell
      title={`Return ${label}`}
      subtitle={item.assignedTo ? `From ${item.assignedTo}` : undefined}
      onClose={onClose}
      submitLabel="Record return"
      busy={busy}
      error={error}
      onSubmit={async () => {
        if (condition === 'damaged' && !remarks.trim()) return setError('Describe the damage');
        setBusy(true);
        setError(null);
        try {
          const res = await assetCustody.return(item.id, {
            condition,
            returnReason: returnReason || undefined,
            remarks: remarks || undefined,
            accessories: accessories || undefined,
            damageCharges: charges ? Number(charges) : undefined,
          });
          onDone(res.item);
          onClose();
        } catch (e) {
          setError(errText(e));
        } finally {
          setBusy(false);
        }
      }}
    >
      <Field label="Condition on return">
        <select className={input} value={condition} onChange={(e) => setCondition(e.target.value as any)}>
          <option value="good">Good</option>
          <option value="fair">Fair (normal wear)</option>
          <option value="damaged">Damaged (goes to maintenance)</option>
        </select>
      </Field>
      <Field label="Reason for return">
        <input className={input} value={returnReason} onChange={(e) => setReason(e.target.value)} placeholder="Exit, upgrade, project end…" />
      </Field>
      <Field label="Accessories returned">
        <input className={input} value={accessories} onChange={(e) => setAccessories(e.target.value)} placeholder="Charger, bag…" />
      </Field>
      <Field label={condition === 'damaged' ? 'Damage description' : 'Inspection notes'}>
        <textarea className={input} rows={2} value={remarks} onChange={(e) => setRemarks(e.target.value)} />
      </Field>
      {condition === 'damaged' && (
        <Field label="Damage charges (INR)">
          <input className={input} type="number" min="0" value={charges} onChange={(e) => setCharges(e.target.value)} />
        </Field>
      )}
    </Shell>
  );
}
