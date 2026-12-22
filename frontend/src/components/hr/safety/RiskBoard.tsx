'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { AlertTriangle } from 'lucide-react';
import { exportToCsv } from '@/lib/export';
import { Shell } from '@/components/sales/DialogShell';
import { apiError, CONTROL_HIERARCHY, HAZARD_CATEGORIES, HazardRecord, riskLevel, SafetyRiskService } from '@/services/safety-workflows.service';
import { BoardHeader, btn, btnGood, btnPrimary, Field, inputCls, Notices, Pill, SearchBox, StatGrid, TableShell, today, useBoardAction } from './BoardKit';

export type RiskView = 'hazards' | 'evaluation' | 'controls' | 'register';

type Dialog =
  | { kind: 'identify' }
  | { kind: 'assess'; row: HazardRecord }
  | { kind: 'control'; row?: HazardRecord }
  | { kind: 'residual'; row: HazardRecord }
  | { kind: 'note'; action: 'close' | 'reopen'; row: HazardRecord };

const SEVERITY = ['Negligible', 'Minor', 'Moderate', 'Major', 'Catastrophic'];
const LIKELIHOOD = ['Rare', 'Unlikely', 'Possible', 'Likely', 'Almost certain'];
const cellTone = (score: number) =>
  ({ Low: 'bg-green-100', Medium: 'bg-yellow-100', High: 'bg-orange-200', Critical: 'bg-red-300' })[riskLevel(score)];

/**
 * Hazard identification and risk assessment (HIRA): identify, assess on the
 * 5x5 matrix, plan and implement controls along the hierarchy of controls,
 * assess residual risk and close (not by the residual assessor).
 */
