'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { AlertTriangle, CalendarClock, Download, Pencil, Plus, ShieldAlert, Trash2, Wallet, X } from 'lucide-react';
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { procurementPagesService } from '@/services/procurement-pages.service';
import { procurementRiskAssessmentService, type ProcurementRiskAssessment } from '@/services/procurement-risk-assessment.service';
import { exportToCsv } from '@/lib/export';

type Level = 'critical' | 'high' | 'medium' | 'low';

interface VendorSignal {
  vendorId: string;
  vendorName: string;
  spend: number;
  spendShare: number;
  evaluatedAt: string | null;
  evaluationScore: number | null;
  factors: { quality: number; delivery: number; price: number; compliance: number } | null;
  level: Level | 'unassessed';
  openRisks: number;
}

interface RiskInsights {
  summary: {
    openRisks: number;
    totalRisks: number;
    critical: number;
    high: number;
    medium: number;
    low: number;
    overdueReviews: number;
    vendorsEvaluated: number;
    vendorsAtRisk: number;
    spendAtRisk: number;
    topVendorShare: number;
  };
  matrix: number[][];
  byCategory: Array<{ name: string; total: number; closed: number; mitigating: number; completion: number }>;
  riskTrends: Array<{ month: string } & Record<Level, number>>;
  vendors: VendorSignal[];
}

const CATEGORIES = ['supply', 'financial', 'operational', 'compliance', 'quality', 'geopolitical', 'strategic'];
const STATUSES = ['identified', 'assessed', 'mitigating', 'monitored', 'closed'];
const levelStyle: Record<string, string> = {
  critical: 'bg-red-100 text-red-700',
  high: 'bg-orange-100 text-orange-700',
  medium: 'bg-yellow-100 text-yellow-700',
  low: 'bg-green-100 text-green-700',
  unassessed: 'bg-gray-100 text-gray-600',
};
const money = (n: number) => Number(n || 0).toLocaleString(undefined, { maximumFractionDigits: 0 });

/** Same bands as the backend (risk-insights.ts levelOf). */
const levelOf = (l: number, i: number): Level => (l * i >= 20 ? 'critical' : l * i >= 12 ? 'high' : l * i >= 6 ? 'medium' : 'low');

interface RiskForm {
  id?: string;
  supplierId: string;
  category: string;
  likelihood: number;
  impact: number;
  status: string;
  mitigationPlan: string;
  reviewDate: string;
}

