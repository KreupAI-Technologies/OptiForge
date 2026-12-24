'use client';

import { Button } from '@/components/ui/button';
import type { JSX } from 'react';
import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { exportToCsv, printCurrentView } from '@/lib/export';
import { bomService, type BOM } from '@/services/bom.service';
import {
  ArrowLeft,
  ChevronRight,
  ChevronDown,
  Package,
  Layers,
  Hash,
  Banknote,
  Minimize2,
  Maximize2,
  Download,
  Printer,
} from 'lucide-react';
import { ExportMultiLevelModal, PrintPreviewModal } from '@/components/production/bom/BOMExportModals';
import { compactMoney, currencySign } from '@/lib/currency';

interface BOMComponent {
  id: string;
  level: number;
  itemCode: string;
  itemName: string;
  category: string;
  quantity: number;
  unit: string;
  unitCost: number;
  totalCost: number;
  scrapPercentage: number;
  leadTime: number;
  supplier: string;
  hasChildren: boolean;
  children?: BOMComponent[];
  expanded?: boolean; currency?: string;
}

export default function MultiLevelBOMPage() {
  const router = useRouter();
  const [selectedProduct, setSelectedProduct] = useState('');
  const [expandedNodes, setExpandedNodes] = useState<Set<string>>(new Set());
  const [showCosts, setShowCosts] = useState(true);
  const [isExportOpen, setIsExportOpen] = useState(false);
  const [isPrintOpen, setIsPrintOpen] = useState(false);

  const [boms, setBoms] = useState<BOM[]>([]);
  const [bomStructure, setBomStructure] = useState<BOMComponent[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  useEffect(() => {
    bomService
      .getAllBOMs()
      .then((rows) => {
        setBoms(rows);
        setSelectedProduct((now) => now || String(rows[0]?.id ?? ''));
        if (!rows.length) setIsLoading(false);
      })
      .catch((err) => {
        setLoadError(err instanceof Error ? err.message : 'Failed to load the BOMs');
        setIsLoading(false);
      });
  }, []);

  useEffect(() => {
    const bom = boms.find((b) => String(b.id) === selectedProduct);
    if (!bom) return;
    let cancelled = false;
    (async () => {
      setIsLoading(true);
      setLoadError(null);
      try {
        const lines = await bomService.explodeBOM(selectedProduct);
        const root: BOMComponent = {
          id: String(bom.id),
          level: 0,
          itemCode: bom.productCode,
          itemName: bom.productName,
          category: 'Finished Product',
          quantity: bom.baseQuantity,
          unit: bom.uom,
          unitCost: bom.totalCost / (bom.baseQuantity || 1),
          totalCost: bom.totalCost,
          scrapPercentage: 0,
          leadTime: 0,
          supplier: '',
          hasChildren: false,
          children: [],
        };
        // The lines come in tree order: a line belongs to the last one above it with a lower level.
        const above: BOMComponent[] = [root];
        lines.forEach((line, index) => {
          const level = Math.max(1, Number(line.level) || 1);
          const node: BOMComponent = {
            id: `${root.id}-${index}`,
            level,
            itemCode: line.itemCode,
            itemName: line.itemName,
            category: line.itemType ?? '',
            quantity: Number(line.quantity) || 0,
            unit: line.uom ?? '',
            unitCost: Number(line.unitCost) || 0,
            totalCost: Number(line.totalCost) || 0,
            scrapPercentage: 0,
            leadTime: Number(line.leadTimeDays) || 0,
            supplier: line.preferredVendorName ?? '',
            hasChildren: false,
            children: [],
            };
          while (above.length > 1 && above[above.length - 1].level >= level) above.pop();
          const parent = above[above.length - 1];
          parent.children?.push(node);
          parent.hasChildren = true;
          above.push(node);
        });
        if (cancelled) return;
        setBomStructure([root]);
        setExpandedNodes(new Set([root.id]));
      } catch (err) {
        if (!cancelled) {
          setLoadError(err instanceof Error ? err.message : 'Failed to load');
          setBomStructure([]);
        }
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [boms, selectedProduct]);

  const toggleNode = (nodeId: string) => {
    const newExpanded = new Set(expandedNodes);
    if (newExpanded.has(nodeId)) {
      newExpanded.delete(nodeId);
    } else {
      newExpanded.add(nodeId);
    }
    setExpandedNodes(newExpanded);
  };

  const expandAll = () => {
    const allIds = new Set<string>();
    const collectIds = (items: BOMComponent[]) => {
      items.forEach(item => {
        if (item.hasChildren) {
          allIds.add(item.id);
          if (item.children) collectIds(item.children);
        }
      });
    };
    collectIds(bomStructure);
    setExpandedNodes(allIds);
  };

  const collapseAll = () => {
    setExpandedNodes(new Set());
  };

  const renderBOMTree = (items: BOMComponent[]): JSX.Element[] => {
    return items.map((item) => {
      const isExpanded = expandedNodes.has(item.id);
      const indent = item.level * 32;

      return (
        <div key={item.id}>
          <div className={`flex items-center py-2 px-3 hover:bg-gray-50 border-b border-gray-100 ${
            item.level === 0 ? 'bg-blue-50 font-semibold' : ''
          }`}>
            <div className="flex items-center" style={{ minWidth: '400px', paddingLeft: `${indent}px` }}>
              {item.hasChildren ? (
                <button
                  onClick={() => toggleNode(item.id)}
                  className="mr-2 text-gray-500 hover:text-gray-700"
                >
                  {isExpanded ? (
                    <ChevronDown className="h-4 w-4" />
                  ) : (
                    <ChevronRight className="h-4 w-4" />
                  )}
                </button>
              ) : (
                <div className="w-6 mr-2" />
              )}
              <Package className={`h-4 w-4 mr-2 ${
                item.category === 'Finished Product' ? 'text-blue-600' :
                item.category === 'Sub-Assembly' ? 'text-purple-600' :
                item.category === 'Raw Material' ? 'text-orange-600' :
                'text-gray-600'
              }`} />
              <div>
                <div className="text-sm font-medium text-gray-900">{item.itemName}</div>
                <div className="text-xs text-gray-500">{item.itemCode}</div>
              </div>
            </div>

            <div className="text-sm text-gray-700" style={{ minWidth: '120px' }}>
              {item.category}
            </div>

            <div className="text-sm font-medium text-gray-900" style={{ minWidth: '100px' }}>
              {item.quantity} {item.unit}
            </div>

            {showCosts && (
              <>
                <div className="text-sm text-gray-700" style={{ minWidth: '120px' }}>
                  {currencySign(item.currency)}{(item.unitCost ?? 0).toLocaleString()}
                </div>
                <div className="text-sm font-medium text-blue-900" style={{ minWidth: '120px' }}>
                  {currencySign(item.currency)}{(item.totalCost ?? 0).toLocaleString()}
                </div>
              </>
            )}

            <div className="text-sm text-gray-600" style={{ minWidth: '100px' }}>
              {item.leadTime ? `${item.leadTime} days` : '-'}
            </div>

            <div className="text-sm text-gray-600" style={{ minWidth: '150px' }}>
              {item.supplier}
            </div>
          </div>

          {item.hasChildren && isExpanded && item.children && (
            <div>
              {renderBOMTree(item.children)}
            </div>
          )}
        </div>
      );
    });
  };

  const flatten = (items: BOMComponent[]): BOMComponent[] => items.flatMap((item) => [item, ...flatten(item.children ?? [])]);
  const allItems = flatten(bomStructure);
  const totals = {
    totalComponents: allItems.filter((item) => item.level > 0).length,
    totalLevels: Math.max(0, ...allItems.map((item) => item.level)),
    subAssemblies: allItems.filter((item) => item.level > 0 && item.hasChildren).length,
    // The cost of a line already holds the cost of the lines under it.
    totalCost: bomStructure.reduce((sum, item) => sum + item.totalCost, 0),
  };

  // Modal handlers
  const handleExport = () => {
    setIsExportOpen(true);
  };

  const handlePrint = () => {
    setIsPrintOpen(true);
  };

  const handleExportSubmit = (_config: any) => {
    exportToCsv('bom-multi-level', allItems.map(({ children: _children, expanded: _expanded, hasChildren: _has, id: _id, ...line }) => line) as unknown as Record<string, unknown>[]);
    setIsExportOpen(false);
  };

  const handlePrintSubmit = (_config: any) => {
    printCurrentView();
    setIsPrintOpen(false);
  };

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
            <h1 className="text-xl font-semibold text-gray-900">Multi-Level BOM View</h1>
            <p className="text-sm text-gray-600">Hierarchical component structure with indented levels</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            onClick={() => setShowCosts(!showCosts)}
          >
            <Banknote />
            {showCosts ? 'Hide' : 'Show'} Costs
          </Button>
          <Button
            variant="outline"
            onClick={handleExport}
          >
            <Download />
            Export
          </Button>
          <Button
            variant="outline"
            onClick={handlePrint}
          >
            <Printer />
            Print
          </Button>
        </div>
      </div>

      {/* Product Selection and Controls */}
      <div className="bg-white rounded-lg border border-gray-200 p-3 mb-3">
        <div className="flex flex-col sm:flex-row gap-2 items-start sm:items-center justify-between">
          <div className="flex-1">
            <label className="block text-sm font-medium text-gray-700 mb-2">Select Product</label>
            <select
              value={selectedProduct}
              onChange={(e) => setSelectedProduct(e.target.value)}
              className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
            >
              {boms.map((bom) => (
                <option key={bom.id} value={bom.id}>
                  {bom.productCode} - {bom.productName} (version {bom.version})
                </option>
              ))}
            </select>
          </div>
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              onClick={expandAll}
            >
              <Maximize2 />
              Expand All
            </Button>
            <Button
              variant="outline"
              onClick={collapseAll}
            >
              <Minimize2 />
              Collapse All
            </Button>
          </div>
        </div>
      </div>

      {/* Summary Stats */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-2 mb-2">
        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between mb-2">
            <span className="text-sm font-medium text-gray-600">Total Levels</span>
            <Layers className="h-4 w-4 text-gray-400" />
          </div>
          <div className="text-xl font-semibold text-gray-900">{totals.totalLevels}</div>
          <div className="text-xs text-gray-600 mt-1">Maximum depth</div>
        </div>

        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between mb-2">
            <span className="text-sm font-medium text-gray-600">Components</span>
            <Package className="h-4 w-4 text-gray-400" />
          </div>
          <div className="text-xl font-semibold text-gray-900">{totals.totalComponents}</div>
          <div className="text-xs text-gray-600 mt-1">Total items</div>
        </div>

        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between mb-2">
            <span className="text-sm font-medium text-gray-600">Total Cost</span>
            <Banknote className="h-4 w-4 text-gray-400" />
          </div>
          <div className="text-xl font-semibold text-gray-900">{compactMoney(Number(totals.totalCost) || 0)}</div>
          <div className="text-xs text-gray-600 mt-1">Manufacturing cost</div>
        </div>

        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between mb-2">
            <span className="text-sm font-medium text-gray-600">Sub-Assemblies</span>
            <Hash className="h-4 w-4 text-gray-400" />
          </div>
          <div className="text-xl font-semibold text-gray-900">{totals.subAssemblies}</div>
          <div className="text-xs text-gray-600 mt-1">Intermediate levels</div>
        </div>
      </div>

      {/* BOM Tree */}
      <div className="bg-white rounded-lg border border-gray-200 overflow-hidden">
        {/* Header */}
        <div className="flex items-center bg-gray-50 border-b border-gray-200 px-3 py-2 font-medium text-xs text-gray-500 capitalize">
          <div style={{ minWidth: '400px' }}>Component</div>
          <div style={{ minWidth: '120px' }}>Category</div>
          <div style={{ minWidth: '100px' }}>Quantity</div>
          {showCosts && (
            <>
              <div style={{ minWidth: '120px' }}>Unit Cost</div>
              <div style={{ minWidth: '120px' }}>Total Cost</div>
            </>
          )}
          <div style={{ minWidth: '100px' }}>Lead Time</div>
          <div style={{ minWidth: '150px' }}>Supplier</div>
        </div>

        {/* Tree Content */}
        <div className="overflow-x-auto">
          {renderBOMTree(bomStructure)}
        </div>
      </div>

      {/* Legend */}
      <div className="mt-3 bg-gray-50 rounded-lg p-3">
        <h3 className="text-sm font-medium text-gray-700 mb-2">Category Legend</h3>
        <div className="grid grid-cols-2 md:grid-cols-5 gap-2">
          <div className="flex items-center gap-2">
            <Package className="h-4 w-4 text-blue-600" />
            <span className="text-sm text-gray-600">Finished Product</span>
          </div>
          <div className="flex items-center gap-2">
            <Package className="h-4 w-4 text-purple-600" />
            <span className="text-sm text-gray-600">Sub-Assembly</span>
          </div>
          <div className="flex items-center gap-2">
            <Package className="h-4 w-4 text-orange-600" />
            <span className="text-sm text-gray-600">Raw Material</span>
          </div>
          <div className="flex items-center gap-2">
            <Package className="h-4 w-4 text-gray-600" />
            <span className="text-sm text-gray-600">Component</span>
          </div>
          <div className="flex items-center gap-2">
            <Package className="h-4 w-4 text-gray-600" />
            <span className="text-sm text-gray-600">Packaging</span>
          </div>
        </div>
      </div>

      {/* Modals */}
      <ExportMultiLevelModal
        isOpen={isExportOpen}
        onClose={() => setIsExportOpen(false)}
        onExport={handleExportSubmit}
      />

      <PrintPreviewModal
        isOpen={isPrintOpen}
        onClose={() => setIsPrintOpen(false)}
        onPrint={handlePrintSubmit}
      />
    </div>
  );
}