export default function RiskBoard({ view, title, subtitle }: { view: RiskView; title: string; subtitle: string }) {
  const [rows, setRows] = useState<HazardRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [dialog, setDialog] = useState<Dialog | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setRows(await SafetyRiskService.list());
    } catch (e) {
      act.setError(apiError(e, 'Could not load hazards'));
    } finally {
      setLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const act = useBoardAction(load, apiError);

  useEffect(() => {
    load();
  }, [load]);

  const q = search.trim().toLowerCase();
  const filtered = useMemo(() => {
    const base =
      view === 'evaluation'
        ? rows.filter((r) => ['identified', 'assessed'].includes(r.status))
        : view === 'register'
          ? rows.filter((r) => r.status !== 'identified')
          : rows;
    return q ? base.filter((r) => `${r.code} ${r.title} ${r.category} ${r.location} ${r.owner}`.toLowerCase().includes(q)) : base;
  }, [rows, view, q]);

  const controls = useMemo(
    () =>
      filtered.flatMap((h) =>
        (h.meta?.controls ?? []).map((c, index) => ({ h, c, index })),
      ),
    [filtered],
  );

  const assessed = rows.filter((r) => r.riskScore);
  const allControls = rows.flatMap((r) => r.meta?.controls ?? []);
  const stats =
    view === 'controls'
      ? ([
          ['Controls', allControls.length],
          ['In place', allControls.filter((c) => c.implemented).length],
          ['Pending', allControls.filter((c) => !c.implemented).length],
          ['Overdue', allControls.filter((c) => !c.implemented && c.dueDate < today()).length],
        ] as const)
      : ([
          ['Hazards', rows.length],
          ['Awaiting assessment', rows.filter((r) => r.status === 'identified').length],
          ['High / critical (open)', rows.filter((r) => r.status !== 'closed' && ['High', 'Critical'].includes(r.riskLevel ?? '')).length],
          ['Closed', rows.filter((r) => r.status === 'closed').length],
        ] as const);

  const matrix = useMemo(() => {
    const m: Record<string, number> = {};
    for (const r of assessed) m[`${r.severity}-${r.likelihood}`] = (m[`${r.severity}-${r.likelihood}`] ?? 0) + 1;
    return m;
  }, [assessed]);

  const exportRows = () =>
    view === 'controls'
      ? exportToCsv(
          'risk-controls',
          controls.map(({ h, c }) => ({ hazard: h.code ?? '', title: h.title, control: c.control, hierarchy: c.hierarchy, owner: c.owner, due: c.dueDate, implemented: c.implemented ? 'yes' : 'no', implementedBy: c.implementedBy ?? '' })),
        )
      : exportToCsv(
          'risk-register',
          filtered.map((r) => ({
            code: r.code ?? '',
            hazard: r.title,
            category: r.category ?? '',
            location: r.location ?? '',
            severity: r.severity ?? '',
            likelihood: r.likelihood ?? '',
            initialScore: r.riskScore ?? '',
            initialLevel: r.riskLevel ?? '',
            controls: r.controlMeasures ?? '',
            residualScore: r.meta?.residual?.score ?? '',
            residualLevel: r.meta?.residual?.level ?? '',
            owner: r.owner ?? '',
            status: r.status,
          })),
        );

  const remove = (r: HazardRecord) => {
    if (!window.confirm(`Delete ${r.code}?`)) return;
    act.run(() => SafetyRiskService.remove(r.id), `${r.code} deleted`);
  };

  const rowActions = (r: HazardRecord) => {
    const ctrls = r.meta?.controls ?? [];
    const ready = r.status === 'assessed' && ctrls.length > 0 && ctrls.every((c) => c.implemented);
    return (
      <div className="flex flex-wrap gap-1">
        {['identified', 'assessed'].includes(r.status) && (
          <button className={r.status === 'identified' ? btnPrimary : btn} onClick={() => setDialog({ kind: 'assess', row: r })}>
            {r.status === 'identified' ? 'Assess' : 'Re-assess'}
          </button>
        )}
        {r.status === 'assessed' && view !== 'hazards' && (
          <button className={btn} onClick={() => setDialog({ kind: 'control', row: r })}>
            Add control
          </button>
        )}
        {ready && (
          <button className={btnPrimary} onClick={() => setDialog({ kind: 'residual', row: r })}>
            Residual risk
          </button>
        )}
        {r.status === 'controlled' && (
          <>
            <button className={btnGood} onClick={() => setDialog({ kind: 'note', action: 'close', row: r })}>
              Close
            </button>
            <button className={btn} onClick={() => setDialog({ kind: 'note', action: 'reopen', row: r })}>
              More controls
            </button>
          </>
        )}
        {r.status === 'identified' && (
          <button className={`${btn} text-red-700`} onClick={() => remove(r)}>
            Delete
          </button>
        )}
      </div>
    );
  };

  return (
    <div className="w-full h-full px-3 py-2 space-y-3">
      <BoardHeader
        icon={<AlertTriangle className="h-6 w-6 text-orange-600" />}
        title={title}
        subtitle={subtitle}
        onRefresh={load}
        onExport={exportRows}
        actionLabel={view === 'controls' ? 'Add control' : 'Identify hazard'}
        onAction={() => setDialog(view === 'controls' ? { kind: 'control' } : { kind: 'identify' })}
      />
      <StatGrid stats={stats} />

      {view === 'evaluation' && (
        <div className="bg-white border rounded-lg p-3 overflow-x-auto">
          <div className="text-sm font-medium mb-2">Risk matrix (initial risk, hazards assessed)</div>
          <table className="text-xs">
            <tbody>
              {[5, 4, 3, 2, 1].map((s) => (
                <tr key={s}>
                  <td className="pr-2 text-right text-gray-600">{SEVERITY[s - 1]}</td>
                  {[1, 2, 3, 4, 5].map((l) => (
                    <td key={l} className={`w-20 h-10 text-center border ${cellTone(s * l)}`}>
                      <div className="font-semibold">{matrix[`${s}-${l}`] ?? ''}</div>
                      <div className="text-[10px] text-gray-600">{s * l}</div>
                    </td>
                  ))}
                </tr>
              ))}
              <tr>
                <td />
                {LIKELIHOOD.map((l) => (
                  <td key={l} className="text-center text-gray-600 pt-1">
                    {l}
                  </td>
                ))}
              </tr>
            </tbody>
          </table>
        </div>
      )}

      <SearchBox value={search} onChange={setSearch} />
      <Notices error={act.error} notice={act.notice} />

      {view === 'controls' ? (
        <TableShell head={['Hazard', 'Control', 'Hierarchy', 'Owner / due', 'Status', 'Actions']} loading={loading} empty={!controls.length}>
          {controls.map(({ h, c, index }) => (
            <tr key={`${h.id}-${index}`} className="border-t align-top">
              <td className="px-3 py-2">
                <div className="font-medium">{h.title}</div>
                <div className="text-xs text-gray-500">
                  {h.code} · <Pill value={h.riskLevel} />
                </div>
              </td>
              <td className="px-3 py-2 max-w-sm">
                {c.control}
                {c.note && <div className="text-xs text-gray-500">{c.note}</div>}
              </td>
              <td className="px-3 py-2">{c.hierarchy}</td>
              <td className="px-3 py-2">
                {c.owner}
                <div className={`text-xs ${!c.implemented && c.dueDate < today() ? 'text-red-600' : 'text-gray-500'}`}>due {c.dueDate}</div>
              </td>
              <td className="px-3 py-2">
                {c.implemented ? <Pill value="In place" /> : <Pill value="Pending" />}
                {c.implementedBy && <div className="text-xs text-gray-500">by {c.implementedBy}</div>}
              </td>
              <td className="px-3 py-2">
                {!c.implemented && h.status === 'assessed' && (
                  <button className={btnGood} disabled={act.busy} onClick={() => act.run(() => SafetyRiskService.implementControl(h.id, index), 'Control marked as in place')}>
                    Mark in place
                  </button>
                )}
              </td>
            </tr>
          ))}
        </TableShell>
      ) : (
        <TableShell
          head={view === 'register' ? ['Hazard', 'Initial risk', 'Controls', 'Residual risk', 'Owner', 'Status', 'Actions'] : ['Hazard', 'Category / location', 'Identified', 'Risk', 'Owner', 'Status', 'Actions']}
          loading={loading}
          empty={!filtered.length}
        >
          {filtered.map((r) => {
            const ctrls = r.meta?.controls ?? [];
            return (
              <tr key={r.id} className="border-t align-top">
                <td className="px-3 py-2 max-w-sm">
                  <div className="font-medium">{r.title}</div>
                  <div className="text-xs text-gray-500">{r.code}</div>
                </td>
                {view === 'register' ? (
                  <>
                    <td className="px-3 py-2">
                      <Pill value={r.riskLevel} /> <span className="text-xs text-gray-500">{r.riskScore}</span>
                    </td>
                    <td className="px-3 py-2 text-xs">
                      {ctrls.filter((c) => c.implemented).length}/{ctrls.length} in place
                    </td>
                    <td className="px-3 py-2">
                      {r.meta?.residual ? (
                        <>
                          <Pill value={r.meta.residual.level} /> <span className="text-xs text-gray-500">{r.meta.residual.score}</span>
                        </>
                      ) : (
                        '—'
                      )}
                    </td>
                  </>
                ) : (
                  <>
                    <td className="px-3 py-2">
                      {r.category}
                      <div className="text-xs text-gray-500">{r.location}</div>
                    </td>
                    <td className="px-3 py-2">
                      {r.date}
                      <div className="text-xs text-gray-500">by {r.identifiedBy}</div>
                    </td>
                    <td className="px-3 py-2">
                      {r.riskScore ? (
                        <>
                          <Pill value={r.riskLevel} /> <span className="text-xs text-gray-500">{r.riskScore}</span>
                        </>
                      ) : (
                        '—'
                      )}
                    </td>
                  </>
                )}
                <td className="px-3 py-2">{r.owner ?? '—'}</td>
                <td className="px-3 py-2">
                  <Pill value={r.status} />
                </td>
                <td className="px-3 py-2">{rowActions(r)}</td>
              </tr>
            );
          })}
        </TableShell>
      )}

      {dialog?.kind === 'identify' && <IdentifyDialog busy={act.busy} error={act.error} onClose={() => setDialog(null)} onSave={(b) => act.run(() => SafetyRiskService.identify(b), `${b.title} recorded`, () => setDialog(null))} />}
      {dialog?.kind === 'assess' && (
        <ScoreDialog
          title={`Assess ${dialog.row.code}`}
          subtitle={dialog.row.title}
          withOwner
          initial={dialog.row}
          busy={act.busy}
          error={act.error}
          onClose={() => setDialog(null)}
          onSave={(b) => act.run(() => SafetyRiskService.assess(dialog.row.id, { severity: b.severity, likelihood: b.likelihood, owner: b.owner ?? '', existingControls: b.note }), `${dialog.row.code} assessed`, () => setDialog(null))}
        />
      )}
      {dialog?.kind === 'residual' && (
        <ScoreDialog
          title={`Residual risk for ${dialog.row.code}`}
          subtitle={`Initial ${dialog.row.riskLevel} (${dialog.row.riskScore}); with every control in place`}
          busy={act.busy}
          error={act.error}
          onClose={() => setDialog(null)}
          onSave={(b) => act.run(() => SafetyRiskService.residual(dialog.row.id, { severity: b.severity, likelihood: b.likelihood, note: b.note }), `${dialog.row.code} residual risk recorded`, () => setDialog(null))}
        />
      )}
      {dialog?.kind === 'control' && (
        <ControlDialog
          hazards={dialog.row ? [dialog.row] : rows.filter((r) => r.status === 'assessed')}
          busy={act.busy}
          error={act.error}
          onClose={() => setDialog(null)}
          onSave={(id, b) => act.run(() => SafetyRiskService.addControl(id, b), 'Control planned', () => setDialog(null))}
        />
      )}
      {dialog?.kind === 'note' && (
        <NoteDialog
          title={dialog.action === 'close' ? `Close ${dialog.row.code}` : `Re-open ${dialog.row.code} for more controls`}
          busy={act.busy}
          error={act.error}
          onClose={() => setDialog(null)}
          onSave={(note) =>
            act.run(
              () => (dialog.action === 'close' ? SafetyRiskService.close(dialog.row.id, note) : SafetyRiskService.reopen(dialog.row.id, note)),
              `${dialog.row.code} ${dialog.action === 'close' ? 'closed' : 're-opened'}`,
              () => setDialog(null),
            )
          }
        />
      )}
    </div>
  );
}

