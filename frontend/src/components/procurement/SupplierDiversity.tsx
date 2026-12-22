'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { Award, Download, Pencil, Plus, Target, Trash2, Users, Wallet, X } from 'lucide-react';
import { Bar, BarChart, CartesianGrid, Legend, Line, ComposedChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { procurementPagesService } from '@/services/procurement-pages.service';
import { supplierDiversityProgramService, type SupplierDiversityProgram } from '@/services/supplier-diversity-program.service';
import { exportToCsv } from '@/lib/export';

/** Categories offered when classifying a vendor; any other text is accepted too. */
const CATEGORIES = ['MSME', 'Women-owned', 'SC/ST-owned', 'Start-up (DPIIT)', 'Minority-owned', 'Veteran-owned', 'Disability-owned'];

interface ClassifiedVendor {
  vendorId: string;
  vendorName: string;
  classification: string;
  certificationType: string | null;
  certified: boolean;
  source: 'program' | 'msme' | 'none';
  spend: number;
}

interface Insights {
  summary: {
    totalVendors: number;
    diverseVendors: number;
    certifiedVendors: number;
    totalSpend: number;
    diverseSpend: number;
    diverseSpendPercent: number;
    target: number | null;
  };
  breakdown: Array<{ type: string; count: number; spend: number; percentage: number }>;
  monthlySpend: Array<{ month: string; diverseSpend: number; totalSpend: number; target: number | null }>;
  vendors: ClassifiedVendor[];
}

const money = (n: number) => Number(n || 0).toLocaleString(undefined, { maximumFractionDigits: 0 });

const SupplierDiversity: React.FC = () => {
  const [tab, setTab] = useState<'overview' | 'suppliers' | 'goals'>('overview');
  const [data, setData] = useState<Insights | null>(null);
  const [programs, setPrograms] = useState<SupplierDiversityProgram[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [classifying, setClassifying] = useState<{ vendor: ClassifiedVendor; category: string; certificationType: string; status: string } | null>(null);
  const [goalForm, setGoalForm] = useState<{ category: string; goalPercent: string } | null>(null);
  const [filter, setFilter] = useState<'all' | 'diverse' | 'standard'>('all');

  const load = useCallback(async () => {
    setBusy(true);
    setError(null);
    try {
      const [insights, list] = await Promise.all([
        procurementPagesService.getDiversityInsights(),
        supplierDiversityProgramService.getPrograms(),
      ]);
      setData(insights);
      setPrograms(Array.isArray(list) ? list : []);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load supplier diversity');
    } finally {
      setBusy(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const act = async (fn: () => Promise<unknown>) => {
    setBusy(true);
    setError(null);
    try {
      await fn();
      await load();
      return true;
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Request failed');
      return false;
    } finally {
      setBusy(false);
    }
  };

  const vendorProgram = (vendorId: string) =>
    programs
      .filter((p) => p.supplierId === vendorId)
      .sort((a, b) => String(b.updatedAt ?? '').localeCompare(String(a.updatedAt ?? '')))[0];

  const saveClassification = async () => {
    if (!classifying) return;
    const { vendor, category, certificationType, status } = classifying;
    if (!category.trim()) return setError('Pick a category.');
    const existing = vendorProgram(vendor.vendorId);
    const payload = { supplierId: vendor.vendorId, category: category.trim(), certificationType: certificationType.trim() || undefined, status };
    const ok = await act(() =>
      existing ? supplierDiversityProgramService.updateProgram(existing.id, payload) : supplierDiversityProgramService.createProgram(payload),
    );
    if (ok) setClassifying(null);
  };

  const clearClassification = async (vendor: ClassifiedVendor) => {
    const existing = vendorProgram(vendor.vendorId);
    if (existing && window.confirm(`Remove the ${existing.category} classification of ${vendor.vendorName}?`)) {
      await act(() => supplierDiversityProgramService.deleteProgram(existing.id));
    }
  };

  const saveGoal = async () => {
    if (!goalForm) return;
    const pct = Number(goalForm.goalPercent);
    if (!goalForm.category.trim()) return setError('Name the goal (use All for the overall target).');
    if (!Number.isFinite(pct) || pct <= 0 || pct > 100) return setError('Goal must be between 0 and 100 percent.');
    const ok = await act(() =>
      supplierDiversityProgramService.createProgram({ category: (goalForm.category ?? '').trim(), goalPercent: pct, status: 'active' }),
    );
    if (ok) setGoalForm(null);
  };

  const s = data?.summary;
  const goals = programs.filter((p) => !p.supplierId && p.goalPercent !== null && p.goalPercent !== undefined);
  const vendors = (data?.vendors ?? []).filter((v) =>
    filter === 'all' ? true : filter === 'diverse' ? v.classification !== 'Standard' : v.classification === 'Standard',
  );

  return (
    <div className="w-full px-3 py-2 space-y-3">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Supplier Diversity</h1>
          <p className="text-sm text-gray-600">
            Vendors are diverse when you classify them here or their vendor record has an MSME (Udyam) registration. Spend is
            from purchase orders that are not draft, rejected or cancelled.
          </p>
        </div>
        <button
          onClick={() =>
            exportToCsv(
              'supplier-diversity.csv',
              (data?.vendors ?? []).map((v) => ({
                vendor: v.vendorName,
                classification: v.classification,
                certification: v.certificationType ?? '',
                certified: v.certified ? 'yes' : 'no',
                spend: v.spend,
              })),
            )
          }
          disabled={!data?.vendors?.length}
          className="flex items-center gap-2 px-3 py-2 border border-gray-300 rounded-lg text-sm hover:bg-gray-50 disabled:opacity-50"
        >
          <Download className="w-4 h-4" /> Export
        </button>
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
        <Stat icon={<Users className="w-5 h-5 text-purple-600" />} label="Diverse vendors" value={s ? `${s.diverseVendors} of ${s.totalVendors}` : '—'} />
        <Stat icon={<Award className="w-5 h-5 text-green-600" />} label="Certified" value={s ? String(s.certifiedVendors) : '—'} />
        <Stat icon={<Wallet className="w-5 h-5 text-blue-600" />} label="Diverse spend" value={s ? money(s.diverseSpend) : '—'} />
        <Stat
          icon={<Target className="w-5 h-5 text-amber-600" />}
          label="Share of spend"
          value={s ? `${s.diverseSpendPercent}%` : '—'}
          note={s?.target != null ? `goal ${s.target}%` : 'no goal set'}
        />
      </div>

      <div className="bg-white rounded-xl border border-gray-200">
        <div className="flex gap-1 p-1 bg-gray-100 rounded-t-xl">
          {(['overview', 'suppliers', 'goals'] as const).map((t) => (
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
                <h3 className="font-semibold text-gray-900 mb-2">Monthly spend</h3>
                {data?.monthlySpend?.some((m) => m.totalSpend > 0) ? (
                  <ResponsiveContainer width="100%" height={260}>
                    <ComposedChart data={data.monthlySpend}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" />
                      <XAxis dataKey="month" />
                      <YAxis />
                      <Tooltip formatter={(v: number) => money(v)} />
                      <Legend />
                      <Bar dataKey="totalSpend" fill="#CBD5E1" name="All spend" />
                      <Bar dataKey="diverseSpend" fill="#8B5CF6" name="Diverse spend" />
                      {s?.target != null && <Line type="monotone" dataKey="target" stroke="#F59E0B" strokeDasharray="5 5" name="Goal" />}
                    </ComposedChart>
                  </ResponsiveContainer>
                ) : (
                  <p className="text-sm text-gray-500">No purchase order spend in the last six months.</p>
                )}
              </div>
              <div className="bg-gray-50 rounded-lg p-3">
                <h3 className="font-semibold text-gray-900 mb-2">By classification</h3>
                {data?.breakdown?.length ? (
                  <>
                    <ResponsiveContainer width="100%" height={180}>
                      <BarChart data={data.breakdown} layout="vertical">
                        <XAxis type="number" hide />
                        <YAxis type="category" dataKey="type" width={120} />
                        <Tooltip formatter={(v: number) => money(v)} />
                        <Bar dataKey="spend" fill="#8B5CF6" name="Spend" />
                      </BarChart>
                    </ResponsiveContainer>
                    <table className="w-full text-sm mt-2">
                      <tbody>
                        {(data.breakdown ?? []).map((b) => (
                          <tr key={b.type} className="border-t border-gray-200">
                            <td className="py-1">{b.type}</td>
                            <td className="py-1 text-right">{b.count} vendors</td>
                            <td className="py-1 text-right">{money(b.spend)}</td>
                            <td className="py-1 text-right">{b.percentage}%</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </>
                ) : (
                  <p className="text-sm text-gray-500">No vendor is classified yet. Use the Suppliers tab to classify vendors.</p>
                )}
              </div>
            </div>
          )}

          {tab === 'suppliers' && (
            <div className="space-y-2">
              <select value={filter} onChange={(e) => setFilter(e.target.value as typeof filter)} className="px-3 py-1.5 border border-gray-300 rounded-lg text-sm">
                <option value="all">All vendors</option>
                <option value="diverse">Diverse only</option>
                <option value="standard">Not classified</option>
              </select>
              <table className="w-full text-sm">
                <thead className="bg-gray-50 text-left text-xs text-gray-500">
                  <tr>
                    <th className="px-3 py-2">Vendor</th>
                    <th className="px-3 py-2">Classification</th>
                    <th className="px-3 py-2">Certification</th>
                    <th className="px-3 py-2 text-right">Spend</th>
                    <th className="px-3 py-2" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {vendors.map((v) => (
                    <tr key={v.vendorId}>
                      <td className="px-3 py-2">{v.vendorName}</td>
                      <td className="px-3 py-2">
                        {v.classification}
                        {v.source === 'msme' && <span className="text-xs text-gray-500"> (from vendor record)</span>}
                      </td>
                      <td className="px-3 py-2">
                        {v.certificationType ?? '—'}
                        {v.classification !== 'Standard' && (
                          <span className={`ml-2 text-xs px-2 py-0.5 rounded-full ${v.certified ? 'bg-green-100 text-green-700' : 'bg-yellow-100 text-yellow-700'}`}>
                            {v.certified ? 'certified' : 'pending'}
                          </span>
                        )}
                      </td>
                      <td className="px-3 py-2 text-right">{money(v.spend)}</td>
                      <td className="px-3 py-2 text-right whitespace-nowrap">
                        <button
                          onClick={() => {
                            const p = vendorProgram(v.vendorId);
                            setClassifying({
                              vendor: v,
                              category: p?.category ?? (v.classification === 'Standard' ? CATEGORIES[0] : v.classification),
                              certificationType: p?.certificationType ?? '',
                              status: p?.status ?? 'certified',
                            });
                          }}
                          disabled={busy}
                          className="p-1.5 border border-gray-300 rounded-lg hover:bg-gray-50"
                          title="Classify"
                          aria-label={`Classify ${v.vendorName}`}
                        >
                          <Pencil className="w-4 h-4 text-gray-600" />
                        </button>
                        {v.source === 'program' && (
                          <button
                            onClick={() => clearClassification(v)}
                            disabled={busy}
                            className="ml-1 p-1.5 border border-gray-300 rounded-lg hover:bg-red-50"
                            title="Remove classification"
                            aria-label={`Remove classification of ${v.vendorName}`}
                          >
                            <Trash2 className="w-4 h-4 text-red-600" />
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {!vendors.length && <p className="text-sm text-gray-500">No vendors to show.</p>}
            </div>
          )}

          {tab === 'goals' && (
            <div className="space-y-2">
              <div className="flex justify-between items-center">
                <p className="text-sm text-gray-600">A goal named All is the overall share of spend the dashboard compares against.</p>
                <button
                  onClick={() => setGoalForm({ category: goals.length ? CATEGORIES[0] : 'All', goalPercent: '' })}
                  className="flex items-center gap-1 px-3 py-1.5 bg-blue-600 text-white rounded-lg text-sm"
                >
                  <Plus className="w-4 h-4" /> Add goal
                </button>
              </div>
              {goals.length ? (
                <table className="w-full text-sm">
                  <tbody className="divide-y divide-gray-100">
                    {goals.map((g) => (
                      <tr key={g.id}>
                        <td className="py-2">{g.category}</td>
                        <td className="py-2">{Number(g.goalPercent)}% of spend</td>
                        <td className="py-2 text-right">
                          <button
                            onClick={() => window.confirm(`Delete the ${g.category} goal?`) && act(() => supplierDiversityProgramService.deleteProgram(g.id))}
                            className="p-1.5 border border-gray-300 rounded-lg hover:bg-red-50"
                            aria-label={`Delete ${g.category} goal`}
                          >
                            <Trash2 className="w-4 h-4 text-red-600" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              ) : (
                <p className="text-sm text-gray-500">No goals set.</p>
              )}
            </div>
          )}
        </div>
      </div>

      {classifying && (
        <Dialog title={`Classify ${classifying.vendor.vendorName}`} onClose={() => setClassifying(null)} onSave={saveClassification} busy={busy}>
          <label className="block text-sm">
            <span className="block font-medium text-gray-700 mb-1">Category</span>
            <input
              list="diversity-categories"
              value={classifying.category}
              onChange={(e) => setClassifying({ ...classifying, category: e.target.value })}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg"
            />
            <datalist id="diversity-categories">
              {CATEGORIES.map((c) => (
                <option key={c} value={c} />
              ))}
            </datalist>
          </label>
          <label className="block text-sm">
            <span className="block font-medium text-gray-700 mb-1">Certificate or registration</span>
            <input
              value={classifying.certificationType}
              onChange={(e) => setClassifying({ ...classifying, certificationType: e.target.value })}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg"
              placeholder="e.g. Udyam number, WEConnect"
            />
          </label>
          <label className="block text-sm">
            <span className="block font-medium text-gray-700 mb-1">Status</span>
            <select
              value={classifying.status}
              onChange={(e) => setClassifying({ ...classifying, status: e.target.value })}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg"
            >
              <option value="certified">Certified (proof on file)</option>
              <option value="prospect">Pending proof</option>
              <option value="expired">Expired</option>
              <option value="inactive">Inactive (not counted)</option>
            </select>
          </label>
        </Dialog>
      )}

      {goalForm && (
        <Dialog title="Add goal" onClose={() => setGoalForm(null)} onSave={saveGoal} busy={busy}>
          <label className="block text-sm">
            <span className="block font-medium text-gray-700 mb-1">Goal for</span>
            <input
              list="diversity-goal-categories"
              value={goalForm.category}
              onChange={(e) => setGoalForm({ ...goalForm, category: e.target.value })}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg"
            />
            <datalist id="diversity-goal-categories">
              {['All', ...CATEGORIES].map((c) => (
                <option key={c} value={c} />
              ))}
            </datalist>
          </label>
          <label className="block text-sm">
            <span className="block font-medium text-gray-700 mb-1">Share of spend (%)</span>
            <input
              type="number"
              min={0}
              max={100}
              value={goalForm.goalPercent}
              onChange={(e) => setGoalForm({ ...goalForm, goalPercent: e.target.value })}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg"
            />
          </label>
        </Dialog>
      )}
    </div>
  );
};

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

function Dialog({ title, onClose, onSave, busy, children }: { title: string; onClose: () => void; onSave: () => void; busy: boolean; children: React.ReactNode }) {
  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-3">
      <div className="bg-white rounded-xl w-full max-w-md p-4 space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-semibold">{title}</h2>
          <button onClick={onClose} aria-label="Close">
            <X className="w-5 h-5" />
          </button>
        </div>
        {children}
        <div className="flex justify-end gap-2">
          <button onClick={onClose} className="px-4 py-2 border border-gray-300 rounded-lg">
            Cancel
          </button>
          <button onClick={onSave} disabled={busy} className="px-4 py-2 bg-blue-600 text-white rounded-lg disabled:opacity-50">
            Save
          </button>
        </div>
      </div>
    </div>
  );
}

export default SupplierDiversity;
