'use client';

import { DataGrid } from '@/components/data-grid';
import { Button } from '@/components/ui/button';
import { percentOf } from '@/lib/date-text';
import React, { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  Calendar,
  Banknote,
  Download,
  Eye,
  FileText,
  RefreshCw,
  Settings,
  ShoppingCart,
  Target,
  Users,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ComposedChart,
  Legend,
  Line,
  Pie,
  PieChart as RePieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  CreateCustomReportModal,
  DashboardCustomizationModal,
  ExportReportModal,
  ScheduleReportModal,
  type ReportConfig,
  type ScheduledReport,
} from '@/components/procurement/AnalyticsModals';
import { procurementPagesService } from '@/services/procurement-pages.service';
import {
  procurementReportTemplateService,
  type ProcurementReportTemplate,
} from '@/services/procurement-report-template.service';
import { money } from '@/components/ui/LiveTabShell';
import { exportToCsv, exportToJson } from '@/lib/export';
import { periodRange } from './SpendAnalysis';

type Range = '12m' | 'ytd' | 'quarter' | 'month';
const RANGES: { value: Range; label: string }[] = [
  { value: '12m', label: 'Last 12 months' },
  { value: 'ytd', label: 'Year to date' },
  { value: 'quarter', label: 'This quarter' },
  { value: 'month', label: 'This month' },
];
const TABS = ['overview', 'spend-analysis', 'performance', 'savings'] as const;
const COLORS = ['var(--chart-1)', 'var(--chart-4)', 'var(--chart-2)', 'var(--chart-6)', 'var(--chart-3)', 'var(--chart-5)', 'var(--chart-6)', 'var(--chart-7)'];

/** Parts of GET /procurement/spend-analysis/dashboard used here. */
interface SpendPeriod {
  range: { start: string; end: string; previousStart: string; previousEnd: string };
  totals: {
    spend: number;
    change: number | null;
    purchaseOrders: number;
    avgOrderValue: number;
    suppliers: number;
    previousSuppliers: number;
    nonContractShare: number;
  };
  categories: { category: string; current: number; previous: number; change: number | null; share: number; suppliers: number }[];
  monthly: { month: string; spend: number; orders: number }[];
  suppliers: { vendorId: string; supplier: string; spend: number; share: number; orders: number; change: number | null }[];
  departments: { department: string; spend: number; share: number }[];
  paymentTerms: { terms: string; spend: number; share: number }[];
  concentration: { top: number; share: number }[];
}

/** Parts of GET /procurement/insights/analytics used here. */
interface AnalyticsInsights {
  kpis: { savingsAchieved: number; savingsTarget: number; contractCompliance: number; activeVendors: number; vendorCount: number };
  topVendors: { vendorId: string; evaluationScore: number | null }[];
  cycleTimeAnalysis: {
    stage: string;
    from: string;
    to: string;
    currentDays: number | null;
    currentSamples: number;
    previousDays: number | null;
    previousSamples: number;
  }[];
  savingsOpportunities: { opportunity: string; potential: number; difficulty: string; timeline: string }[];
  complianceMetrics: { metric: string; score: number; evaluations: number; status: 'good' | 'warning' | 'critical' }[];
}

interface SavingsInsights {
  monthlySavings: { month: string; target: number; actual: number; cumulative: number }[];
  savingsByType: { type: string; savings: number; percentage: number; initiatives: number }[];
}

const changeText = (c: number | null) => (c === null ? 'no prior spend' : `${c > 0 ? '+' : ''}${c}% vs prior period`);
const changeTone = (c: number | null) => (c === null ? 'text-gray-500' : c > 0 ? 'text-red-600' : 'text-green-600');

function Kpi(props: { icon: React.ReactNode; label: string; value: React.ReactNode; sub?: React.ReactNode }) {
  return (
    <div className="bg-white rounded-lg p-3">
      <div className="flex items-center justify-between mb-2">
        {props.icon}
        <span className="text-xs text-gray-500 text-right">{props.sub}</span>
      </div>
      <p className="text-xl font-semibold">{props.value}</p>
      <p className="text-sm text-gray-600">{props.label}</p>
    </div>
  );
}

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

