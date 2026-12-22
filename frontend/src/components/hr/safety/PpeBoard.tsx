'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { HardHat } from 'lucide-react';
import { exportToCsv } from '@/lib/export';
import { Shell } from '@/components/sales/DialogShell';
import { EmployeeOption, HrLoansService } from '@/services/hr-loans.service';
import { apiError, PPE_CATEGORIES, PPE_CONDITIONS, PpeRecord, SafetyPpeService } from '@/services/safety-workflows.service';
import { BoardHeader, btn, btnGood, btnPrimary, Field, inputCls, Notices, Pill, SearchBox, StatGrid, TableShell, today, useBoardAction } from './BoardKit';

export type PpeView = 'inventory' | 'issuance' | 'tracking';

type Dialog =
  | { kind: 'item'; row?: PpeRecord }
  | { kind: 'receive'; row: PpeRecord }
  | { kind: 'issue'; stock?: PpeRecord }
  | { kind: 'return'; row: PpeRecord }
  | { kind: 'replace'; row: PpeRecord }
  | { kind: 'lost'; row: PpeRecord }
  | { kind: 'condition'; row: PpeRecord };

const empName = (e: EmployeeOption) => e.fullName || `${e.firstName ?? ''} ${e.lastName ?? ''}`.trim() || e.employeeCode;

/**
 * PPE store and issue register. inventory: stock items, receipts and reorder
 * levels; issuance: issue PPE from stock and see recent issues; tracking: PPE
 * with employees, condition checks, returns, replacements and losses.
 */