type P<T> = { busy: boolean; error: string | null; onClose: () => void; onSave: (b: T) => void };

function IdentifyDialog(p: P<{ title: string; category: string; location: string; department?: string; description?: string; activity?: string }>) {
  const [f, setF] = useState({ title: '', category: HAZARD_CATEGORIES[0], location: '', department: '', activity: '', description: '' });
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => setF({ ...f, [k]: e.target.value });
  return (
    <Shell
      title="Identify hazard"
      onClose={p.onClose}
      busy={p.busy}
      error={p.error}
      submitLabel="Record hazard"
      onSubmit={() =>
        p.onSave({
          title: (f.title ?? '').trim(),
          category: f.category,
          location: (f.location ?? '').trim(),
          department: (f.department ?? '').trim() || undefined,
          activity: (f.activity ?? '').trim() || undefined,
          description: (f.description ?? '').trim() || undefined,
        })
      }
    >
      <Field label="Hazard">
        <input className={inputCls} required value={f.title} onChange={set('title')} placeholder="e.g. Unguarded press brake" />
      </Field>
      <div className="grid grid-cols-2 gap-2">
        <Field label="Category">
          <select className={inputCls} value={f.category} onChange={set('category')}>
            {HAZARD_CATEGORIES.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
        </Field>
        <Field label="Location">
          <input className={inputCls} required value={f.location} onChange={set('location')} />
        </Field>
        <Field label="Department">
          <input className={inputCls} value={f.department} onChange={set('department')} />
        </Field>
        <Field label="Activity / task">
          <input className={inputCls} value={f.activity} onChange={set('activity')} />
        </Field>
      </div>
      <Field label="Description">
        <textarea className={inputCls} rows={2} value={f.description} onChange={set('description')} />
      </Field>
    </Shell>
  );
}

function ScoreDialog({
  title,
  subtitle,
  withOwner,
  initial,
  ...p
}: { title: string; subtitle?: string; withOwner?: boolean; initial?: HazardRecord } & P<{ severity: number; likelihood: number; owner?: string; note?: string }>) {
  const [severity, setSeverity] = useState(Number(initial?.severity) || 3);
  const [likelihood, setLikelihood] = useState(Number(initial?.likelihood) || 3);
  const [owner, setOwner] = useState(initial?.owner ?? '');
  const [note, setNote] = useState(initial?.controlMeasures ?? '');
  const score = severity * likelihood;
  return (
    <Shell
      title={title}
      subtitle={subtitle}
      onClose={p.onClose}
      busy={p.busy}
      error={p.error}
      submitLabel="Save"
      onSubmit={() => p.onSave({ severity, likelihood, owner: owner.trim() || undefined, note: note.trim() || undefined })}
    >
      <div className="grid grid-cols-2 gap-2">
        <Field label="Severity">
          <select className={inputCls} value={severity} onChange={(e) => setSeverity(Number(e.target.value))}>
            {SEVERITY.map((s, i) => (
              <option key={s} value={i + 1}>
                {i + 1} · {s}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Likelihood">
          <select className={inputCls} value={likelihood} onChange={(e) => setLikelihood(Number(e.target.value))}>
            {LIKELIHOOD.map((s, i) => (
              <option key={s} value={i + 1}>
                {i + 1} · {s}
              </option>
            ))}
          </select>
        </Field>
      </div>
      <div className="text-sm">
        Score <strong>{score}</strong> · <Pill value={riskLevel(score)} />
      </div>
      {withOwner && (
        <Field label="Risk owner">
          <input className={inputCls} required value={owner} onChange={(e) => setOwner(e.target.value)} />
        </Field>
      )}
      <Field label={withOwner ? 'Existing controls' : 'Note'}>
        <textarea className={inputCls} rows={2} value={note} onChange={(e) => setNote(e.target.value)} />
      </Field>
    </Shell>
  );
}

function ControlDialog({ hazards, busy, error, onClose, onSave }: { hazards: HazardRecord[]; busy: boolean; error: string | null; onClose: () => void; onSave: (id: string, b: { control: string; hierarchy: string; owner: string; dueDate: string }) => void }) {
  const [hazardId, setHazardId] = useState(hazards[0]?.id ?? '');
  const [f, setF] = useState({ control: '', hierarchy: 'Engineering', owner: '', dueDate: today() });
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setF({ ...f, [k]: e.target.value });
  return (
    <Shell
      title="Plan a control"
      subtitle={hazards.length ? 'Prefer elimination and engineering controls over PPE' : 'Assess a hazard first; controls are planned against assessed hazards'}
      onClose={onClose}
      busy={busy}
      error={error}
      submitLabel="Add control"
      onSubmit={() => onSave(hazardId, { control: (f.control ?? '').trim(), hierarchy: f.hierarchy, owner: (f.owner ?? '').trim(), dueDate: f.dueDate })}
    >
      <Field label="Hazard">
        <select className={inputCls} required value={hazardId} onChange={(e) => setHazardId(e.target.value)}>
          {hazards.map((h) => (
            <option key={h.id} value={h.id}>
              {h.code} {h.title} ({h.riskLevel})
            </option>
          ))}
        </select>
      </Field>
      <Field label="Control">
        <input className={inputCls} required value={f.control} onChange={set('control')} />
      </Field>
      <div className="grid grid-cols-3 gap-2">
        <Field label="Hierarchy">
          <select className={inputCls} value={f.hierarchy} onChange={set('hierarchy')}>
            {CONTROL_HIERARCHY.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
        </Field>
        <Field label="Owner">
          <input className={inputCls} required value={f.owner} onChange={set('owner')} />
        </Field>
        <Field label="Due">
          <input className={inputCls} type="date" min={today()} required value={f.dueDate} onChange={set('dueDate')} />
        </Field>
      </div>
    </Shell>
  );
}

function NoteDialog({ title, ...p }: { title: string } & P<string>) {
  const [note, setNote] = useState('');
  return (
    <Shell title={title} onClose={p.onClose} busy={p.busy} error={p.error} submitLabel="Save" onSubmit={() => p.onSave(note.trim())}>
      <Field label="Note">
        <textarea className={inputCls} rows={3} required value={note} onChange={(e) => setNote(e.target.value)} />
      </Field>
    </Shell>
  );
}