const ProcurementAnalytics: React.FC = () => {
  const router = useRouter();
  const [activeTab, setActiveTab] = useState<(typeof TABS)[number]>('overview');
  const [range, setRange] = useState<Range>('12m');
  const [spend, setSpend] = useState<SpendPeriod | null>(null);
  const [insights, setInsights] = useState<AnalyticsInsights | null>(null);
  const [savings, setSavings] = useState<SavingsInsights | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [isCreateReportModalOpen, setIsCreateReportModalOpen] = useState(false);
  const [isExportModalOpen, setIsExportModalOpen] = useState(false);
  const [isScheduleReportModalOpen, setIsScheduleReportModalOpen] = useState(false);
  const [isDashboardCustomizationModalOpen, setIsDashboardCustomizationModalOpen] = useState(false);
  const [reportTemplates, setReportTemplates] = useState<ProcurementReportTemplate[]>([]);
  const [templatesError, setTemplatesError] = useState<string | null>(null);

  const load = useCallback(async () => {
    const { start, end } = periodRange(range);
    setLoading(true);
    setError(null);
    try {
      const [s, a, v] = await Promise.all([
        procurementPagesService.getSpendDashboard(start, end),
        procurementPagesService.getAnalyticsInsights(),
        procurementPagesService.getSavingsInsights(),
      ]);
      setSpend(s as SpendPeriod);
      setInsights(a as AnalyticsInsights);
      setSavings(v as SavingsInsights);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load procurement analytics');
    } finally {
      setLoading(false);
    }
  }, [range]);

  useEffect(() => {
    void load();
  }, [load]);

  const loadTemplates = useCallback(async () => {
    try {
      setReportTemplates(await procurementReportTemplateService.getTemplates('custom-report'));
      setTemplatesError(null);
    } catch (err) {
      setTemplatesError(err instanceof Error ? err.message : 'Failed to load report templates');
    }
  }, []);

  useEffect(() => {
    void loadTemplates();
  }, [loadTemplates]);

  const saveTemplate = async (name: string | undefined, config: unknown, extra: { description?: string; schedule?: string }) => {
    const finalName = name?.trim() || window.prompt('Report name')?.trim();
    if (!finalName) return false;
    try {
      await procurementReportTemplateService.createTemplate({ name: finalName, reportType: 'custom-report', config, ...extra });
      await loadTemplates();
      return true;
    } catch (err) {
      setTemplatesError(err instanceof Error ? err.message : 'Failed to save report template');
      return false;
    }
  };

  const scoreOf = new Map((insights?.topVendors ?? []).map((v) => [v.vendorId, v.evaluationScore]));
  const t = spend?.totals;
  const k = insights?.kpis;
  const savingsPct = k && k.savingsTarget ? percentOf(k.savingsAchieved, k.savingsTarget) : null;

  const exportAnalytics = () => {
    if (!spend) return;
    exportToCsv(
      `procurement-analytics-${spend.range.start}-${spend.range.end}.csv`,
      [
        ...spend.categories.map((c) => ({ section: 'Category', name: c.category, spend: c.current, previous: c.previous, sharePct: c.share })),
        ...spend.suppliers.map((s) => ({ section: 'Supplier', name: s.supplier, spend: s.spend, previous: '', sharePct: s.share })),
        ...spend.departments.map((d) => ({ section: 'Department', name: d.department, spend: d.spend, previous: '', sharePct: d.share })),
      ],
    );
  };

  const renderOverview = () => (
    <div className="space-y-2">
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-2">
        <Kpi
          icon={<Banknote className="h-5 w-5 text-blue-500" />}
          label="Spend (approved purchase orders)"
          value={t ? money(t.spend) : '—'}
          sub={t ? <span className={changeTone(t.change)}>{changeText(t.change)}</span> : null}
        />
        <Kpi
          icon={<ShoppingCart className="h-5 w-5 text-green-500" />}
          label="Purchase orders"
          value={t ? (t.purchaseOrders ?? 0).toLocaleString() : '—'}
          sub={t ? `Average ${money(t.avgOrderValue)}` : null}
        />
        <Kpi
          icon={<Users className="h-5 w-5 text-purple-500" />}
          label="Suppliers paid"
          value={t ? t.suppliers : '—'}
          sub={t ? `${t.previousSuppliers} in the prior period` : null}
        />
        <Kpi
          icon={<Target className="h-5 w-5 text-orange-500" />}
          label="Savings achieved (initiatives)"
          value={k ? money(k.savingsAchieved) : '—'}
          sub={savingsPct === null ? 'no target set' : `${savingsPct}% of ${money(k!.savingsTarget)}`}
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-2">
        <div className="bg-white rounded-lg p-3">
          <h3 className="text-sm font-semibold mb-2">Monthly Spend and Orders</h3>
          <ResponsiveContainer width="100%" height={300}>
            <ComposedChart data={spend?.monthly ?? []}>
              <CartesianGrid strokeDasharray="3 3" />
              <XAxis dataKey="month" />
              <YAxis yAxisId="left" tickFormatter={(v) => money(v)} />
              <YAxis yAxisId="right" orientation="right" allowDecimals={false} />
              <Tooltip formatter={(v: number, name: string) => (name === 'Spend' ? money(v) : v)} />
              <Legend />
              <Bar yAxisId="left" dataKey="spend" fill="var(--chart-1)" name="Spend" />
              <Line yAxisId="right" type="monotone" dataKey="orders" stroke="var(--chart-4)" name="Purchase orders" strokeWidth={2} />
            </ComposedChart>
          </ResponsiveContainer>
        </div>
        <div className="bg-white rounded-lg p-3">
          <h3 className="text-sm font-semibold mb-2">Spend by Category</h3>
          <ResponsiveContainer width="100%" height={300}>
            <RePieChart>
              <Pie
                data={spend?.categories ?? []}
                cx="50%"
                cy="50%"
                labelLine={false}
                label={({ category, share }) => `${category}: ${share}%`}
                outerRadius={100}
                dataKey="current"
              >
                {(spend?.categories ?? []).map((c, i) => (
                  <Cell key={c.category} fill={COLORS[i % COLORS.length]} />
                ))}
              </Pie>
              <Tooltip formatter={(v: number) => money(v)} />
            </RePieChart>
          </ResponsiveContainer>
        </div>
      </div>

      <div className="bg-white rounded-lg p-3">
        <h3 className="text-sm font-semibold mb-2">Top Suppliers by Spend</h3>
        {(spend?.suppliers ?? []).length === 0 ? (
          <p className="text-sm text-gray-500">No approved purchase-order lines in this period.</p>
        ) : (
          <div className="overflow-x-auto">
            <DataGrid emptyText={null}>
              <thead>
                <tr>
                  <th>Supplier</th>
                  <th>Spend</th>
                  <th>Share</th>
                  <th>Orders</th>
                  <th>vs prior period</th>
                  <th>Latest evaluation</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {spend!.suppliers.slice(0, 10).map((s) => {
                  const score = scoreOf.get(s.vendorId) ?? null;
                  return (
                    <tr key={s.vendorId}>
                      <td>{s.supplier}</td>
                      <td>{money(s.spend)}</td>
                      <td>{s.share}%</td>
                      <td>{s.orders}</td>
                      <td className={`py-2 ${changeTone(s.change)}`}>{s.change === null ? '—' : `${s.change > 0 ? '+' : ''}${s.change}%`}</td>
                      <td>
                        {score === null ? (
                          <span className="text-gray-400">not evaluated</span>
                        ) : (
                          <span
                            className={`px-1.5 py-0.5 rounded text-xs ${
                              score >= 80 ? 'bg-green-100 text-green-800' : score >= 65 ? 'bg-yellow-100 text-yellow-800' : 'bg-red-100 text-red-800'
                            }`}
                          >
                            {score}/100
                          </span>
                        )}
                      </td>
                      <td>
                        {/* Orders of a one-time supplier carry a code that is not in the vendor master */}
                        {UUID.test(s.vendorId) && (
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => router.push(`/procurement/vendors/view/${s.vendorId}`)}
                          >
                            <Eye />
                            View
                          </Button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </DataGrid>
          </div>
        )}
      </div>
    </div>
  );

  const renderSpendAnalysis = () => (
    <div className="space-y-2">
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-2">
        <div className="bg-white rounded-lg p-3">
          <h3 className="text-sm font-semibold mb-2">Spend by Department</h3>
          <ResponsiveContainer width="100%" height={300}>
            <BarChart data={spend?.departments ?? []} layout="vertical">
              <CartesianGrid strokeDasharray="3 3" />
              <XAxis type="number" tickFormatter={(v) => money(v)} />
              <YAxis type="category" dataKey="department" width={110} />
              <Tooltip formatter={(v: number) => money(v)} />
              <Bar dataKey="spend" fill="var(--chart-1)" name="Spend" />
            </BarChart>
          </ResponsiveContainer>
        </div>
        <div className="bg-white rounded-lg p-3">
          <h3 className="text-sm font-semibold mb-2">Spend Structure</h3>
          <div className="space-y-2 text-sm">
            {(spend?.concentration ?? []).map((c) => (
              <div key={c.top}>
                <div className="flex justify-between mb-1">
                  <span>Top {c.top} suppliers</span>
                  <span className="font-medium">{c.share}% of spend</span>
                </div>
                <div className="bg-gray-200 rounded-full h-2">
                  <div className="bg-amber-500 h-2 rounded-full" style={{ width: `${Math.min(100, c.share)}%` }} />
                </div>
              </div>
            ))}
            {t && (
              <div className="pt-2 border-t">
                <div className="flex justify-between">
                  <span>Spend without a contract in force</span>
                  <span className="font-medium">{t.nonContractShare}%</span>
                </div>
              </div>
            )}
            <div className="pt-2 border-t">
              <div className="font-medium mb-1">By payment terms</div>
              {(spend?.paymentTerms ?? []).map((p) => (
                <div key={p.terms} className="flex justify-between">
                  <span>{p.terms}</span>
                  <span>
                    {money(p.spend)} ({p.share}%)
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
      <div className="bg-white rounded-lg p-3 overflow-x-auto">
        <h3 className="text-sm font-semibold mb-2">Categories vs Prior Period</h3>
        <DataGrid emptyText={null}>
          <thead>
            <tr>
              <th>Category</th>
              <th>Spend</th>
              <th>Prior period</th>
              <th>Change</th>
              <th>Suppliers</th>
            </tr>
          </thead>
          <tbody>
            {(spend?.categories ?? []).map((c) => (
              <tr key={c.category}>
                <td>{c.category}</td>
                <td>{money(c.current)}</td>
                <td>{money(c.previous)}</td>
                <td className={`py-2 ${changeTone(c.change)}`}>{c.change === null ? '—' : `${c.change > 0 ? '+' : ''}${c.change}%`}</td>
                <td>{c.suppliers}</td>
              </tr>
            ))}
          </tbody>
        </DataGrid>
      </div>
    </div>
  );

  const renderPerformance = () => (
    <div className="space-y-2">
      <div className="bg-white rounded-lg p-3">
        <h3 className="text-sm font-semibold mb-2 flex items-center gap-2">
          Purchase-Order Stage Times (last 90 days vs the 90 before)
        </h3>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
          {(insights?.cycleTimeAnalysis ?? []).map((c) => (
            <div key={c.stage} className="bg-gray-50 rounded-lg p-3">
              <div className="text-sm font-medium text-gray-700">{c.stage}</div>
              <div className="text-xs text-gray-500 mb-1">
                {c.from} → {c.to}
              </div>
              <div className="text-xl font-semibold">{c.currentDays === null ? '—' : `${c.currentDays} days`}</div>
              <div className="text-xs text-gray-600">
                {c.currentSamples} orders
                {c.previousDays !== null ? ` · before: ${c.previousDays} days (${c.previousSamples})` : ''}
              </div>
            </div>
          ))}
        </div>
      </div>
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-2">
        <div className="bg-white rounded-lg p-3">
          <h3 className="text-sm font-semibold mb-2">Average Vendor Evaluation Scores</h3>
          {(insights?.complianceMetrics ?? []).length === 0 ? (
            <p className="text-sm text-gray-500">No vendor evaluations on file.</p>
          ) : (
            <>
              <ResponsiveContainer width="100%" height={260}>
                <BarChart data={insights!.complianceMetrics}>
                  <CartesianGrid strokeDasharray="3 3" />
                  <XAxis dataKey="metric" />
                  <YAxis domain={[0, 100]} />
                  <Tooltip />
                  <Bar dataKey="score" name="Average score">
                    {insights!.complianceMetrics.map((m) => (
                      <Cell key={m.metric} fill={m.status === 'good' ? 'var(--chart-4)' : m.status === 'warning' ? 'var(--chart-2)' : 'var(--chart-6)'} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
              <p className="text-xs text-gray-500">Across {insights!.complianceMetrics[0].evaluations} evaluations; green 85+, amber 70–84, red below 70.</p>
            </>
          )}
        </div>
        <div className="bg-white rounded-lg p-3">
          <h3 className="text-sm font-semibold mb-2">Supplier Base</h3>
          <div className="space-y-2 text-sm">
            <div className="flex justify-between">
              <span>Active suppliers in the vendor master</span>
              <span className="font-medium">
                {k ? `${k.activeVendors} of ${k.vendorCount}` : '—'}
              </span>
            </div>
            <div className="flex justify-between">
              <span>Contracts currently active</span>
              <span className="font-medium">{k ? `${k.contractCompliance}%` : '—'}</span>
            </div>
            <div className="flex justify-between">
              <span>Suppliers paid this period</span>
              <span className="font-medium">{t ? t.suppliers : '—'}</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );

  const renderSavings = () => (
    <div className="space-y-2">
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-2">
        <div className="bg-white rounded-lg p-3">
          <h3 className="text-sm font-semibold mb-2">Savings by Month (initiatives due)</h3>
          <ResponsiveContainer width="100%" height={280}>
            <ComposedChart data={savings?.monthlySavings ?? []}>
              <CartesianGrid strokeDasharray="3 3" />
              <XAxis dataKey="month" />
              <YAxis tickFormatter={(v) => money(v)} />
              <Tooltip formatter={(v: number) => money(v)} />
              <Legend />
              <Bar dataKey="target" fill="#E5E7EB" name="Target" />
              <Bar dataKey="actual" fill="var(--chart-4)" name="Achieved" />
              <Line type="monotone" dataKey="cumulative" stroke="var(--chart-1)" name="Cumulative" />
            </ComposedChart>
          </ResponsiveContainer>
        </div>
        <div className="bg-white rounded-lg p-3">
          <h3 className="text-sm font-semibold mb-2">Savings by Type</h3>
          {(savings?.savingsByType ?? []).length === 0 ? (
            <p className="text-sm text-gray-500">No savings initiatives yet.</p>
          ) : (
            <div className="space-y-2 text-sm">
              {savings!.savingsByType.map((s) => (
                <div key={s.type} className="flex justify-between">
                  <span className="capitalize">{(s.type ?? '').replace(/-/g, ' ')}</span>
                  <span>
                    {money(s.savings)} · {s.initiatives} initiatives
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
      <div className="bg-white rounded-lg p-3">
        <h3 className="text-sm font-semibold mb-2">Open Savings Initiatives</h3>
        {(insights?.savingsOpportunities ?? []).length === 0 ? (
          <p className="text-sm text-gray-500">No open initiatives.</p>
        ) : (
          <DataGrid emptyText={null}>
            <thead>
              <tr>
                <th>Initiative</th>
                <th>Still to save</th>
                <th>Size</th>
                <th>Due</th>
              </tr>
            </thead>
            <tbody>
              {insights!.savingsOpportunities.map((o) => (
                <tr key={o.opportunity}>
                  <td>{o.opportunity}</td>
                  <td>{money(o.potential)}</td>
                  <td className="capitalize">{o.difficulty}</td>
                  <td>{o.timeline}</td>
                </tr>
              ))}
            </tbody>
          </DataGrid>
        )}
      </div>
    </div>
  );

  return (
    <div className="p-3">
      <div className="mb-3">
        <div className="flex flex-wrap justify-between items-center gap-2">
          <div>
            <h2 className="text-base font-semibold mb-1">Procurement Analytics</h2>
            <p className="text-gray-600 text-sm">
              {spend
                ? `${spend.range.start} to ${spend.range.end}, compared with ${spend.range.previousStart} to ${spend.range.previousEnd}`
                : 'Approved purchase-order spend, supplier evaluations and savings initiatives'}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <select className="h-8 rounded border border-gray-300 px-2 text-sm" value={range} onChange={(e) => setRange(e.target.value as Range)}>
              {RANGES.map((r) => (
                <option key={r.value} value={r.value}>
                  {r.label}
                </option>
              ))}
            </select>
            <Button variant="outline" onClick={() => void load()} disabled={loading}>
              <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
              Refresh
            </Button>
            <Button variant="outline" onClick={() => setIsCreateReportModalOpen(true)}>
              <FileText />
              Create Report
            </Button>
            <Button variant="outline" onClick={() => setIsScheduleReportModalOpen(true)}>
              <Calendar />
              Schedule
            </Button>
            <Button
              variant="outline"
              onClick={() => setIsExportModalOpen(true)}
              disabled={!spend}
            >
              <Download />
              Export
            </Button>
            <Button
              variant="outline"
              onClick={() => setIsDashboardCustomizationModalOpen(true)}
            >
              <Settings />
              Customize
            </Button>
          </div>
        </div>
        <div className="mt-3">
          {templatesError ? (
            <p className="text-sm text-red-600">{templatesError}</p>
          ) : reportTemplates.length > 0 ? (
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-sm text-gray-600">Saved report templates ({reportTemplates.length}):</span>
              {reportTemplates.map((tpl) => (
                <span key={tpl.id} className="inline-flex items-center gap-1 px-1.5 py-0.5 bg-blue-50 text-blue-700 rounded text-xs">
                  <FileText className="h-3 w-3" />
                  {tpl.name}
                  {tpl.schedule ? ` · ${tpl.schedule}` : ''}
                </span>
              ))}
            </div>
          ) : (
            <p className="text-sm text-gray-500">No saved report templates yet. Use Create Report or Schedule to save one.</p>
          )}
        </div>
        {error && <div className="mt-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{error}</div>}
      </div>

      <div className="flex gap-1 mb-2 border-b">
        {TABS.map((tab) => (
          <button
            key={tab}
            onClick={() => setActiveTab(tab)}
            className={`px-4 py-2 font-medium capitalize transition-colors ${
              activeTab === tab ? 'text-blue-600 border-b-2 border-blue-600' : 'text-gray-600 hover:text-gray-800'
            }`}
          >
            {tab.replace('-', ' ')}
          </button>
        ))}
      </div>

      {activeTab === 'overview' && renderOverview()}
      {activeTab === 'spend-analysis' && renderSpendAnalysis()}
      {activeTab === 'performance' && renderPerformance()}
      {activeTab === 'savings' && renderSavings()}

      <CreateCustomReportModal
        isOpen={isCreateReportModalOpen}
        onClose={() => setIsCreateReportModalOpen(false)}
        onSubmit={(d: ReportConfig) => {
          void saveTemplate(d.reportName, d, { description: d.description || undefined }).then((ok) => ok && setIsCreateReportModalOpen(false));
        }}
      />
      <ExportReportModal
        isOpen={isExportModalOpen}
        onClose={() => setIsExportModalOpen(false)}
        onSubmit={() => {
          exportAnalytics();
          setIsExportModalOpen(false);
        }}
      />
      <ScheduleReportModal key={`ScheduleReportModal-${isScheduleReportModalOpen}`}
        isOpen={isScheduleReportModalOpen}
        onClose={() => setIsScheduleReportModalOpen(false)}
        onSubmit={(d: ScheduledReport) => {
          void saveTemplate(d.reportName, d, { schedule: d.frequency || undefined }).then((ok) => ok && setIsScheduleReportModalOpen(false));
        }}
      />
      <DashboardCustomizationModal key={`DashboardCustomizationModal-${isDashboardCustomizationModalOpen}`}
        isOpen={isDashboardCustomizationModalOpen}
        onClose={() => setIsDashboardCustomizationModalOpen(false)}
        onSubmit={(d) => {
          exportToJson(`procurement-dashboard-layout-${Date.now()}.json`, d);
          setIsDashboardCustomizationModalOpen(false);
        }}
      />
    </div>
  );
};

export default ProcurementAnalytics;