export default function PpeBoard({ view, title, subtitle }: { view: PpeView; title: string; subtitle: string }) {
  const [stock, setStock] = useState<PpeRecord[]>([]);
  const [issues, setIssues] = useState<PpeRecord[]>([]);
  const [employees, setEmployees] = useState<EmployeeOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [showClosed, setShowClosed] = useState(view === 'issuance');
  const [dialog, setDialog] = useState<Dialog | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [s, i] = await Promise.all([SafetyPpeService.list('stock'), SafetyPpeService.list('issue')]);
      setStock(s);
      setIssues(i);
    } catch (e) {
      act.setError(apiError(e, 'Could not load PPE'));
    } finally {
      setLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const act = useBoardAction(load, apiError);

  useEffect(() => {
    load();
    HrLoansService.employees().then(setEmployees).catch(() => setEmployees([]));
  }, [load]);

  const q = search.trim().toLowerCase();
  const shownStock = useMemo(
    () => (q ? stock.filter((r) => `${r.itemCode} ${r.itemName} ${r.category} ${r.supplier}`.toLowerCase().includes(q)) : stock),
    [stock, q],
  );
  const shownIssues = useMemo(() => {
    const rows = showClosed ? issues : issues.filter((r) => r.status === 'issued');
    const filtered = q ? rows.filter((r) => `${r.itemCode} ${r.itemName} ${r.employeeName} ${r.department}`.toLowerCase().includes(q)) : rows;
    return view === 'issuance' ? filtered.slice(0, 25) : filtered;
  }, [issues, showClosed, q, view]);

  const out = issues.filter((r) => r.status === 'issued');
  const stats =
    view === 'inventory'
      ? ([
          ['Items', stock.length],
          ['Units on hand', stock.reduce((t, r) => t + (r.inStock ?? 0), 0)],
          ['At or below reorder level', stock.filter((r) => r.status === 'reorder').length],
          ['Out of stock', stock.filter((r) => r.status === 'out-of-stock').length],
        ] as const)
      : ([
          ['With employees', out.length],
          ['Replacement due', out.filter((r) => r.nextReplacement && r.nextReplacement <= today()).length],
          ['Poor / damaged', out.filter((r) => ['Poor', 'Damaged'].includes(r.condition ?? '')).length],
          ['Lost (all time)', issues.filter((r) => r.status === 'lost').length],
        ] as const);

  const exportRows = () =>
    view === 'inventory'
      ? exportToCsv(
          'ppe-stock',
          shownStock.map((r) => ({
            code: r.itemCode ?? '',
            item: r.itemName,
            category: r.category ?? '',
            size: r.size ?? '',
            inStock: r.inStock ?? 0,
            reorderLevel: r.reorderLevel ?? 0,
            supplier: r.supplier ?? '',
            status: r.status,
          })),
        )
      : exportToCsv(
          'ppe-issues',
          shownIssues.map((r) => ({
            issue: r.itemCode ?? '',
            employee: r.employeeName ?? '',
            department: r.department ?? '',
            item: r.itemName,
            qty: r.quantity ?? 1,
            issued: r.issuedDate ?? '',
            replaceBy: r.nextReplacement ?? '',
            condition: r.condition ?? '',
            status: r.status,
          })),
        );

  const removeItem = (r: PpeRecord) => {
    if (!window.confirm(`Remove ${r.itemName} from the store?`)) return;
    act.run(() => SafetyPpeService.remove(r.id), `${r.itemName} removed`);
  };

  const stockTable = (
    <TableShell head={['Item', 'Category / size', 'On hand', 'Reorder at', 'Supplier', 'Status', 'Actions']} loading={loading} empty={!shownStock.length}>
      {shownStock.map((r) => (
        <tr key={r.id} className="border-t align-top">
          <td className="px-3 py-2">
            <div className="font-medium">{r.itemName}</div>
            <div className="text-xs text-gray-500">
              {r.itemCode}
              {r.meta?.replaceEveryDays ? ` · replace every ${r.meta.replaceEveryDays} days` : ''}
            </div>
          </td>
          <td className="px-3 py-2">
            {r.category ?? '—'}
            {r.size && <div className="text-xs text-gray-500">{r.size}</div>}
          </td>
          <td className="px-3 py-2 font-semibold">{r.inStock ?? 0}</td>
          <td className="px-3 py-2">{r.reorderLevel ?? 0}</td>
          <td className="px-3 py-2">
            {r.supplier ?? '—'}
            {r.meta?.leadTimeDays ? <div className="text-xs text-gray-500">{r.meta.leadTimeDays} days lead time</div> : null}
          </td>
          <td className="px-3 py-2">
            <Pill value={r.status} />
          </td>
          <td className="px-3 py-2">
            <div className="flex flex-wrap gap-1">
              <button className={btnPrimary} disabled={!(r.inStock ?? 0)} onClick={() => setDialog({ kind: 'issue', stock: r })}>
                Issue
              </button>
              <button className={btn} onClick={() => setDialog({ kind: 'receive', row: r })}>
                Receive
              </button>
              {view === 'inventory' && (
                <>
                  <button className={btn} onClick={() => setDialog({ kind: 'item', row: r })}>
                    Edit
                  </button>
                  {!(r.inStock ?? 0) && (
                    <button className={`${btn} text-red-700`} onClick={() => removeItem(r)}>
                      Remove
                    </button>
                  )}
                </>
              )}
            </div>
          </td>
        </tr>
      ))}
    </TableShell>
  );

  const issueTable = (
    <TableShell head={['Issue', 'Employee', 'Item', 'Issued / replace by', 'Condition', 'Status', 'Actions']} loading={loading} empty={!shownIssues.length}>
      {shownIssues.map((r) => {
        const due = r.status === 'issued' && !!r.nextReplacement && r.nextReplacement <= today();
        return (
          <tr key={r.id} className="border-t align-top">
            <td className="px-3 py-2 font-mono text-xs">{r.itemCode}</td>
            <td className="px-3 py-2">
              {r.employeeName}
              {r.department && <div className="text-xs text-gray-500">{r.department}</div>}
            </td>
            <td className="px-3 py-2">
              {r.itemName}
              {(r.quantity ?? 1) > 1 && <span className="text-xs text-gray-500"> × {r.quantity}</span>}
              {r.meta?.replaces && <div className="text-xs text-gray-500">replaces {r.meta.replaces}</div>}
            </td>
            <td className="px-3 py-2">
              {r.issuedDate}
              <div className={`text-xs ${due ? 'text-red-600 font-medium' : 'text-gray-500'}`}>
                {r.nextReplacement ? `replace by ${r.nextReplacement}` : 'no replacement date'}
              </div>
            </td>
            <td className="px-3 py-2">{r.condition ?? '—'}</td>
            <td className="px-3 py-2">
              <Pill value={r.status} />
              {r.meta?.closeNote && <div className="text-xs text-gray-500 max-w-xs">{r.meta.closeNote}</div>}
            </td>
            <td className="px-3 py-2">
              {r.status === 'issued' && (
                <div className="flex flex-wrap gap-1">
                  <button className={btn} onClick={() => setDialog({ kind: 'condition', row: r })}>
                    Check
                  </button>
                  <button className={btnGood} onClick={() => setDialog({ kind: 'return', row: r })}>
                    Return
                  </button>
                  <button className={btn} onClick={() => setDialog({ kind: 'replace', row: r })}>
                    Replace
                  </button>
                  <button className={`${btn} text-red-700`} onClick={() => setDialog({ kind: 'lost', row: r })}>
                    Lost
                  </button>
                </div>
              )}
            </td>
          </tr>
        );
      })}
    </TableShell>
  );

  return (
    <div className="w-full h-full px-3 py-2 space-y-3">
      <BoardHeader
        icon={<HardHat className="h-6 w-6 text-orange-600" />}
        title={title}
        subtitle={subtitle}
        onRefresh={load}
        onExport={exportRows}
        actionLabel={view === 'inventory' ? 'Add item' : 'Issue PPE'}
        onAction={() => setDialog(view === 'inventory' ? { kind: 'item' } : { kind: 'issue' })}
      />
      <StatGrid stats={stats} />
      <div className="flex flex-wrap items-center gap-3">
        <SearchBox value={search} onChange={setSearch} />
        {view !== 'inventory' && (
          <label className="text-sm flex items-center gap-1">
            <input type="checkbox" checked={showClosed} onChange={(e) => setShowClosed(e.target.checked)} /> Include returned, replaced and lost
          </label>
        )}
      </div>
      <Notices error={act.error} notice={act.notice} />

      {view === 'inventory' && stockTable}
      {view === 'issuance' && (
        <>
          <h2 className="font-semibold text-gray-800">Store</h2>
          {stockTable}
          <h2 className="font-semibold text-gray-800">Recent issues</h2>
          {issueTable}
        </>
      )}
      {view === 'tracking' && issueTable}

      {dialog?.kind === 'item' && (
        <ItemDialog
          row={dialog.row}
          busy={act.busy}
          error={act.error}
          onClose={() => setDialog(null)}
          onSave={(body) =>
            act.run(
              () => (dialog.row ? SafetyPpeService.updateItem(dialog.row.id, body) : SafetyPpeService.addItem(body)),
              dialog.row ? `${body.itemName} updated` : `${body.itemName} added to the store`,
              () => setDialog(null),
            )
          }
        />
      )}
      {dialog?.kind === 'receive' && (
        <ReceiveDialog
          row={dialog.row}
          busy={act.busy}
          error={act.error}
          onClose={() => setDialog(null)}
          onSave={(body) => act.run(() => SafetyPpeService.receive(dialog.row.id, body), `${body.quantity} ${dialog.row.itemName} received`, () => setDialog(null))}
        />
      )}
      {dialog?.kind === 'issue' && (
        <IssueDialog
          stock={stock.filter((s) => (s.inStock ?? 0) > 0)}
          initial={dialog.stock}
          employees={employees}
          busy={act.busy}
          error={act.error}
          onClose={() => setDialog(null)}
          onSave={(body, label) => act.run(() => SafetyPpeService.issue(body), `${label} issued to ${body.employeeName}`, () => setDialog(null))}
        />
      )}
      {dialog && ['return', 'replace', 'lost', 'condition'].includes(dialog.kind) && 'row' in dialog && dialog.row && (
        <CloseDialog
          kind={dialog.kind as 'return' | 'replace' | 'lost' | 'condition'}
          row={dialog.row}
          busy={act.busy}
          error={act.error}
          onClose={() => setDialog(null)}
          onSave={(condition, note) => {
            const r = dialog.row as PpeRecord;
            const k = dialog.kind;
            return act.run(
              () =>
                k === 'return'
                  ? SafetyPpeService.returnIssue(r.id, condition, note)
                  : k === 'replace'
                    ? SafetyPpeService.replace(r.id, condition, note)
                    : k === 'lost'
                      ? SafetyPpeService.lost(r.id, note)
                      : SafetyPpeService.condition(r.id, condition, note),
              k === 'return'
                ? `${r.itemCode} returned${['New', 'Good', 'Fair'].includes(condition) ? ' to stock' : ' and written off'}`
                : k === 'replace'
                  ? `${r.itemCode} replaced with a new ${r.itemName}`
                  : k === 'lost'
                    ? `${r.itemCode} written off as lost`
                    : `${r.itemCode} condition recorded`,
              () => setDialog(null),
            );
          }}
        />
      )}
    </div>
  );
}

