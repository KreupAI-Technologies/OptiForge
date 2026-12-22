'use client';

import React, { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowLeft, Download, Filter, BarChart3, TrendingUp, TrendingDown, Calendar, FileText, Award, AlertTriangle } from 'lucide-react';
import { ExportQualityReportModal } from '@/components/quality/QualityExportModals';
import { exportToCsv } from '@/lib/export';
import { ProductionOrphanService } from '@/services/production/production-orphan.service';
import { ProductionPlanningWiring, asList } from '@/services/production/production-planning-wiring.service';

interface QualityMetric {
  period: string;
  totalProduced: number;
  totalInspected: number;
  totalPassed: number;
  totalRejected: number;
  rejectedCount?: number;
  passRate: number;
  rejectionRate: number;
  firstPassYield: number;
  reworkCount: number;
  scrapCount: number;
  ncrCount: number;
  costOfQuality: number;
}

interface ProductQuality {
  productCode: string;
  productName: string;
  category: string;
  totalProduced: number;
  passRate: number;
  rejectionRate: number;
  defectRate: number;
  topDefects: string[];
  qualityScore: number;
  trend: 'improving' | 'stable' | 'declining';
}

interface DefectAnalysis {
  defectType: string;
  occurrences: number;
  percentage: number;
  affectedProducts: number;
  estimatedCost: number;
  trend: 'increasing' | 'stable' | 'decreasing';
}

