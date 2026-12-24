'use client';

import { DataGrid } from '@/components/data-grid';
import { Button } from '@/components/ui/button';
import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { exportToCsv } from '@/lib/export';
import { bomService, type BOM } from '@/services/bom.service';
import { compareBoms, type ComponentComparison } from '@/components/production/bom/bom-compare';
import {
  ArrowLeft,
  GitCompare,
  TrendingUp,
  TrendingDown,
  Equal,
  Plus,
  Minus,
  AlertCircle,
  Download,
  Package,
} from 'lucide-react';
import { ExportComparisonModal } from '@/components/production/bom/BOMExportModals';
import { currencySign } from '@/lib/currency';

export default function BOMComparisonPage() {
  const router = useRouter();

  const [boms, setBoms] = useState<BOM[]>([]);
  const [selectedVersion1, setSelectedVersion1] = useState('');
  const [selectedVersion2, setSelectedVersion2] = useState('');
  const [pair, setPair] = useState<[BOM, BOM] | null>(null);
  const [filterChanges, setFilterChanges] = useState<'all' | 'changes-only'>('all');
  const [isExportOpen, setIsExportOpen] = useState(false);
  const [comparisons, setComparisons] = useState<ComponentComparison[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  // BOM list; default pair = the two latest versions of a product that has several.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      setIsLoading(true); setLoadError(null);
      try {
        const list = await bomService.getAllBOMs();
        if (cancelled) return;
        setBoms(list);
        const byVersion = (a: BOM, b: BOM) => Number(b.version) - Number(a.version) || (b.updatedAt ?? '').localeCompare(a.updatedAt ?? '');
        const products = new Map<string, BOM[]>();
        list.forEach((b) => products.set(b.productCode, [...(products.get(b.productCode) ?? []), b]));
        const versions = [...products.values()].find((v) => v.length >= 2)?.sort(byVersion) ?? [...list].sort(byVersion);
        setSelectedVersion1(versions[0]?.id ?? '');
        setSelectedVersion2(versions[1]?.id ?? versions[0]?.id ?? '');
        if (list.length === 0) setIsLoading(false);
      } catch (err) {
        if (!cancelled) { setLoadError(err instanceof Error ? err.message : 'Failed to load BOMs'); setIsLoading(false); }
      }
    })();
    return () => { cancelled = true; };
  }, []);

  // Components of the two chosen BOMs.
  useEffect(() => {
    if (!selectedVersion1 || !selectedVersion2) return;
    let cancelled = false;
    (async () => {
      setIsLoading(true); setLoadError(null);
      try {
        const [newer, older] = await Promise.all([bomService.getBOMById(selectedVersion1), bomService.getBOMById(selectedVersion2)]);
        if (cancelled) return;
        setPair([newer, older]);
        setComparisons(compareBoms(newer, older));
      } catch (err) {
        if (!cancelled) { setLoadError(err instanceof Error ? err.message : 'Failed to load the BOMs'); setComparisons([]); }
      } finally { if (!cancelled) setIsLoading(false); }
    })();
    return () => { cancelled = true; };
  }, [selectedVersion1, selectedVersion2]);

  const bomLabel = (b: BOM) => `${b.bomCode} v${b.version} (${b.status}), ${b.productName || b.productCode}`;

  const filteredComparisons = filterChanges === 'changes-only'
    ? comparisons.filter(c => c.changeType !== 'unchanged')
    : comparisons;

  // Handler functions
  const handleExport = () => {
    setIsExportOpen(true);
  };

  const handleExportSubmit = (_exportConfig: any) => {
    exportToCsv('bom-comparison', filteredComparisons as unknown as Record<string, unknown>[]);
    setIsExportOpen(false);
  };

  const getChangeTypeInfo = (changeType: string) => {
    const types = {
      'unchanged': { color: 'bg-gray-100 text-gray-800', icon: Equal, label: 'Unchanged' },
      'added': { color: 'bg-green-100 text-green-800', icon: Plus, label: 'Added' },
      'removed': { color: 'bg-red-100 text-red-800', icon: Minus, label: 'Removed' },
      'quantity-changed': { color: 'bg-blue-100 text-blue-800', icon: AlertCircle, label: 'Qty Changed' },
      'cost-changed': { color: 'bg-orange-100 text-orange-800', icon: AlertCircle, label: 'Cost Changed' },
      'both-changed': { color: 'bg-purple-100 text-purple-800', icon: AlertCircle, label: 'Both Changed' }
    };
    return types[changeType as keyof typeof types] || types.unchanged;
  };

  const renderChangeIndicator = (change: number, changePercent: number, type: 'quantity' | 'cost') => {
    if (change === 0) return <span className="text-gray-500 text-sm">-</span>;

    const isIncrease = change > 0;
    const Icon = isIncrease ? TrendingUp : TrendingDown;
    const colorClass = isIncrease ? 'text-red-600' : 'text-green-600';

    return (
      <div className={`flex items-center gap-1 ${colorClass}`}>
        <Icon className="h-3 w-3" />
        <span className="text-xs font-medium">
          {isIncrease ? '+' : ''}{type === 'cost' ? currencySign() : ''}{Math.abs(change).toLocaleString()}
          {type === 'quantity' ? '' : ''} ({isIncrease ? '+' : ''}{changePercent.toFixed(1)}%)
        </span>
      </div>
    );
  };

  // Calculate summary
  const version1Total = comparisons.reduce((sum, c) => sum + (c.version1TotalCost || 0), 0);
  const version2Total = comparisons.reduce((sum, c) => sum + (c.version2TotalCost || 0), 0);
  const totalCostChange = version1Total - version2Total;
  const totalCostChangePercent = version2Total ? (totalCostChange / version2Total) * 100 : 0;

  const changedComponents = comparisons.filter(c => c.changeType !== 'unchanged').length;
  const addedComponents = comparisons.filter(c => c.changeType === 'added').length;
  const removedComponents = comparisons.filter(c => c.changeType === 'removed').length;

  return (
    <div className="p-3">
      {isLoading && (<div className="mb-2 flex items-center gap-2 rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-sm text-blue-700"><div className="h-4 w-4 animate-spin rounded-full border-2 border-blue-300 border-t-blue-600" />Loading…</div>)}
      {loadError && !isLoading && (<div className="mb-2 flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{loadError}</div>)}
      {/* Inline Header */}
      <div className="mb-2 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <button
            onClick={() => router.back()}
            className="flex items-center gap-2 text-gray-600 hover:text-gray-900"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>Back</span>
          </button>
          <div className="h-6 w-px bg-gray-300" />
          <div>
            <h1 className="text-xl font-semibold text-gray-900">BOM Version Comparison</h1>
            <p className="text-sm text-gray-600">Compare components and costs between versions</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            onClick={handleExport}
          >
            <Download />
            Export Report
          </Button>
        </div>
      </div>

      {/* Product Info */}
      <div className="bg-white rounded-lg border border-gray-200 p-3 mb-2">
        <div className="flex items-center gap-3">
          <Package className="h-5 w-5 text-blue-600" />
          <div>
            <h2 className="text-base font-semibold text-gray-900">{pair ? pair[0].productName || pair[0].productCode : 'No BOM selected'}</h2>
            <p className="text-sm text-gray-600">
              {pair ? (pair[0].productCode === pair[1].productCode ? pair[0].productCode : `${pair[0].productCode} vs ${pair[1].productCode} (different products)`) : boms.length === 0 && !isLoading ? 'Create a BOM first.' : ''}
            </p>
          </div>
        </div>
      </div>

      {/* Version Selection */}
      <div className="bg-white rounded-lg border border-gray-200 p-3 mb-3">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-2 items-center">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">Version 1 (newer)</label>
            <select
              value={selectedVersion1}
              onChange={(e) => setSelectedVersion1(e.target.value)}
              className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
            >
              {boms.map(b => (
                <option key={b.id} value={b.id}>{bomLabel(b)}</option>
              ))}
            </select>
          </div>

          <div className="flex justify-center">
            <GitCompare className="h-5 w-5 text-gray-400" />
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">Version 2 (older)</label>
            <select
              value={selectedVersion2}
              onChange={(e) => setSelectedVersion2(e.target.value)}
              className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
            >
              {boms.map(b => (
                <option key={b.id} value={b.id}>{bomLabel(b)}</option>
              ))}
            </select>
          </div>
        </div>

        <div className="mt-3 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <input
              type="checkbox"
              id="changesOnly"
              checked={filterChanges === 'changes-only'}
              onChange={(e) => setFilterChanges(e.target.checked ? 'changes-only' : 'all')}
              className="rounded border-gray-300 text-blue-600"
            />
            <label htmlFor="changesOnly" className="text-sm text-gray-700">Show changes only</label>
          </div>
        </div>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-2 mb-2">
        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between mb-2">
            <span className="text-sm font-medium text-gray-600">Total Changes</span>
            <AlertCircle className="h-4 w-4 text-gray-400" />
          </div>
          <div className="text-xl font-semibold text-gray-900">{changedComponents}</div>
          <div className="text-xs text-gray-600 mt-1">Components modified</div>
        </div>

        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between mb-2">
            <span className="text-sm font-medium text-gray-600">Added</span>
            <Plus className="h-4 w-4 text-gray-400" />
          </div>
          <div className="text-xl font-semibold text-gray-900">{addedComponents}</div>
          <div className="text-xs text-gray-600 mt-1">New components</div>
        </div>

        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between mb-2">
            <span className="text-sm font-medium text-gray-600">Removed</span>
            <Minus className="h-4 w-4 text-gray-400" />
          </div>
          <div className="text-xl font-semibold text-gray-900">{removedComponents}</div>
          <div className="text-xs text-gray-600 mt-1">Components removed</div>
        </div>

        <div className={` ${totalCostChange <= 0 ? 'bg-green-50' : 'bg-red-50'} rounded-lg p-3`}>
          <div className="flex items-center justify-between mb-2">
            <span className={`text-sm font-medium ${totalCostChange <= 0 ? 'text-green-900' : 'text-red-900'}`}>Cost Impact</span>
            {totalCostChange <= 0 ? <TrendingDown className="h-4 w-4 text-green-600" /> : <TrendingUp className="h-4 w-4 text-red-600" />}
          </div>
          <div className={`text-xl font-semibold ${totalCostChange <= 0 ? 'text-green-900' : 'text-red-900'}`}>
            {totalCostChange > 0 ? '+' : totalCostChange < 0 ? '-' : ''}{currencySign()}{Math.abs(totalCostChange).toLocaleString('en-IN')}
          </div>
          <div className={`text-xs ${totalCostChange <= 0 ? 'text-green-700' : 'text-red-700'} mt-1`}>
            {totalCostChange > 0 ? '+' : ''}{totalCostChangePercent.toFixed(1)}% vs version 2
          </div>
        </div>
      </div>

      {/* Comparison Table */}
      <div className="bg-white rounded-lg border border-gray-200 overflow-hidden">
        <div className="overflow-x-auto">
          <DataGrid emptyText={null}>
            <thead>
              <tr>
                <th>
                  Component
                </th>
                <th>
                  Change Type
                </th>
                <th className="text-center" colSpan={2}>
                  Version 1 ({pair ? `v${pair[0].version}` : ''})
                </th>
                <th className="text-center" colSpan={2}>
                  Version 2 ({pair ? `v${pair[1].version}` : ''})
                </th>
                <th>
                  Qty Change
                </th>
                <th>
                  Cost Change
                </th>
              </tr>
              <tr className="bg-gray-50">
                <th></th>
                <th></th>
                <th>Quantity</th>
                <th>Total Cost</th>
                <th>Quantity</th>
                <th>Total Cost</th>
                <th></th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {filteredComparisons.map((comp) => {
                const typeInfo = getChangeTypeInfo(comp.changeType);
                const TypeIcon = typeInfo.icon;
                return (
                  <tr key={comp.id}>
                    <td>
                      <div>
                        <div className="font-medium text-gray-900">{comp.itemName}</div>
                        <div className="text-xs text-gray-500">{comp.itemCode} - {comp.category}</div>
                      </div>
                    </td>
                    <td>
                      <span className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-xs font-medium ${typeInfo.color}`}>
                        <TypeIcon className="h-3 w-3" />
                        {typeInfo.label}
                      </span>
                    </td>
                    <td className="text-center">
                      {comp.version1Quantity !== null ? (
                        <span className="text-gray-900">{comp.version1Quantity} {comp.unit}</span>
                      ) : (
                        <span className="text-gray-400">-</span>
                      )}
                    </td>
                    <td className="text-center">
                      {comp.version1TotalCost !== null ? (
                        <span className="font-medium text-gray-900">{currencySign()}{(comp.version1TotalCost ?? 0).toLocaleString()}</span>
                      ) : (
                        <span className="text-gray-400">-</span>
                      )}
                    </td>
                    <td className="text-center">
                      {comp.version2Quantity !== null ? (
                        <span className="text-gray-900">{comp.version2Quantity} {comp.unit}</span>
                      ) : (
                        <span className="text-gray-400">-</span>
                      )}
                    </td>
                    <td className="text-center">
                      {comp.version2TotalCost !== null ? (
                        <span className="font-medium text-gray-900">{currencySign()}{(comp.version2TotalCost ?? 0).toLocaleString()}</span>
                      ) : (
                        <span className="text-gray-400">-</span>
                      )}
                    </td>
                    <td>
                      {renderChangeIndicator(comp.quantityChange, comp.quantityChangePercent, 'quantity')}
                    </td>
                    <td>
                      {renderChangeIndicator(comp.costChange, comp.costChangePercent, 'cost')}
                    </td>
                  </tr>
                );
              })}
            </tbody>
            <tfoot className="bg-gray-50 border-t-2 border-gray-300">
              <tr>
                <td colSpan={3} className="text-right font-semibold text-gray-900">
                  Total Manufacturing Cost:
                </td>
                <td className="text-center font-semibold text-gray-900">
                  {currencySign()}{version1Total.toLocaleString()}
                </td>
                <td></td>
                <td className="text-center font-semibold text-gray-900">
                  {currencySign()}{version2Total.toLocaleString()}
                </td>
                <td></td>
                <td>
                  <div className={`flex items-center gap-1 ${totalCostChange >= 0 ? 'text-green-600' : 'text-red-600'}`}>
                    {totalCostChange >= 0 ? <TrendingDown className="h-4 w-4" /> : <TrendingUp className="h-4 w-4" />}
                    <span className="font-semibold">
                      {totalCostChange >= 0 ? '-' : '+'}{currencySign()}{Math.abs(totalCostChange).toLocaleString()}
                    </span>
                  </div>
                </td>
              </tr>
            </tfoot>
          </DataGrid>
        </div>
      </div>

      {/* Footer Info */}
      <div className="mt-3 text-sm text-gray-600">
        Showing {filteredComparisons.length} of {comparisons.length} components
      </div>

      {/* Modal */}
      <ExportComparisonModal
        isOpen={isExportOpen}
        onClose={() => setIsExportOpen(false)}
        onExport={handleExportSubmit}
        dateRange={{
          from: pair?.[1].effectiveDate || '',
          to: pair?.[0].effectiveDate || ''
        }}
      />
    </div>
  );
}
