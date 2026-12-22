'use client';

import { useEffect, useState } from 'react';
import { X, Search, Trash2, Loader2, AlertTriangle } from 'lucide-react';
import {
  DEMAND_METHODS,
  demandPlanService,
  type DemandMethod,
  type DemandPlanInput,
  type DemandPlanItem,
  type DemandPlanRow,
  type ForecastRun,
} from '@/services/production/demand-plan.service';

const errorText = (e: unknown) => {
  const m = (e as any)?.response?.data?.message;
  return Array.isArray(m) ? m.join(', ') : m || (e instanceof Error ? e.message : 'Request failed');
};

const firstOfNextMonth = () => {
  const d = new Date();
  const n = new Date(d.getFullYear(), d.getMonth() + 1, 1);
  return `${n.getFullYear()}-${String(n.getMonth() + 1).padStart(2, '0')}-01`;
};

function Shell({ title, onClose, children, footer, wide = false }: { title: string; onClose: () => void; children: React.ReactNode; footer?: React.ReactNode; wide?: boolean }) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-3">
      <div className={`flex max-h-[90vh] w-full flex-col overflow-hidden rounded-lg bg-white shadow-xl ${wide ? 'max-w-5xl' : 'max-w-2xl'}`}>
        <div className="flex items-center justify-between border-b border-gray-200 px-4 py-3">
          <h2 className="text-lg font-semibold text-gray-900">{title}</h2>
          <button onClick={onClose} className="rounded p-1 text-gray-500 hover:bg-gray-100" aria-label="Close">
            <X className="h-5 w-5" />
          </button>
        </div>
        <div className="flex-1 space-y-3 overflow-y-auto p-4">{children}</div>
        {footer && <div className="flex justify-end gap-2 border-t border-gray-200 bg-gray-50 px-4 py-3">{footer}</div>}
      </div>
    </div>
  );
}