export default function ProcurementRiskManagement() {
  const [tab, setTab] = useState<'overview' | 'register' | 'vendors'>('overview');
  const [data, setData] = useState<RiskInsights | null>(null);
  const [register, setRegister] = useState<ProcurementRiskAssessment[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [form, setForm] = useState<RiskForm | null>(null);
  const [statusFilter, setStatusFilter] = useState<'open' | 'all' | 'closed'>('open');

  const load = useCallback(async () => {
    setBusy(true);
    setError(null);
    try {
      const [insights, rows] = await Promise.all([
        procurementPagesService.getRiskInsights(),
        procurementRiskAssessmentService.getAssessments(),
      ]);
      setData(insights);
      setRegister(Array.isArray(rows) ? rows : []);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load risk data');
    } finally {
      setBusy(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const vendorName = (id?: string) => data?.vendors.find((v) => v.vendorId === id)?.vendorName ?? '';

  const save = async () => {
    if (!form) return;
    if (!form.category.trim()) return setError('Pick a category.');
    const payload = {
      supplierId: form.supplierId || undefined,
      category: (form.category ?? '').trim(),
      likelihood: form.likelihood,
      impact: form.impact,
      riskLevel: levelOf(form.likelihood, form.impact),
      status: form.status,
      mitigationPlan: (form.mitigationPlan ?? '').trim() || undefined,
      reviewDate: form.reviewDate || undefined,
    };
    setBusy(true);
    setError(null);
    try {
      if (form.id) await procurementRiskAssessmentService.updateAssessment(form.id, payload);
      else await procurementRiskAssessmentService.createAssessment(payload);
      setForm(null);
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to save the risk');
    } finally {
      setBusy(false);
    }
  };

  const remove = async (r: ProcurementRiskAssessment) => {
    if (!window.confirm(`Delete this ${r.category} risk?`)) return;
    setBusy(true);
    try {
      await procurementRiskAssessmentService.deleteAssessment(r.id);
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to delete');
    } finally {
      setBusy(false);
    }
  };

  const newRisk = (supplierId = ''): RiskForm => ({ supplierId, category: 'supply', likelihood: 3, impact: 3, status: 'identified', mitigationPlan: '', reviewDate: '' });
  const s = data?.summary;
  const rows = register.filter((r) => (statusFilter === 'all' ? true : statusFilter === 'closed' ? r.status === 'closed' : r.status !== 'closed'));
  const today = new Date().toISOString().slice(0, 10);

  return (
    <div className="w-full px-3 py-2 space-y-3">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Procurement Risk</h1>
          <p className="text-sm text-gray-600">
            Your risk register, plus vendor signals from their latest evaluation and their share of committed spend.
          </p>
        </div>
        <div className="flex gap-2">
          <button
            onClick={() =>
              exportToCsv(
                'procurement-risks.csv',
                register.map((r) => ({
                  vendor: vendorName(r.supplierId),
                  category: r.category,
                  level: r.riskLevel,
                  likelihood: r.likelihood,
                  impact: r.impact,
                  status: r.status,
                  review: r.reviewDate ?? '',
                  mitigation: r.mitigationPlan ?? '',
                })),
              )
            }
            disabled={!register.length}
            className="flex items-center gap-2 px-3 py-2 border border-gray-300 rounded-lg text-sm hover:bg-gray-50 disabled:opacity-50"
          >
            <Download className="w-4 h-4" /> Export
          </button>
          <button onClick={() => setForm(newRisk())} className="flex items-center gap-2 px-3 py-2 bg-blue-600 text-white rounded-lg text-sm">
            <Plus className="w-4 h-4" /> Raise risk
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700 flex justify-between">
          <span>{error}</span>
          <button onClick={() => setError(null)} aria-label="Dismiss">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
        <Stat icon={<ShieldAlert className="w-5 h-5 text-red-600" />} label="Open risks" value={s ? String(s.openRisks) : '—'} note={s ? `${s.critical} critical, ${s.high} high` : undefined} />
        <Stat icon={<CalendarClock className="w-5 h-5 text-amber-600" />} label="Reviews overdue" value={s ? String(s.overdueReviews) : '—'} />
        <Stat
          icon={<AlertTriangle className="w-5 h-5 text-orange-600" />}
          label="Vendors at risk"
          value={s ? String(s.vendorsAtRisk) : '—'}
          note={s ? `${s.vendorsEvaluated} evaluated` : undefined}
        />
        <Stat
          icon={<Wallet className="w-5 h-5 text-blue-600" />}
          label="Spend with at-risk vendors"
          value={s ? money(s.spendAtRisk) : '—'}
          note={s ? `largest vendor ${s.topVendorShare}% of spend` : undefined}
        />
      </div>

      <div className="bg-white rounded-xl border border-gray-200">
        <div className="flex gap-1 p-1 bg-gray-100 rounded-t-xl">
          {(['overview', 'register', 'vendors'] as const).map((t) => (
            <button
              key={t}
              onClick={() => setTab(t)}
              className={`flex-1 px-4 py-2 rounded-lg font-medium capitalize ${tab === t ? 'bg-white text-blue-600 shadow-sm' : 'text-gray-600'}`}
            >
              {t}
            </button>
          ))}
        </div>

        <div className="p-3">
          {tab === 'overview' && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
              <div className="bg-gray-50 rounded-lg p-3">
                <h3 className="font-semibold text-gray-900 mb-2">Open risks: likelihood x impact</h3>
                <div className="flex">
                  <div className="flex flex-col-reverse justify-between text-xs text-gray-500 pr-1">
                    {[1, 2, 3, 4, 5].map((l) => (
                      <div key={l} className="h-10 flex items-center">{l}</div>
                    ))}
                  </div>
                  <div className="flex-1">
                    {[5, 4, 3, 2, 1].map((l) => (
                      <div key={l} className="grid grid-cols-5 gap-1 mb-1">
                        {[1, 2, 3, 4, 5].map((i) => {
                          const n = data?.matrix?.[l - 1]?.[i - 1] ?? 0;
                          return (
                            <div key={i} className={`h-10 rounded flex items-center justify-center text-sm font-medium ${levelStyle[levelOf(l, i)]}`}>
                              {n || ''}
                            </div>
                          );
                        })}
                      </div>
                    ))}
                    <div className="grid grid-cols-5 gap-1 text-xs text-gray-500 text-center">
                      {[1, 2, 3, 4, 5].map((i) => (
                        <div key={i}>{i}</div>
                      ))}
                    </div>
                    <p className="text-xs text-gray-500 text-center mt-1">Impact (rows: likelihood)</p>
                  </div>
                </div>
              </div>

              <div className="bg-gray-50 rounded-lg p-3">
                <h3 className="font-semibold text-gray-900 mb-2">Risks raised by month</h3>
                {data?.riskTrends?.some((m) => m.critical + m.high + m.medium + m.low > 0) ? (
                  <ResponsiveContainer width="100%" height={240}>
                    <BarChart data={data.riskTrends}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" />
                      <XAxis dataKey="month" />
                      <YAxis allowDecimals={false} />
                      <Tooltip />
                      <Legend />
                      <Bar dataKey="critical" stackId="a" fill="#DC2626" name="Critical" />
                      <Bar dataKey="high" stackId="a" fill="#F97316" name="High" />
                      <Bar dataKey="medium" stackId="a" fill="#EAB308" name="Medium" />
                      <Bar dataKey="low" stackId="a" fill="#22C55E" name="Low" />
                    </BarChart>
                  </ResponsiveContainer>
                ) : (
                  <p className="text-sm text-gray-500">No risks raised in the last six months.</p>
                )}
              </div>

              <div className="bg-gray-50 rounded-lg p-3 lg:col-span-2">
                <h3 className="font-semibold text-gray-900 mb-2">Progress by category</h3>
                {data?.byCategory?.length ? (
                  <div className="space-y-2">
                    {(data.byCategory ?? []).map((c) => (
                      <div key={c.name}>
                        <div className="flex justify-between text-sm">
                          <span className="capitalize">{c.name}</span>
                          <span className="text-gray-600">
                            {c.closed} of {c.total} closed, {c.mitigating} being mitigated
                          </span>
                        </div>
                        <div className="h-2 bg-gray-200 rounded-full">
                          <div className="h-2 bg-blue-600 rounded-full" style={{ width: `${c.completion}%` }} />
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-sm text-gray-500">The register is empty. Use Raise risk to record one.</p>
                )}
              </div>
            </div>
          )}

          {tab === 'register' && (
            <div className="space-y-2">
              <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value as typeof statusFilter)} className="px-3 py-1.5 border border-gray-300 rounded-lg text-sm">
                <option value="open">Open</option>
                <option value="closed">Closed</option>
                <option value="all">All</option>
              </select>
              <table className="w-full text-sm">
                <thead className="bg-gray-50 text-left text-xs text-gray-500">
                  <tr>
                    <th className="px-3 py-2">Category</th>
                    <th className="px-3 py-2">Vendor</th>
                    <th className="px-3 py-2">Level</th>
                    <th className="px-3 py-2">L x I</th>
                    <th className="px-3 py-2">Status</th>
                    <th className="px-3 py-2">Review</th>
                    <th className="px-3 py-2">Mitigation</th>
                    <th className="px-3 py-2" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {rows.map((r) => {
                    const overdue = r.status !== 'closed' && r.reviewDate && String(r.reviewDate).slice(0, 10) < today;
                    return (
                      <tr key={r.id}>
                        <td className="px-3 py-2 capitalize">{r.category}</td>
                        <td className="px-3 py-2">{vendorName(r.supplierId) || '—'}</td>
                        <td className="px-3 py-2">
                          <span className={`px-2 py-0.5 rounded-full text-xs ${levelStyle[r.riskLevel] ?? levelStyle.medium}`}>{r.riskLevel}</span>
                        </td>
                        <td className="px-3 py-2">
                          {r.likelihood} x {r.impact}
                        </td>
                        <td className="px-3 py-2">{r.status}</td>
                        <td className={`px-3 py-2 ${overdue ? 'text-red-600 font-medium' : ''}`}>{r.reviewDate ? String(r.reviewDate).slice(0, 10) : '—'}</td>
                        <td className="px-3 py-2 max-w-xs truncate" title={r.mitigationPlan}>
                          {r.mitigationPlan || '—'}
                        </td>
                        <td className="px-3 py-2 text-right whitespace-nowrap">
                          <button
                            onClick={() =>
                              setForm({
                                id: r.id,
                                supplierId: r.supplierId ?? '',
                                category: r.category,
                                likelihood: Number(r.likelihood) || 3,
                                impact: Number(r.impact) || 3,
                                status: r.status,
                                mitigationPlan: r.mitigationPlan ?? '',
                                reviewDate: r.reviewDate ? String(r.reviewDate).slice(0, 10) : '',
                              })
                            }
                            className="p-1.5 border border-gray-300 rounded-lg hover:bg-gray-50"
                            aria-label="Edit risk"
                          >
                            <Pencil className="w-4 h-4 text-gray-600" />
                          </button>
                          <button onClick={() => remove(r)} disabled={busy} className="ml-1 p-1.5 border border-gray-300 rounded-lg hover:bg-red-50" aria-label="Delete risk">
                            <Trash2 className="w-4 h-4 text-red-600" />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
              {!rows.length && <p className="text-sm text-gray-500">No risks here.</p>}
            </div>
          )}

          {tab === 'vendors' && (
            <table className="w-full text-sm">
              <thead className="bg-gray-50 text-left text-xs text-gray-500">
                <tr>
                  <th className="px-3 py-2">Vendor</th>
                  <th className="px-3 py-2 text-right">Spend</th>
                  <th className="px-3 py-2 text-right">Share</th>
                  <th className="px-3 py-2">Latest evaluation</th>
                  <th className="px-3 py-2">Weak areas</th>
                  <th className="px-3 py-2">Open risks</th>
                  <th className="px-3 py-2" />
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {(data?.vendors ?? []).map((v) => (
                  <tr key={v.vendorId}>
                    <td className="px-3 py-2">{v.vendorName}</td>
                    <td className="px-3 py-2 text-right">{money(v.spend)}</td>
                    <td className={`px-3 py-2 text-right ${v.spendShare >= 40 ? 'text-orange-600 font-medium' : ''}`}>{v.spendShare}%</td>
                    <td className="px-3 py-2">
                      <span className={`px-2 py-0.5 rounded-full text-xs ${levelStyle[v.level]}`}>{v.level}</span>
                      {v.evaluationScore !== null && (
                        <span className="text-xs text-gray-500 ml-1">
                          {v.evaluationScore} on {v.evaluatedAt}
                        </span>
                      )}
                    </td>
                    <td className="px-3 py-2 text-xs text-gray-600">
                      {v.factors
                        ? Object.entries(v.factors)
                            .filter(([, x]) => x >= 30)
                            .map(([k]) => k)
                            .join(', ') || 'none'
                        : '—'}
                    </td>
                    <td className="px-3 py-2">{v.openRisks}</td>
                    <td className="px-3 py-2 text-right">
                      <button onClick={() => setForm(newRisk(v.vendorId))} className="text-xs px-2 py-1 border border-gray-300 rounded-lg hover:bg-gray-50">
                        Raise risk
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>

      {form && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-3">
          <div className="bg-white rounded-xl w-full max-w-lg p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-semibold">{form.id ? 'Edit risk' : 'Raise risk'}</h2>
              <button onClick={() => setForm(null)} aria-label="Close">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <Field label="Category">
                <input list="risk-categories" value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} className="w-full px-3 py-2 border border-gray-300 rounded-lg" />
                <datalist id="risk-categories">
                  {CATEGORIES.map((c) => (
                    <option key={c} value={c} />
                  ))}
                </datalist>
              </Field>
              <Field label="Vendor (optional)">
                <select value={form.supplierId} onChange={(e) => setForm({ ...form, supplierId: e.target.value })} className="w-full px-3 py-2 border border-gray-300 rounded-lg">
                  <option value="">None</option>
                  {(data?.vendors ?? []).map((v) => (
                    <option key={v.vendorId} value={v.vendorId}>
                      {v.vendorName}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="Likelihood (1-5)">
                <input type="number" min={1} max={5} value={form.likelihood} onChange={(e) => setForm({ ...form, likelihood: Math.min(5, Math.max(1, Number(e.target.value) || 1)) })} className="w-full px-3 py-2 border border-gray-300 rounded-lg" />
              </Field>
              <Field label="Impact (1-5)">
                <input type="number" min={1} max={5} value={form.impact} onChange={(e) => setForm({ ...form, impact: Math.min(5, Math.max(1, Number(e.target.value) || 1)) })} className="w-full px-3 py-2 border border-gray-300 rounded-lg" />
              </Field>
              <Field label="Status">
                <select value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })} className="w-full px-3 py-2 border border-gray-300 rounded-lg">
                  {STATUSES.map((x) => (
                    <option key={x} value={x}>
                      {x}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="Next review">
                <input type="date" value={form.reviewDate} onChange={(e) => setForm({ ...form, reviewDate: e.target.value })} className="w-full px-3 py-2 border border-gray-300 rounded-lg" />
              </Field>
            </div>
            <p className="text-sm">
              Level: <span className={`px-2 py-0.5 rounded-full text-xs ${levelStyle[levelOf(form.likelihood, form.impact)]}`}>{levelOf(form.likelihood, form.impact)}</span>
            </p>
            <Field label="Mitigation plan">
              <textarea value={form.mitigationPlan} onChange={(e) => setForm({ ...form, mitigationPlan: e.target.value })} rows={3} className="w-full px-3 py-2 border border-gray-300 rounded-lg" />
            </Field>
            <div className="flex justify-end gap-2">
              <button onClick={() => setForm(null)} className="px-4 py-2 border border-gray-300 rounded-lg">
                Cancel
              </button>
              <button onClick={save} disabled={busy} className="px-4 py-2 bg-blue-600 text-white rounded-lg disabled:opacity-50">
                Save
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function Stat({ icon, label, value, note }: { icon: React.ReactNode; label: string; value: string; note?: string }) {
  return (
    <div className="bg-white border border-gray-200 rounded-lg p-3">
      <div className="flex items-center justify-between mb-1">
        <span className="text-sm text-gray-600">{label}</span>
        {icon}
      </div>
      <div className="text-2xl font-bold text-gray-900">{value}</div>
      {note && <div className="text-xs text-gray-500">{note}</div>}
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block text-sm">
      <span className="block font-medium text-gray-700 mb-1">{label}</span>
      {children}
    </label>
  );
}
