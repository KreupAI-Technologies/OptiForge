'use client';

import { DataGrid } from '@/components/data-grid';
import { Button } from '@/components/ui/button';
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
    <div className="w-full px-3 py-2 space-y-2">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-semibold text-gray-900">Supplier Diversity</h1>
          <p className="text-sm text-gray-600">
            Vendors are diverse when you classify them here or their vendor record has an MSME (Udyam) registration. Spend is
            from purchase orders that are not draft, rejected or cancelled.
          </p>
        </div>
        <Button
          variant="outline"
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
        >
          <Download /> Export
        </Button>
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
        <Stat icon={<Users className="w-4 h-4 text-purple-600" />} label="Diverse vendors" value={s ? `${s.diverseVendors} of ${s.totalVendors}` : '—'} />
        <Stat icon={<Award className="w-4 h-4 text-green-600" />} label="Certified" value={s ? String(s.certifiedVendors) : '—'} />
        <Stat icon={<Wallet className="w-4 h-4 text-blue-600" />} label="Diverse spend" value={s ? money(s.diverseSpend) : '—'} />
        <Stat
          icon={<Target className="w-4 h-4 text-amber-600" />}
          label="Share of spend"
          value={s ? `${s.diverseSpendPercent}%` : '—'}
          note={s?.target != null ? `goal ${s.target}%` : 'no goal set'}
        />
      </div>

      <div className="bg-white rounded-lg border border-gray-200">
        <div className="flex gap-1 p-1 bg-gray-100 rounded-t-lg">
          {(['overview', 'suppliers', 'goals'] as const).map((t) => (
            <button
              key={t}
              onClick={() => setTab(t)}
              className={`flex-1 px-4 py-2 rounded-lg font-medium capitalize ${tab === t ? 'bg-white text-blue-600' : 'text-gray-600'}`}
            >
              {t}
            </button>
          ))}
        </div>

        <div className="p-3">
          {tab === 'overview' && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-2">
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
                    <table className="of-table mt-2">
                      <tbody>
                        {(data.breakdown ?? []).map((b) => (
                          <tr key={b.type} className="border-t">
                            <td>{b.type}</td>
                            <td className="text-right">{b.count} vendors</td>
                            <td className="text-right">{money(b.spend)}</td>
                            <td className="text-right">{b.percentage}%</td>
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
              <select value={filter} onChange={(e) => setFilter(e.target.value as typeof filter)} className="h-8 rounded border border-gray-300 px-2 text-sm">
                <option value="all">All vendors</option>
                <option value="diverse">Diverse only</option>
                <option value="standard">Not classified</option>
              </select>
              <DataGrid>
                <thead className="text-gray-500">
                  <tr>
                    <th>Vendor</th>
                    <th>Classification</th>
                    <th>Certification</th>
                    <th className="text-right">Spend</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {vendors.map((v) => (
                    <tr key={v.vendorId}>
                      <td>{v.vendorName}</td>
                      <td>
                        {v.classification}
                        {v.source === 'msme' && <span className="text-xs text-gray-500"> (from vendor record)</span>}
                      </td>
                      <td>
                        {v.certificationType ?? '—'}
                        {v.classification !== 'Standard' && (
                          <span className={`ml-2 text-xs px-1.5 py-0.5 rounded ${v.certified ? 'bg-green-100 text-green-700' : 'bg-yellow-100 text-yellow-700'}`}>
                            {v.certified ? 'certified' : 'pending'}
                          </span>
                        )}
                      </td>
                      <td className="text-right">{money(v.spend)}</td>
                      <td className="text-right">
                        <Button
                          variant="ghost"
                          size="icon"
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
                          className="h-7 w-7"
                          title="Classify"
                          aria-label={`Classify ${v.vendorName}`}
                        >
                          <Pencil />
                        </Button>
                        {v.source === 'program' && (
                          <Button
                            variant="ghost"
                            size="icon"
                            onClick={() => clearClassification(v)}
                            disabled={busy}
                            className="ml-1 h-7 w-7"
                            title="Remove classification"
                            aria-label={`Remove classification of ${v.vendorName}`}
                          >
                            <Trash2 />
                          </Button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </DataGrid>
              {!vendors.length && <p className="text-sm text-gray-500">No vendors to show.</p>}
            </div>
          )}

          {tab === 'goals' && (
            <div className="space-y-2">
              <div className="flex justify-between items-center">
                <p className="text-sm text-gray-600">A goal named All is the overall share of spend the dashboard compares against.</p>
                <Button
                  size="sm"
                  onClick={() => setGoalForm({ category: goals.length ? CATEGORIES[0] : 'All', goalPercent: '' })}
                >
                  <Plus /> Add goal
                </Button>
              </div>
              {goals.length ? (
                <table className="of-table">
                  <tbody>
                    {goals.map((g) => (
                      <tr key={g.id}>
                        <td>{g.category}</td>
                        <td>{Number(g.goalPercent)}% of spend</td>
                        <td className="text-right">
                          <Button
                            variant="ghost"
                            size="icon"
                            onClick={() => window.confirm(`Delete the ${g.category} goal?`) && act(() => supplierDiversityProgramService.deleteProgram(g.id))}
                            className="h-7 w-7"
                            aria-label={`Delete ${g.category} goal`}
                          >
                            <Trash2 />
                          </Button>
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
              className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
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
              className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
              placeholder="e.g. Udyam number, WEConnect"
            />
          </label>
          <label className="block text-sm">
            <span className="block font-medium text-gray-700 mb-1">Status</span>
            <select
              value={classifying.status}
              onChange={(e) => setClassifying({ ...classifying, status: e.target.value })}
              className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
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
              className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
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
              className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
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
      <div className="text-xl font-semibold text-gray-900">{value}</div>
      {note && <div className="text-xs text-gray-500">{note}</div>}
    </div>
  );
}

function Dialog({ title, onClose, onSave, busy, children }: { title: string; onClose: () => void; onSave: () => void; busy: boolean; children: React.ReactNode }) {
  return (
    <div className="fixed inset-0 bg-gray-950/40 flex items-center justify-center z-50 p-3">
      <div className="bg-white rounded-lg w-full max-w-md p-3 space-y-2">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-semibold">{title}</h2>
          <button onClick={onClose} aria-label="Close">
            <X className="w-4 h-4" />
          </button>
        </div>
        {children}
        <div className="flex justify-end gap-2">
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={onSave} disabled={busy}>
            Save
          </Button>
        </div>
      </div>
    </div>
  );
}

export default SupplierDiversity;