function ItemDialog({
  row,
  busy,
  error,
  onClose,
  onSave,
}: {
  row?: PpeRecord;
  busy: boolean;
  error: string | null;
  onClose: () => void;
  onSave: (body: any) => void;
}) {
  const [f, setF] = useState({
    itemName: row?.itemName ?? '',
    category: row?.category ?? PPE_CATEGORIES[0],
    size: row?.size ?? '',
    reorderLevel: String(row?.reorderLevel ?? 5),
    openingStock: '0',
    supplier: row?.supplier ?? '',
    leadTimeDays: String(row?.meta?.leadTimeDays ?? ''),
    replaceEveryDays: String(row?.meta?.replaceEveryDays ?? ''),
    unitCost: String(row?.meta?.unitCost ?? ''),
  });
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setF({ ...f, [k]: e.target.value });
  const num = (v: string) => (v.trim() === '' ? undefined : Number(v));
  return (
    <Shell
      title={row ? `Edit ${row.itemName}` : 'Add PPE item'}
      subtitle={row ? 'Stock on hand changes only by receipts and issues' : undefined}
      onClose={onClose}
      busy={busy}
      error={error}
      submitLabel={row ? 'Save' : 'Add item'}
      onSubmit={() =>
        onSave({
          itemName: (f.itemName ?? '').trim(),
          category: f.category,
          size: (f.size ?? '').trim() || undefined,
          reorderLevel: Number(f.reorderLevel) || 0,
          ...(row ? {} : { openingStock: Number(f.openingStock) || 0 }),
          supplier: (f.supplier ?? '').trim() || undefined,
          leadTimeDays: num(f.leadTimeDays),
          replaceEveryDays: num(f.replaceEveryDays),
          unitCost: num(f.unitCost),
        })
      }
    >
      <Field label="Item">
        <input className={inputCls} required value={f.itemName} onChange={set('itemName')} placeholder="e.g. Safety helmet" />
      </Field>
      <div className="grid grid-cols-2 gap-2">
        <Field label="Category">
          <select className={inputCls} value={f.category} onChange={set('category')}>
            {PPE_CATEGORIES.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
        </Field>
        <Field label="Size">
          <input className={inputCls} value={f.size} onChange={set('size')} placeholder="optional" />
        </Field>
        <Field label="Reorder level">
          <input className={inputCls} type="number" min={0} required value={f.reorderLevel} onChange={set('reorderLevel')} />
        </Field>
        {!row && (
          <Field label="Opening stock">
            <input className={inputCls} type="number" min={0} value={f.openingStock} onChange={set('openingStock')} />
          </Field>
        )}
        <Field label="Supplier">
          <input className={inputCls} value={f.supplier} onChange={set('supplier')} />
        </Field>
        <Field label="Lead time (days)">
          <input className={inputCls} type="number" min={0} value={f.leadTimeDays} onChange={set('leadTimeDays')} />
        </Field>
        <Field label="Replace every (days)">
          <input className={inputCls} type="number" min={1} value={f.replaceEveryDays} onChange={set('replaceEveryDays')} />
        </Field>
        <Field label="Unit cost">
          <input className={inputCls} type="number" min={0} step="0.01" value={f.unitCost} onChange={set('unitCost')} />
        </Field>
      </div>
    </Shell>
  );
}

function ReceiveDialog({ row, busy, error, onClose, onSave }: { row: PpeRecord; busy: boolean; error: string | null; onClose: () => void; onSave: (b: { quantity: number; reference?: string; supplier?: string }) => void }) {
  const [quantity, setQuantity] = useState('');
  const [reference, setReference] = useState('');
  const [supplier, setSupplier] = useState(row.supplier ?? '');
  return (
    <Shell
      title={`Receive ${row.itemName}`}
      subtitle={`${row.inStock ?? 0} on hand`}
      onClose={onClose}
      busy={busy}
      error={error}
      submitLabel="Receive"
      onSubmit={() => onSave({ quantity: Number(quantity), reference: reference.trim() || undefined, supplier: supplier.trim() || undefined })}
    >
      <Field label="Quantity received">
        <input className={inputCls} type="number" min={1} required value={quantity} onChange={(e) => setQuantity(e.target.value)} />
      </Field>
      <Field label="GRN / delivery note">
        <input className={inputCls} value={reference} onChange={(e) => setReference(e.target.value)} />
      </Field>
      <Field label="Supplier">
        <input className={inputCls} value={supplier} onChange={(e) => setSupplier(e.target.value)} />
      </Field>
    </Shell>
  );
}

function IssueDialog({
  stock,
  initial,
  employees,
  busy,
  error,
  onClose,
  onSave,
}: {
  stock: PpeRecord[];
  initial?: PpeRecord;
  employees: EmployeeOption[];
  busy: boolean;
  error: string | null;
  onClose: () => void;
  onSave: (b: { stockId: string; employeeId?: string; employeeName: string; department?: string; quantity?: number; replaceBy?: string; remarks?: string }, label: string) => void;
}) {
  const [stockId, setStockId] = useState(initial?.id ?? stock[0]?.id ?? '');
  const [employeeId, setEmployeeId] = useState('');
  const [employeeName, setEmployeeName] = useState('');
  const [department, setDepartment] = useState('');
  const [quantity, setQuantity] = useState('1');
  const [replaceBy, setReplaceBy] = useState('');
  const [remarks, setRemarks] = useState('');
  const item = stock.find((s) => s.id === stockId);
  const pickEmployee = (id: string) => {
    setEmployeeId(id);
    const e = employees.find((x) => x.id === id);
    if (e) {
      setEmployeeName(empName(e));
      setDepartment((e as any).department?.name ?? (e as any).departmentName ?? '');
    }
  };
  return (
    <Shell
      title="Issue PPE"
      subtitle={item ? `${item.inStock ?? 0} ${item.itemName} in stock` : 'Nothing in stock to issue'}
      onClose={onClose}
      busy={busy}
      error={error}
      submitLabel="Issue"
      onSubmit={() =>
        onSave(
          {
            stockId,
            employeeId: employees.find((e) => e.id === employeeId)?.employeeCode ?? (employeeId || undefined),
            employeeName: employeeName.trim(),
            department: department.trim() || undefined,
            quantity: Number(quantity) || 1,
            replaceBy: replaceBy || undefined,
            remarks: remarks.trim() || undefined,
          },
          item?.itemName ?? 'PPE',
        )
      }
    >
      <Field label="Item">
        <select className={inputCls} required value={stockId} onChange={(e) => setStockId(e.target.value)}>
          {stock.map((s) => (
            <option key={s.id} value={s.id}>
              {s.itemName}
              {s.size ? ` (${s.size})` : ''} · {s.inStock} in stock
            </option>
          ))}
        </select>
      </Field>
      {employees.length > 0 && (
        <Field label="Employee">
          <select className={inputCls} value={employeeId} onChange={(e) => pickEmployee(e.target.value)}>
            <option value="">— pick or type below —</option>
            {employees.map((e) => (
              <option key={e.id} value={e.id}>
                {empName(e)} ({e.employeeCode})
              </option>
            ))}
          </select>
        </Field>
      )}
      <div className="grid grid-cols-2 gap-2">
        <Field label="Employee name">
          <input className={inputCls} required value={employeeName} onChange={(e) => setEmployeeName(e.target.value)} />
        </Field>
        <Field label="Department">
          <input className={inputCls} value={department} onChange={(e) => setDepartment(e.target.value)} />
        </Field>
        <Field label="Quantity">
          <input className={inputCls} type="number" min={1} max={item?.inStock ?? 1} value={quantity} onChange={(e) => setQuantity(e.target.value)} />
        </Field>
        <Field label="Replace by">
          <input className={inputCls} type="date" min={today()} value={replaceBy} onChange={(e) => setReplaceBy(e.target.value)} />
        </Field>
      </div>
      <p className="text-xs text-gray-500">Leave “Replace by” empty to use the item’s replacement interval.</p>
      <Field label="Remarks">
        <input className={inputCls} value={remarks} onChange={(e) => setRemarks(e.target.value)} />
      </Field>
    </Shell>
  );
}

function CloseDialog({
  kind,
  row,
  busy,
  error,
  onClose,
  onSave,
}: {
  kind: 'return' | 'replace' | 'lost' | 'condition';
  row: PpeRecord;
  busy: boolean;
  error: string | null;
  onClose: () => void;
  onSave: (condition: string, note: string) => void;
}) {
  const [condition, setCondition] = useState(kind === 'replace' ? 'Damaged' : 'Good');
  const [note, setNote] = useState('');
  const title = { return: 'Return PPE', replace: 'Replace PPE', lost: 'Report lost PPE', condition: 'Condition check' }[kind];
  const hint = {
    return: 'New, good or fair items go back into stock; poor or damaged ones are written off.',
    replace: 'The old item is returned (written off if poor or damaged) and a new one is issued from stock.',
    lost: 'Lost PPE is written off; issue a replacement from the store.',
    condition: 'Record what you saw on the routine PPE check.',
  }[kind];
  return (
    <Shell
      title={`${title}: ${row.itemCode}`}
      subtitle={`${row.itemName} with ${row.employeeName}`}
      onClose={onClose}
      busy={busy}
      error={error}
      submitLabel={title}
      onSubmit={() => onSave(condition, note.trim())}
    >
      <p className="text-sm text-gray-600">{hint}</p>
      {kind !== 'lost' && (
        <Field label="Condition">
          <select className={inputCls} value={condition} onChange={(e) => setCondition(e.target.value)}>
            {PPE_CONDITIONS.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
        </Field>
      )}
      <Field label={kind === 'replace' ? 'Reason' : kind === 'lost' ? 'How was it lost?' : 'Note'}>
        <textarea className={inputCls} rows={2} required={kind === 'replace' || kind === 'lost'} value={note} onChange={(e) => setNote(e.target.value)} />
      </Field>
    </Shell>
  );
}