/** Create or edit a demand plan: method, horizon, start month and the items it covers. */
export function DemandPlanFormModal({ plan, onClose, onSaved }: { plan: DemandPlanRow | null; onClose: () => void; onSaved: () => void }) {
  const [name, setName] = useState(plan?.name ?? '');
  const [description, setDescription] = useState(plan?.description ?? '');
  const [method, setMethod] = useState<DemandMethod>(plan?.forecastMethod ?? 'moving_average');
  const [horizon, setHorizon] = useState(String(plan?.planningHorizonMonths ?? 6));
  const [startDate, setStartDate] = useState(plan?.startDate ? String(plan.startDate).slice(0, 10) : firstOfNextMonth());
  const [confidence, setConfidence] = useState(String(plan?.confidenceLevel ?? 95));
  const [items, setItems] = useState<DemandPlanItem[]>(() => {
    // One row per item (manual plans keep their per-period quantities separately).
    const seen = new Set<string>();
    return (plan?.demandItems ?? []).filter((i) => (seen.has(i.itemId) ? false : (seen.add(i.itemId), true)));
  });
  const [query, setQuery] = useState('');
  const [hits, setHits] = useState<{ id: string; itemCode: string; itemName: string }[]>([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (query.trim().length < 2) {
      setHits([]);
      return;
    }
    let cancelled = false;
    const t = setTimeout(() => {
      demandPlanService.searchItems(query.trim()).then((r) => { if (!cancelled) setHits(r); }).catch(() => { if (!cancelled) setHits([]); });
    }, 250);
    return () => { cancelled = true; clearTimeout(t); };
  }, [query]);

  const addItem = (i: { id: string; itemCode: string; itemName: string }) => {
    if (items.some((x) => x.itemId === i.id)) return;
    setItems([...items, { itemId: i.id, itemCode: i.itemCode, itemName: i.itemName, forecastQuantity: 0, actualQuantity: 0, variance: 0, period: '' }]);
    setQuery('');
    setHits([]);
  };

  const horizonN = Number(horizon);
  const valid = name.trim() && startDate && horizonN >= 1 && horizonN <= 60 && items.length > 0;

  const save = async () => {
    if (!valid || saving) return;
    setSaving(true);
    setError(null);
    const body: DemandPlanInput = {
      name: name.trim(),
      description: description.trim() || undefined,
      forecastMethod: method,
      planningHorizonMonths: horizonN,
      startDate,
      confidenceLevel: Number(confidence) || 95,
      demandItems: plan?.forecastMethod === 'manual' && method === 'manual' ? plan.demandItems ?? items : items,
    };
    try {
      if (plan) await demandPlanService.update(plan.id, body);
      else await demandPlanService.create(body);
      onSaved();
    } catch (e) {
      setError(errorText(e));
    } finally {
      setSaving(false);
    }
  };

  const min = DEMAND_METHODS.find((m) => m.value === method)?.minHistory;

  return (
    <Shell
      title={plan ? `Edit ${plan.planNumber}` : 'New demand plan'}
      onClose={onClose}
      footer={
        <>
          <button onClick={onClose} className="rounded-lg border border-gray-300 px-4 py-2 text-sm hover:bg-gray-100">Cancel</button>
          <button onClick={save} disabled={!valid || saving} className="rounded-lg bg-blue-600 px-4 py-2 text-sm text-white hover:bg-blue-700 disabled:opacity-50">
            {saving ? 'Saving…' : plan ? 'Save changes' : 'Create plan'}
          </button>
        </>
      }
    >
      {error && <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">{error}</div>}
      <div className="grid grid-cols-2 gap-3">
        <label className="col-span-2 text-sm font-medium text-gray-700">
          Name *
          <input value={name} onChange={(e) => setName(e.target.value)} className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2" />
        </label>
        <label className="col-span-2 text-sm font-medium text-gray-700">
          Description
          <textarea value={description} onChange={(e) => setDescription(e.target.value)} rows={2} className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2" />
        </label>
        <label className="text-sm font-medium text-gray-700">
          Method
          <select value={method} onChange={(e) => setMethod(e.target.value as DemandMethod)} className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2">
            {DEMAND_METHODS.map((m) => (
              <option key={m.value} value={m.value}>{m.label}</option>
            ))}
          </select>
          <span className="mt-1 block text-xs font-normal text-gray-500">
            {min ? `Needs at least ${min} months of issue history per item.` : 'Uses the quantities you enter; no history needed.'}
          </span>
        </label>
        <label className="text-sm font-medium text-gray-700">
          First forecast month *
          <input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2" />
        </label>
        <label className="text-sm font-medium text-gray-700">
          Horizon (months, 1-60) *
          <input type="number" min={1} max={60} value={horizon} onChange={(e) => setHorizon(e.target.value)} className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2" />
        </label>
        <label className="text-sm font-medium text-gray-700">
          Confidence level (%)
          <input type="number" min={50} max={99.9} step={0.1} value={confidence} onChange={(e) => setConfidence(e.target.value)} className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2" />
        </label>
      </div>

      <div>
        <p className="mb-1 text-sm font-medium text-gray-700">Items *</p>
        <div className="relative">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-gray-400" />
          <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search items by code or name" className="w-full rounded-lg border border-gray-300 py-2 pl-9 pr-3" />
          {hits.length > 0 && (
            <div className="absolute z-10 mt-1 max-h-56 w-full overflow-y-auto rounded-lg border border-gray-200 bg-white shadow-lg">
              {hits.map((h) => (
                <button key={h.id} onClick={() => addItem(h)} className="block w-full px-3 py-2 text-left text-sm hover:bg-blue-50">
                  <span className="font-mono">{h.itemCode}</span> {h.itemName}
                </button>
              ))}
            </div>
          )}
        </div>
        {items.length === 0 ? (
          <p className="mt-2 text-sm text-gray-500">Add the items this plan forecasts.</p>
        ) : (
          <ul className="mt-2 divide-y divide-gray-100 rounded-lg border border-gray-200">
            {items.map((i) => (
              <li key={i.itemId} className="flex items-center justify-between px-3 py-2 text-sm">
                <span><span className="font-mono">{i.itemCode}</span> {i.itemName}</span>
                <button onClick={() => setItems(items.filter((x) => x.itemId !== i.itemId))} className="rounded p-1 text-red-600 hover:bg-red-50" aria-label={`Remove ${i.itemCode}`}>
                  <Trash2 className="h-4 w-4" />
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </Shell>
  );
}

/** Runs the plan's forecast and shows the plan series, per-item results and accuracy. */
export function ForecastRunModal({ plan, onClose, onRan }: { plan: DemandPlanRow; onClose: () => void; onRan: () => void }) {
  const [run, setRun] = useState<ForecastRun | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    demandPlanService
      .runForecast(plan.id)
      .then((r) => {
        if (cancelled) return;
        setRun(r);
        onRan();
      })
      .catch((e) => { if (!cancelled) setError(errorText(e)); });
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [plan.id]);

  const series = run?.forecastResults ?? [];
  const max = Math.max(1, ...series.map((p) => p.upperBound || p.forecastedDemand));

  return (
    <Shell title={`Forecast: ${plan.planNumber} ${plan.name}`} onClose={onClose} wide footer={<button onClick={onClose} className="rounded-lg bg-blue-600 px-4 py-2 text-sm text-white hover:bg-blue-700">Close</button>}>
      {!run && !error && (
        <div className="flex items-center justify-center p-8 text-sm text-gray-500">
          <Loader2 className="mr-2 h-4 w-4 animate-spin" /> Forecasting from issue history…
        </div>
      )}
      {error && <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">{error}</div>}
      {run && (
        <>
          <p className="text-sm text-gray-600">
            {run.note ?? `History: issues (material, sales, production) over the 36 months before the plan starts. Bounds at ${run.confidenceLevel ?? 95}% confidence from the in-sample error.`}
          </p>

          {series.length > 0 && (
            <div className="rounded-lg border border-gray-200 p-3">
              <h3 className="mb-2 text-sm font-semibold text-gray-900">Plan total by month</h3>
              <div className="flex h-40 items-end gap-2">
                {series.map((p) => (
                  <div key={p.period} className="flex flex-1 flex-col items-center gap-1">
                    <div className="relative flex h-32 w-full items-end justify-center">
                      <div className="absolute w-2/3 rounded bg-blue-100" style={{ bottom: `${(p.lowerBound / max) * 100}%`, height: `${((p.upperBound - p.lowerBound) / max) * 100}%` }} title={`${p.lowerBound} to ${p.upperBound}`} />
                      <div className="relative w-1/3 rounded-t bg-blue-600" style={{ height: `${(p.forecastedDemand / max) * 100}%` }} title={`Forecast ${p.forecastedDemand}`} />
                    </div>
                    <span className="text-xs text-gray-500">{p.period}</span>
                  </div>
                ))}
              </div>
              <p className="mt-1 text-xs text-gray-500">Dark bar: forecast. Light band: lower to upper bound.</p>
            </div>
          )}

          <div className="overflow-x-auto rounded-lg border border-gray-200">
            <table className="min-w-full text-sm">
              <thead className="bg-gray-50 text-left text-xs uppercase text-gray-500">
                <tr>
                  <th className="px-3 py-2">Item</th>
                  <th className="px-3 py-2 text-right">History (months)</th>
                  <th className="px-3 py-2 text-right">Total forecast</th>
                  <th className="px-3 py-2 text-right">MAPE</th>
                  <th className="px-3 py-2 text-right">Bias</th>
                  <th className="px-3 py-2 text-right">RMSE</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {(run.items ?? []).map((i) => (
                  <tr key={i.itemId}>
                    <td className="px-3 py-2">
                      <span className="font-mono">{i.itemCode}</span> {i.itemName}
                      {i.error && (
                        <span className="mt-1 flex items-center gap-1 text-xs text-orange-700">
                          <AlertTriangle className="h-3 w-3" /> {i.error}
                        </span>
                      )}
                    </td>
                    <td className="px-3 py-2 text-right">{i.historyMonths ?? '—'}</td>
                    <td className="px-3 py-2 text-right">{i.totalForecast ?? ((i.forecastResults ?? []).length ? (i.forecastResults ?? []).reduce((s, p) => s + (Number(p.forecast) || 0), 0) : '—')}</td>
                    <td className="px-3 py-2 text-right">{i.accuracy?.mape != null ? `${i.accuracy.mape}%` : '—'}</td>
                    <td className="px-3 py-2 text-right">{i.accuracy ? i.accuracy.bias : '—'}</td>
                    <td className="px-3 py-2 text-right">{i.accuracy ? i.accuracy.rmse : '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {(run.items ?? []).some((i) => i.seasonalFactors?.length) && (
            <div className="rounded-lg border border-gray-200 p-3">
              <h3 className="mb-2 text-sm font-semibold text-gray-900">Seasonal factors (1.00 = an average month)</h3>
              <div className="grid grid-cols-6 gap-2 text-center text-xs md:grid-cols-12">
                {((run.items ?? []).find((i) => i.seasonalFactors?.length)!.seasonalFactors ?? []).map((f, m) => (
                  <div key={m} className="rounded bg-gray-50 p-2">
                    <div className="text-gray-500">{['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][m]}</div>
                    <div className={`font-semibold ${f > 1 ? 'text-green-700' : f < 1 ? 'text-orange-700' : 'text-gray-900'}`}>{Number(f).toFixed(2)}</div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </>
      )}
    </Shell>
  );
}