export default function QualityReportsPage() {
  const router = useRouter();
  const [selectedPeriod, setSelectedPeriod] = useState<string>('current-month');
  const [filterCategory, setFilterCategory] = useState<string>('all');
  const [isExportOpen, setIsExportOpen] = useState(false);

  // Quality metrics, product quality and defect analysis are derived from live
  // work orders (produced / accepted / rejected / scrap quantities) and NCRs.
  const [qualityMetrics, setQualityMetrics] = useState<QualityMetric[]>([]);
  const [productQuality, setProductQuality] = useState<ProductQuality[]>([]);
  const [defectAnalysis, setDefectAnalysis] = useState<DefectAnalysis[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  useEffect(() => {
    let cancelled = false;
    (async () => {
      setIsLoading(true); setLoadError(null);
      try {
        const [ncrRaw, woRaw] = await Promise.all([
          ProductionOrphanService.getNcrs(),
          ProductionPlanningWiring.workOrders.list(),
        ]);
        const ncrs: any[] = asList(ncrRaw);
        const wos: any[] = asList(woRaw);
        const monthKey = (d: any) => (d ? String(d).slice(0, 7) : '');
        const now = new Date();
        const shift = (n: number) => {
          const d = new Date(now.getFullYear(), now.getMonth() - n, 1);
          return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
        };
        const pct = (a: number, b: number) => (b > 0 ? Math.round((a / b) * 1000) / 10 : 0);
        const metricsFor = (key: string): QualityMetric => {
          const inMonth = wos.filter((w) => monthKey(w.actualEndDate ?? w.actualStartDate ?? w.plannedEndDate) === key);
          const produced = inMonth.reduce((t, w) => t + (Number(w.producedQuantity) || 0), 0);
          const accepted = inMonth.reduce((t, w) => t + (Number(w.acceptedQuantity) || 0), 0);
          const rejected = inMonth.reduce((t, w) => t + (Number(w.rejectedQuantity) || 0), 0);
          const scrap = inMonth.reduce((t, w) => t + (Number(w.scrapQuantity) || 0), 0);
          const monthNcrs = ncrs.filter((n) => monthKey(n.detectedDate ?? n.createdAt) === key);
          const inspected = accepted + rejected;
          return {
            period: key,
            totalProduced: produced,
            totalInspected: inspected,
            totalPassed: accepted,
            totalRejected: rejected,
            rejectedCount: rejected,
            passRate: pct(accepted, inspected),
            rejectionRate: pct(rejected, inspected),
            firstPassYield: pct(accepted, produced),
            reworkCount: monthNcrs.filter((n) => String(n.status).toLowerCase().includes('rework')).length,
            scrapCount: scrap,
            ncrCount: monthNcrs.length,
            costOfQuality: monthNcrs.reduce((t, n) => t + (Number(n.costImpact) || 0), 0),
          };
        };
        const offset = selectedPeriod === 'last-month' ? 1 : 0;
        const metrics = [metricsFor(shift(offset)), metricsFor(shift(offset + 1))];

        const byProduct = new Map<string, ProductQuality & { _acc: number; _rej: number; _defects: Map<string, number> }>();
        for (const w of wos) {
          const code = w.itemCode ?? '';
          if (!code) continue;
          const row = byProduct.get(code) ?? {
            productCode: code, productName: w.itemName ?? code, category: w.workOrderType ?? 'Production',
            totalProduced: 0, passRate: 0, rejectionRate: 0, defectRate: 0, topDefects: [], qualityScore: 0,
            trend: 'stable' as const, _acc: 0, _rej: 0, _defects: new Map<string, number>(),
          };
          row.totalProduced += Number(w.producedQuantity) || 0;
          row._acc += Number(w.acceptedQuantity) || 0;
          row._rej += (Number(w.rejectedQuantity) || 0) + (Number(w.scrapQuantity) || 0);
          byProduct.set(code, row);
        }
        for (const n of ncrs) {
          const row = n.productCode ? byProduct.get(n.productCode) : undefined;
          if (!row) continue;
          const t = n.nonconformanceType || 'Other';
          row._defects.set(t, (row._defects.get(t) ?? 0) + 1);
        }
        const products: ProductQuality[] = Array.from(byProduct.values()).map(({ _acc, _rej, _defects, ...r }) => {
          const inspected = _acc + _rej;
          const passRate = pct(_acc, inspected);
          return {
            ...r,
            passRate,
            rejectionRate: pct(_rej, inspected),
            defectRate: pct(_rej, r.totalProduced),
            topDefects: Array.from(_defects.entries()).sort((x, y) => y[1] - x[1]).slice(0, 3).map(([k]) => k),
            qualityScore: inspected > 0 ? passRate : 0,
          };
        });

        const byType = new Map<string, { occ: number; products: Set<string>; cost: number; recent: number; older: number }>();
        const cutoff = Date.now() - 30 * 86400000;
        for (const n of ncrs) {
          const t = n.nonconformanceType || 'Other';
          const row = byType.get(t) ?? { occ: 0, products: new Set<string>(), cost: 0, recent: 0, older: 0 };
          row.occ += 1;
          if (n.productCode) row.products.add(n.productCode);
          row.cost += Number(n.costImpact) || 0;
          const when = new Date(n.detectedDate ?? n.createdAt ?? 0).getTime();
          if (when >= cutoff) row.recent += 1; else row.older += 1;
          byType.set(t, row);
        }
        const total = ncrs.length;
        const defects: DefectAnalysis[] = Array.from(byType.entries())
          .map(([defectType, r]) => ({
            defectType,
            occurrences: r.occ,
            percentage: pct(r.occ, total),
            affectedProducts: r.products.size,
            estimatedCost: r.cost,
            trend: (r.recent > r.older ? 'increasing' : r.recent < r.older ? 'decreasing' : 'stable') as DefectAnalysis['trend'],
          }))
          .sort((x, y) => y.occurrences - x.occurrences);

        if (!cancelled) {
          setQualityMetrics(metrics);
          setProductQuality(products);
          setDefectAnalysis(defects);
        }
      } catch (err) {
        if (!cancelled) {
          setLoadError(err instanceof Error ? err.message : 'Failed to load');
          setQualityMetrics([]); setProductQuality([]); setDefectAnalysis([]);
        }
      } finally { if (!cancelled) setIsLoading(false); }
    })();
    return () => { cancelled = true; };
  }, [selectedPeriod]);

  const filteredProducts = productQuality.filter(product => {
    return filterCategory === 'all' || product.category === filterCategory;
  });

  const emptyMetrics: QualityMetric = {
    period: '',
    totalProduced: 0,
    totalInspected: 0,
    totalPassed: 0,
    totalRejected: 0,
    passRate: 0,
    rejectionRate: 0,
    firstPassYield: 0,
    reworkCount: 0,
    scrapCount: 0,
    ncrCount: 0,
    costOfQuality: 0,
  };
  const currentMetrics = qualityMetrics[0] ?? emptyMetrics;
  const previousMetrics = qualityMetrics[1] ?? emptyMetrics;

  const getTrendColor = (trend: string) => {
    switch (trend) {
      case 'improving': return 'text-green-700 bg-green-100';
      case 'stable': return 'text-blue-700 bg-blue-100';
      case 'declining': return 'text-red-700 bg-red-100';
      case 'increasing': return 'text-red-700 bg-red-100';
      case 'decreasing': return 'text-green-700 bg-green-100';
      default: return 'text-gray-700 bg-gray-100';
    }
  };

  const getTrendIcon = (trend: string) => {
    switch (trend) {
      case 'improving':
      case 'decreasing':
        return <TrendingUp className="w-4 h-4" />;
      case 'declining':
      case 'increasing':
        return <TrendingDown className="w-4 h-4" />;
      default:
        return <BarChart3 className="w-4 h-4" />;
    }
  };

  const getQualityScoreColor = (score: number) => {
    if (score >= 98) return 'text-green-600';
    if (score >= 95) return 'text-blue-600';
    if (score >= 90) return 'text-yellow-600';
    return 'text-red-600';
  };

  // Modal handlers
  const handleExport = () => {
    setIsExportOpen(true);
  };

  const handleExportSubmit = (_data: any) => {
    exportToCsv('quality-report', filteredProducts as unknown as Record<string, unknown>[]);
  };

  return (
    <div className="min-h-screen bg-gray-50 px-3 py-2">
      {isLoading && (<div className="mb-3 flex items-center gap-2 rounded-lg border border-blue-200 bg-blue-50 px-4 py-3 text-sm text-blue-700"><div className="h-4 w-4 animate-spin rounded-full border-2 border-blue-300 border-t-blue-600" />Loading…</div>)}
      {loadError && !isLoading && (<div className="mb-3 flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{loadError}</div>)}
      {/* Inline Header */}
      <div className="mb-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
        <div className="flex items-center gap-2">
          <button
            onClick={() => router.back()}
            className="p-2 hover:bg-gray-100 rounded-lg transition-colors"
          >
            <ArrowLeft className="w-5 h-5 text-gray-600" />
          </button>
          <div>
            <h1 className="text-2xl font-bold text-gray-900">Quality Reports & Analytics</h1>
            <p className="text-sm text-gray-500 mt-1">Comprehensive quality performance metrics and trends</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button onClick={handleExport} className="px-4 py-2 bg-white border border-gray-300 text-gray-700 rounded-lg hover:bg-gray-50 transition-colors flex items-center gap-2">
            <Download className="w-4 h-4" />
            <span>Export Report</span>
          </button>
        </div>
      </div>

      {/* Period Selector */}
      <div className="bg-white rounded-xl border border-gray-200 p-3 mb-3">
        <div className="flex items-center gap-2">
          <Calendar className="w-5 h-5 text-gray-400" />
          <select
            value={selectedPeriod}
            onChange={(e) => setSelectedPeriod(e.target.value)}
            className="px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
          >
            <option value="current-month">Current Month</option>
            <option value="last-month">Last Month</option>
          </select>
        </div>
      </div>

      {/* Summary Stats */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-2 mb-3">
        <div className="bg-gradient-to-br from-green-50 to-green-100 rounded-xl p-3 border border-green-200">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-green-600">Pass Rate</p>
              <p className="text-2xl font-bold text-green-900 mt-1">{currentMetrics.passRate}%</p>
              <p className="text-xs text-green-600 mt-1">
                {currentMetrics.passRate > previousMetrics.passRate ? '↑' : '↓'}
                {Math.abs(currentMetrics.passRate - previousMetrics.passRate).toFixed(1)}% vs last month
              </p>
            </div>
            <div className="p-3 bg-green-200 rounded-lg">
              <Award className="w-6 h-6 text-green-700" />
            </div>
          </div>
        </div>

        <div className="bg-gradient-to-br from-blue-50 to-blue-100 rounded-xl p-3 border border-blue-200">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-blue-600">First Pass Yield</p>
              <p className="text-2xl font-bold text-blue-900 mt-1">{currentMetrics.firstPassYield}%</p>
              <p className="text-xs text-blue-600 mt-1">
                {currentMetrics.firstPassYield > previousMetrics.firstPassYield ? '↑' : '↓'}
                {Math.abs(currentMetrics.firstPassYield - previousMetrics.firstPassYield).toFixed(1)}% vs last month
              </p>
            </div>
            <div className="p-3 bg-blue-200 rounded-lg">
              <BarChart3 className="w-6 h-6 text-blue-700" />
            </div>
          </div>
        </div>

        <div className="bg-gradient-to-br from-red-50 to-red-100 rounded-xl p-3 border border-red-200">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-red-600">Rejection Rate</p>
              <p className="text-2xl font-bold text-red-900 mt-1">{currentMetrics.rejectionRate}%</p>
              <p className="text-xs text-red-600 mt-1">
                {currentMetrics.rejectedCount} units rejected
              </p>
            </div>
            <div className="p-3 bg-red-200 rounded-lg">
              <AlertTriangle className="w-6 h-6 text-red-700" />
            </div>
          </div>
        </div>

        <div className="bg-gradient-to-br from-orange-50 to-orange-100 rounded-xl p-3 border border-orange-200">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-orange-600">Cost of Quality</p>
              <p className="text-2xl font-bold text-orange-900 mt-1">₹{((Number(currentMetrics.costOfQuality) || 0) / 100000).toFixed(1)}L</p>
              <p className="text-xs text-orange-600 mt-1">
                {currentMetrics.ncrCount} NCRs this month
              </p>
            </div>
            <div className="p-3 bg-orange-200 rounded-lg">
              <FileText className="w-6 h-6 text-orange-700" />
            </div>
          </div>
        </div>
      </div>

      {/* Monthly Trend */}
      <div className="bg-white rounded-xl border border-gray-200 p-3 mb-3">
        <h3 className="text-lg font-bold text-gray-900 mb-2">Monthly Quality Trend</h3>
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead className="bg-gray-50 border-b border-gray-200">
              <tr>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Period</th>
                <th className="px-4 py-3 text-right text-xs font-medium text-gray-500 uppercase">Produced</th>
                <th className="px-4 py-3 text-right text-xs font-medium text-gray-500 uppercase">Passed</th>
                <th className="px-4 py-3 text-right text-xs font-medium text-gray-500 uppercase">Pass Rate</th>
                <th className="px-4 py-3 text-right text-xs font-medium text-gray-500 uppercase">FPY</th>
                <th className="px-4 py-3 text-right text-xs font-medium text-gray-500 uppercase">Rework</th>
                <th className="px-4 py-3 text-right text-xs font-medium text-gray-500 uppercase">Scrap</th>
                <th className="px-4 py-3 text-right text-xs font-medium text-gray-500 uppercase">NCRs</th>
                <th className="px-4 py-3 text-right text-xs font-medium text-gray-500 uppercase">Cost</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-200">
              {qualityMetrics.map((metric, idx) => (
                <tr key={idx} className="hover:bg-gray-50">
                  <td className="px-4 py-3 text-sm font-medium text-gray-900">{metric.period}</td>
                  <td className="px-4 py-3 text-sm text-gray-900 text-right">{(metric.totalProduced ?? 0).toLocaleString()}</td>
                  <td className="px-4 py-3 text-sm text-green-600 text-right">{(metric.totalPassed ?? 0).toLocaleString()}</td>
                  <td className="px-4 py-3 text-sm font-bold text-right">
                    <span className={getQualityScoreColor(metric.passRate)}>{metric.passRate}%</span>
                  </td>
                  <td className="px-4 py-3 text-sm text-blue-600 text-right">{metric.firstPassYield}%</td>
                  <td className="px-4 py-3 text-sm text-yellow-600 text-right">{metric.reworkCount}</td>
                  <td className="px-4 py-3 text-sm text-red-600 text-right">{metric.scrapCount}</td>
                  <td className="px-4 py-3 text-sm text-orange-600 text-right">{metric.ncrCount}</td>
                  <td className="px-4 py-3 text-sm text-gray-900 text-right">₹{((Number(metric.costOfQuality) || 0) / 100000).toFixed(1)}L</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Product-wise Quality */}
      <div className="bg-white rounded-xl border border-gray-200 p-3 mb-3">
        <div className="flex items-center justify-between mb-2">
          <h3 className="text-lg font-bold text-gray-900">Product-wise Quality Performance</h3>
          <select
            value={filterCategory}
            onChange={(e) => setFilterCategory(e.target.value)}
            className="px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent text-sm"
          >
            <option value="all">All Categories</option>
            {Array.from(new Set(productQuality.map((p) => p.category))).map((c) => (
              <option key={c} value={c}>{c}</option>
            ))}
          </select>
        </div>
        <div className="space-y-3">
          {filteredProducts.map((product, idx) => (
            <div key={idx} className="p-4 bg-gray-50 rounded-lg">
              <div className="flex items-center justify-between mb-2">
                <div className="flex-1">
                  <div className="flex items-center gap-2 mb-1">
                    <h4 className="text-sm font-bold text-gray-900">{product.productCode}</h4>
                    <span className={`inline-flex items-center gap-1 px-2 py-1 rounded-full text-xs font-medium ${getTrendColor(product.trend)}`}>
                      {getTrendIcon(product.trend)}
                      {product.trend}
                    </span>
                  </div>
                  <p className="text-sm text-gray-600">{product.productName}</p>
                </div>
                <div className="text-right">
                  <p className="text-sm text-gray-500">Quality Score</p>
                  <p className={`text-2xl font-bold ${getQualityScoreColor(product.qualityScore)}`}>
                    {product.qualityScore}%
                  </p>
                </div>
              </div>
              <div className="grid grid-cols-4 gap-2 mt-3">
                <div>
                  <p className="text-xs text-gray-500">Total Produced</p>
                  <p className="text-sm font-semibold text-gray-900">{product.totalProduced}</p>
                </div>
                <div>
                  <p className="text-xs text-gray-500">Pass Rate</p>
                  <p className="text-sm font-semibold text-green-600">{product.passRate}%</p>
                </div>
                <div>
                  <p className="text-xs text-gray-500">Rejection Rate</p>
                  <p className="text-sm font-semibold text-red-600">{product.rejectionRate}%</p>
                </div>
                <div>
                  <p className="text-xs text-gray-500">Top Defects</p>
                  <p className="text-xs text-gray-700">{product.topDefects.slice(0, 2).join(', ')}</p>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Defect Analysis */}
      <div className="bg-white rounded-xl border border-gray-200 p-3">
        <h3 className="text-lg font-bold text-gray-900 mb-2">Defect Analysis - Pareto Chart</h3>
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead className="bg-gray-50 border-b border-gray-200">
              <tr>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Defect Type</th>
                <th className="px-4 py-3 text-right text-xs font-medium text-gray-500 uppercase">Occurrences</th>
                <th className="px-4 py-3 text-right text-xs font-medium text-gray-500 uppercase">Percentage</th>
                <th className="px-4 py-3 text-right text-xs font-medium text-gray-500 uppercase">Products</th>
                <th className="px-4 py-3 text-right text-xs font-medium text-gray-500 uppercase">Est. Cost</th>
                <th className="px-4 py-3 text-center text-xs font-medium text-gray-500 uppercase">Trend</th>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Visual</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-200">
              {defectAnalysis.map((defect, idx) => (
                <tr key={idx} className="hover:bg-gray-50">
                  <td className="px-4 py-3 text-sm font-medium text-gray-900">{defect.defectType}</td>
                  <td className="px-4 py-3 text-sm text-gray-900 text-right">{defect.occurrences}</td>
                  <td className="px-4 py-3 text-sm font-bold text-gray-900 text-right">{defect.percentage}%</td>
                  <td className="px-4 py-3 text-sm text-gray-700 text-right">{defect.affectedProducts}</td>
                  <td className="px-4 py-3 text-sm text-orange-600 text-right">₹{(defect.estimatedCost ?? 0).toLocaleString()}</td>
                  <td className="px-4 py-3 text-center">
                    <span className={`inline-flex items-center gap-1 px-2 py-1 rounded-full text-xs font-medium ${getTrendColor(defect.trend)}`}>
                      {getTrendIcon(defect.trend)}
                      {defect.trend}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    <div className="w-full bg-gray-200 rounded-full h-2">
                      <div
                        className="bg-red-500 h-2 rounded-full"
                        style={{ width: `${defect.percentage}%` }}
                      ></div>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Export Modal */}
      <ExportQualityReportModal
        isOpen={isExportOpen}
        onClose={() => setIsExportOpen(false)}
        onExport={handleExportSubmit}
      />
    </div>
  );
}
