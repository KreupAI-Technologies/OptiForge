'use client';

import { DataGrid } from '@/components/data-grid';
import { Button } from '@/components/ui/button';
import type { JSX } from 'react';
import { useState, useEffect } from 'react';
import { useRouter, useParams } from 'next/navigation';
import { ProductionOrphanService } from '@/services/production/production-orphan.service';
import { commonMastersService } from '@/services/common-masters.service';
import { bomService, type BOMType } from '@/services/bom.service';
import {
  ArrowLeft,
  Save,
  X,
  Plus,
  Trash2,
  Search,
  ChevronDown,
  ChevronRight,
  Banknote,
  AlertCircle,
  Info,
  ArrowUp,
  ArrowDown,
  Indent,
  Outdent,
} from 'lucide-react';
import { ListSelect } from '@/components/ui/ListSelect';

interface BOMComponent {
  id: string;
  level: number;
  itemCode: string;
  itemName: string;
  description: string;
  quantity: number;
  uom: string;
  itemType: 'raw_material' | 'component' | 'semi_finished' | 'assembly' | 'purchased_part';
  stockAvailable: number;
  costPerUnit: number;
  extendedCost: number;
  makeOrBuy: 'make' | 'buy';
  scrapPercent: number;
  isRequired: boolean;
  isPhantom: boolean;
  alternatives?: string;
  referenceDesignator?: string;
  assemblyNotes?: string;
  supplierPreference?: string;
  children?: BOMComponent[];
}

interface Product {
  code: string;
  name: string;
  description: string;
  drawingNumber: string;
  uom: string;
  category: string;
}

interface BOM {
  id: string;
  bomNumber: string;
  productCode: string;
  productName: string;
  productDescription: string;
  drawingNumber: string;
  version: string;
  revision: string;
  bomType: BOMType;
  effectiveDate: string;
  expiryDate: string;
  batchSize: number;
  leadTime: number;
  scrapPercentage: number;
  uom: string;
  components: BOMComponent[];
}

type ItemOption = { code: string; name: string; description: string; type: string; uom: string; stock: number; cost: number };
const mapItemType = (t?: string): string => {
  const key = (t || '').toLowerCase();
  if (key.includes('raw')) return 'raw_material';
  if (key.includes('semi')) return 'semi_finished';
  if (key.includes('assembl')) return 'assembly';
  if (key.includes('purchas')) return 'purchased_part';
  if (key.includes('component')) return 'component';
  return 'raw_material';
};

const emptyBOM: BOM = {
  id: '',
  bomNumber: '',
  productCode: '',
  productName: '',
  productDescription: '',
  drawingNumber: '',
  version: '',
  revision: '',
  bomType: 'Manufacture',
  effectiveDate: '',
  expiryDate: '',
  batchSize: 0,
  leadTime: 0,
  scrapPercentage: 0,
  uom: '',
  components: [],
};

const itemTypeColors = {
  raw_material: 'bg-orange-100 text-orange-700',
  component: 'bg-blue-100 text-blue-700',
  semi_finished: 'bg-purple-100 text-purple-700',
  assembly: 'bg-teal-100 text-teal-700',
  purchased_part: 'bg-pink-100 text-pink-700',
};

const itemTypeLabels = {
  raw_material: 'Raw Material',
  component: 'Component',
  semi_finished: 'Semi-Finished',
  assembly: 'Assembly',
  purchased_part: 'Purchased Part',
};

/** BOM lines (flat, ordered, with levels) as the screen's component tree. */
function componentsFromItems(rows: any[]): BOMComponent[] {
  const sorted = [...rows].sort((a, b) => (Number(a.sequenceNumber) || 0) - (Number(b.sequenceNumber) || 0));
  const roots: BOMComponent[] = [];
  const stack: BOMComponent[] = [];
  for (const r of sorted) {
    const level = Math.max(1, Number(r.level) || 1);
    const quantity = Number(r.quantity) || 0;
    const cost = Number(r.unitCost) || 0;
    const type = String(r.itemType ?? '');
    const node: BOMComponent = {
      id: String(r.id ?? `${r.itemCode}-${r.sequenceNumber}`),
      level,
      itemCode: r.itemCode ?? '',
      itemName: r.itemName ?? '',
      description: r.description ?? '',
      quantity,
      uom: r.uom ?? '',
      itemType: type === 'Sub-Assembly' ? 'assembly' : 'component',
      stockAvailable: 0,
      costPerUnit: cost,
      extendedCost: quantity * cost,
      makeOrBuy: r.supplyType === 'Manufacture' ? 'make' : 'buy',
      scrapPercent: Number(r.scrapPercentage) || 0,
      isRequired: true,
      isPhantom: false,
      children: [],
    };
    while (stack.length && stack[stack.length - 1].level >= level) stack.pop();
    const parent = stack[stack.length - 1];
    if (parent) parent.children!.push(node);
    else roots.push(node);
    stack.push(node);
  }
  return roots;
}

/** The component tree as ordered rows for PUT /production/bom/:id/components. */
function componentsToRows(tree: BOMComponent[]) {
  const rows: Array<{
    itemCode: string;
    itemName: string;
    description?: string;
    quantity: number;
    uom?: string;
    itemType: string;
    scrapPercentage: number;
    unitCost: number;
    level: number;
    sequenceNumber: number;
    makeOrBuy: 'make' | 'buy';
  }> = [];
  const walk = (nodes: BOMComponent[], level: number) => {
    for (const c of nodes) {
      rows.push({
        itemCode: c.itemCode,
        itemName: c.itemName || c.itemCode,
        description: c.description || undefined,
        quantity: Number(c.quantity),
        uom: c.uom || undefined,
        itemType: c.itemType === 'assembly' || c.itemType === 'semi_finished' ? 'Sub-Assembly' : 'Component',
        scrapPercentage: Number(c.scrapPercent) || 0,
        unitCost: Number(c.costPerUnit) || 0,
        level,
        sequenceNumber: rows.length + 1,
        makeOrBuy: c.makeOrBuy,
      });
      if (c.children?.length) walk(c.children, level + 1);
    }
  };
  walk(tree, 1);
  return rows;
}

export default function BOMEditPage() {
  const router = useRouter();
  const params = useParams();
  const [bom, setBom] = useState<BOM>(emptyBOM);
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);
  const [components, setComponents] = useState<BOMComponent[]>([]);
  const [showItemSearch, setShowItemSearch] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [expandedComponents, setExpandedComponents] = useState<Set<string>>(new Set(['1', '2']));
  const [validationErrors, setValidationErrors] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [items, setItems] = useState<ItemOption[]>([]);
  const [status, setStatus] = useState('');
  const [originalProductCode, setOriginalProductCode] = useState('');
  const [saving, setSaving] = useState(false);
  const [products, setProducts] = useState<Product[]>([]);

  const bomId = params.id as string;

  useEffect(() => {
    (async () => {
      try {
        const raw = await commonMastersService.getItemsFull('default-company-id');
        setItems(
          (raw || []).map((i) => ({
            code: i.code,
            name: i.name,
            description: i.description || '',
            type: mapItemType(i.itemType),
            uom: i.uom?.name || i.uom?.code || '',
            stock: 0,
            cost: i.costPrice ?? i.purchasePrice ?? 0,
          }))
        );
        setProducts(
          (raw || [])
            .filter((i) => (i.itemType || '').toUpperCase().includes('FINISH') || (i.itemType || '').toUpperCase().includes('ASSEMBL'))
            .map((i) => ({
              code: i.code,
              name: i.name,
              description: i.description || '',
              drawingNumber: '',
              uom: i.uom?.name || i.uom?.code || '',
              category: i.itemType || '',
            }))
        );
      } catch {
        setItems([]);
        setProducts([]);
      }
    })();
  }, []);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    ProductionOrphanService.getBom(bomId)
      .then((data) => {
        if (cancelled) return;
        const r = data || {};
        const day = (v: unknown) => (v ? String(v).slice(0, 10) : '');
        setBom((prev) => ({
          ...prev,
          id: String(r.id ?? prev.id),
          bomNumber: r.bomCode ?? prev.bomNumber,
          productCode: r.itemCode ?? prev.productCode,
          bomType: r.bomType ?? prev.bomType,
          productName: r.itemName ?? prev.productName,
          productDescription: r.description ?? prev.productDescription,
          drawingNumber: r.drawingNumber ?? prev.drawingNumber,
          version: r.version != null ? String(r.version) : prev.version,
          revision: r.revision ?? prev.revision,
          effectiveDate: day(r.effectiveFrom) || prev.effectiveDate,
          expiryDate: day(r.effectiveTo) || prev.expiryDate,
          batchSize: Number(r.quantity ?? r.batchSize ?? prev.batchSize) || 0,
          leadTime: Number(r.leadTimeDays ?? prev.leadTime) || 0,
          scrapPercentage: Number(r.scrapPercentage ?? prev.scrapPercentage) || 0,
          uom: r.uom ?? prev.uom,
        }));
        setStatus(String(r.status ?? ''));
        setOriginalProductCode(r.itemCode ?? '');
        const tree = componentsFromItems(Array.isArray(r.items) ? r.items : []);
        setComponents(tree);
        setExpandedComponents(new Set(tree.map((c) => c.id)));
      })
      .catch((e) => {
        if (!cancelled) setError(e?.message || 'Failed to load BOM');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [bomId]);

  const toggleComponent = (id: string) => {
    const newExpanded = new Set(expandedComponents);
    if (newExpanded.has(id)) {
      newExpanded.delete(id);
    } else {
      newExpanded.add(id);
    }
    setExpandedComponents(newExpanded);
  };

  const calculateExtendedCost = (quantity: number, costPerUnit: number): number => {
    return quantity * costPerUnit;
  };

  const calculateTotalCost = (comps: BOMComponent[]): number => {
    let total = 0;
    comps.forEach((comp) => {
      total += comp.extendedCost;
      if (comp.children) {
        total += calculateTotalCost(comp.children);
      }
    });
    return total;
  };

  const handleProductChange = (productCode: string) => {
    const product = products.find((p) => p.code === productCode);
    if (product) {
      setSelectedProduct(product);
      setBom({
        ...bom,
        productCode: product.code,
        productName: product.name,
        productDescription: product.description,
        drawingNumber: product.drawingNumber,
        uom: product.uom,
      });
    }
  };

  const handleItemSelect = (componentId: string, item: any, parentComponent?: BOMComponent) => {
    const updateComponentItem = (comps: BOMComponent[]): BOMComponent[] => {
      return comps.map((comp) => {
        if (comp.id === componentId) {
          const newComp = {
            ...comp,
            itemCode: item.code,
            itemName: item.name,
            description: item.description,
            uom: item.uom,
            itemType: item.type,
            stockAvailable: item.stock,
            costPerUnit: item.cost,
            extendedCost: calculateExtendedCost(comp.quantity, item.cost),
          };
          return newComp;
        }
        if (comp.children) {
          return {
            ...comp,
            children: updateComponentItem(comp.children),
          };
        }
        return comp;
      });
    };

    setComponents(updateComponentItem(components));
    setShowItemSearch(null);
  };

  const handleQuantityChange = (componentId: string, quantity: number) => {
    const updateQuantity = (comps: BOMComponent[]): BOMComponent[] => {
      return comps.map((comp) => {
        if (comp.id === componentId) {
          return {
            ...comp,
            quantity,
            extendedCost: calculateExtendedCost(quantity, comp.costPerUnit),
          };
        }
        if (comp.children) {
          return {
            ...comp,
            children: updateQuantity(comp.children),
          };
        }
        return comp;
      });
    };

    setComponents(updateQuantity(components));
  };

  const handleScrapPercentChange = (componentId: string, scrapPercent: number) => {
    const updateScrap = (comps: BOMComponent[]): BOMComponent[] => {
      return comps.map((comp) => {
        if (comp.id === componentId) {
          return { ...comp, scrapPercent };
        }
        if (comp.children) {
          return {
            ...comp,
            children: updateScrap(comp.children),
          };
        }
        return comp;
      });
    };

    setComponents(updateScrap(components));
  };

  const addComponent = (level: number, parentId?: string) => {
    const newComponent: BOMComponent = {
      id: `new-${Date.now()}`,
      level,
      itemCode: '',
      itemName: '',
      description: '',
      quantity: 1,
      uom: '',
      itemType: 'raw_material',
      stockAvailable: 0,
      costPerUnit: 0,
      extendedCost: 0,
      makeOrBuy: 'buy',
      scrapPercent: 0,
      isRequired: true,
      isPhantom: false,
    };

    if (parentId) {
      const addToParent = (comps: BOMComponent[]): BOMComponent[] => {
        return comps.map((comp) => {
          if (comp.id === parentId) {
            return {
              ...comp,
              children: [...(comp.children || []), newComponent],
            };
          }
          if (comp.children) {
            return {
              ...comp,
              children: addToParent(comp.children),
            };
          }
          return comp;
        });
      };
      setComponents(addToParent(components));
      setExpandedComponents(new Set(Array.from(expandedComponents).concat(parentId)));
    } else {
      setComponents([...components, newComponent]);
    }
  };

  const removeComponent = (componentId: string) => {
    const removeFromTree = (comps: BOMComponent[]): BOMComponent[] => {
      return comps
        .filter((comp) => comp.id !== componentId)
        .map((comp) => ({
          ...comp,
          children: comp.children ? removeFromTree(comp.children) : undefined,
        }));
    };

    setComponents(removeFromTree(components));
  };

  /** Rewrites the list of siblings the component is in. */
  const withSiblings = (
    comps: BOMComponent[],
    componentId: string,
    change: (siblings: BOMComponent[], index: number) => BOMComponent[],
  ): BOMComponent[] => {
    const index = comps.findIndex((c) => c.id === componentId);
    if (index >= 0) return change([...comps], index);
    return comps.map((c) => (c.children ? { ...c, children: withSiblings(c.children, componentId, change) } : c));
  };

  /** Sets each component's level from its place in the tree (top level = 1). */
  const withLevels = (comps: BOMComponent[], level = 1): BOMComponent[] =>
    comps.map((c) => ({ ...c, level, children: c.children && withLevels(c.children, level + 1) }));

  /** Makes the component a child of the one above it. */
  const indentComponent = (componentId: string) =>
    setComponents(
      withLevels(withSiblings(components, componentId, (siblings, i) => {
        if (i === 0) return siblings;
        const [moved] = siblings.splice(i, 1);
        const parentId = siblings[i - 1].id;
        setExpandedComponents((open) => new Set([...open, parentId]));
        siblings[i - 1] = { ...siblings[i - 1], children: [...(siblings[i - 1].children ?? []), moved] };
        return siblings;
      })),
    );

  /** Puts the component next to its parent, one level up. */
  const outdentComponent = (componentId: string) => {
    const lift = (comps: BOMComponent[]): BOMComponent[] =>
      comps.flatMap((c) => {
        const moved = c.children?.find((child) => child.id === componentId);
        if (moved) return [{ ...c, children: c.children?.filter((child) => child.id !== componentId) }, moved];
        return [c.children ? { ...c, children: lift(c.children) } : c];
      });
    setComponents(withLevels(lift(components)));
  };

  const moveComponent = (componentId: string, by: -1 | 1) =>
    setComponents(
      withSiblings(components, componentId, (siblings, i) => {
        const to = i + by;
        if (to < 0 || to >= siblings.length) return siblings;
        [siblings[i], siblings[to]] = [siblings[to], siblings[i]];
        return siblings;
      }),
    );
  const moveComponentUp = (componentId: string) => moveComponent(componentId, -1);
  const moveComponentDown = (componentId: string) => moveComponent(componentId, 1);

  const validateBOM = (): boolean => {
    const errors: string[] = [];

    if (!bom.productCode) {
      errors.push('Please select a product');
    }

    if (components.length === 0) {
      errors.push('BOM must have at least one component');
    }

    const validateComponents = (comps: BOMComponent[]) => {
      comps.forEach((comp) => {
        if (!comp.itemCode) {
          errors.push(`Component at level ${comp.level} is missing item code`);
        }
        if (comp.quantity <= 0) {
          errors.push(`${comp.itemCode}: Quantity must be greater than 0`);
        }
        if (comp.children) {
          validateComponents(comp.children);
        }
      });
    };

    validateComponents(components);

    setValidationErrors(errors);
    return errors.length === 0;
  };

  const handleSave = async () => {
    if (!validateBOM()) return;
    setSaving(true);
    setError(null);
    try {
      const header: Record<string, unknown> = {
        bomType: bom.bomType || undefined,
        revision: bom.revision || undefined,
        drawingNumber: bom.drawingNumber || undefined,
        description: bom.productDescription || undefined,
        effectiveFrom: bom.effectiveDate || undefined,
        effectiveTo: bom.expiryDate || undefined,
        quantity: Number(bom.batchSize) > 0 ? Number(bom.batchSize) : undefined,
        uom: bom.uom || undefined,
        leadTimeDays: Number(bom.leadTime) || 0,
        scrapPercentage: Number(bom.scrapPercentage) || 0,
      };
      const version = parseInt(bom.version, 10);
      if (Number.isFinite(version) && version > 0) header.version = version;
      if (bom.productCode && bom.productCode !== originalProductCode) {
        // A different product: the header needs its item master id too.
        const [hit] = await ProductionOrphanService.resolveItems([bom.productCode]);
        if (!hit?.itemId) throw new Error(`Product ${bom.productCode} is not in the item master`);
        Object.assign(header, { itemId: hit.itemId, itemCode: bom.productCode, itemName: bom.productName });
      }
      await bomService.updateHeader(bomId, header);
      await bomService.replaceComponents(bomId, componentsToRows(components));
      router.push(`/production/bom/view/${bomId}`);
    } catch (e: any) {
      setError(e?.response?.data?.message ?? e?.message ?? 'Failed to save the BOM');
    } finally {
      setSaving(false);
    }
  };

  const handleCancel = () => {
    if (confirm('Are you sure you want to cancel? All unsaved changes will be lost.')) {
      router.push('/production/bom');
    }
  };

  const renderComponentRow = (component: BOMComponent, parentId?: string): JSX.Element[] => {
    const isExpanded = expandedComponents.has(component.id);
    const hasChildren = component.children && (component.children ?? []).length > 0;
    const isSearching = showItemSearch === component.id;

    const rows: JSX.Element[] = [
      <tr key={component.id}>
        <td>
          <div className="flex items-center space-x-2" style={{ paddingLeft: `${component.level * 24}px` }}>
            {hasChildren ? (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => toggleComponent(component.id)}
              >
                {isExpanded ? (
                  <ChevronDown className="h-4 w-4 text-gray-600" />
                ) : (
                  <ChevronRight className="h-4 w-4 text-gray-600" />
                )}
              </Button>
            ) : (
              <span className="w-5"></span>
            )}
            <span className="inline-flex items-center justify-center h-6 w-6 rounded-full bg-blue-100 text-blue-700 text-xs font-semibold">
              {component.level}
            </span>
          </div>
        </td>
        <td>
          <div className="relative">
            {!component.itemCode ? (
              <button
                onClick={() => setShowItemSearch(component.id)}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg text-left text-gray-500 hover:bg-gray-50 flex items-center justify-between"
              >
                <span>Select item...</span>
                <Search className="h-4 w-4" />
              </button>
            ) : (
              <div className="flex items-center space-x-2">
                <div className="flex-1">
                  <div className="font-mono font-semibold text-gray-900">{component.itemCode}</div>
                  <div className="text-xs text-gray-600">{component.itemName}</div>
                </div>
                <Button
                  variant="ghost"
                  size="icon"
                  onClick={() => setShowItemSearch(component.id)}
                  className="h-7 w-7"
                >
                  <Search />
                </Button>
              </div>
            )}

            {isSearching && (
              <div className="absolute top-full left-0 mt-1 w-96 bg-white border border-gray-300 rounded-lg shadow-xl z-10 max-h-64 overflow-y-auto">
                <div className="p-2 border-b border-gray-200">
                  <input
                    type="text"
                    placeholder="Search items..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                    autoFocus
                  />
                </div>
                <div className="max-h-48 overflow-y-auto">
                  {items
                    .filter(
                      (item) =>
                        (item.code ?? '').toLowerCase().includes(searchQuery.toLowerCase()) ||
                        (item.name ?? '').toLowerCase().includes(searchQuery.toLowerCase())
                    )
                    .map((item) => (
                      <button
                        key={item.code}
                        onClick={() => handleItemSelect(component.id, item)}
                        className="w-full px-3 py-2 text-left hover:bg-blue-50 border-b border-gray-100 last:border-0"
                      >
                        <div className="font-mono font-semibold text-gray-900">{item.code}</div>
                        <div className="text-xs text-gray-600">{item.name}</div>
                        <div className="flex items-center space-x-2 mt-1">
                          <span className={`px-1.5 py-0.5 text-xs font-semibold rounded ${itemTypeColors[item.type as keyof typeof itemTypeColors]}`}>
                            {itemTypeLabels[item.type as keyof typeof itemTypeLabels]}
                          </span>
                          <span className="text-xs text-gray-500">Stock: {item.stock}</span>
                        </div>
                      </button>
                    ))}
                </div>
                <div className="p-2 border-t border-gray-200 flex justify-end">
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => setShowItemSearch(null)}
                  >
                    Close
                  </Button>
                </div>
              </div>
            )}
          </div>
        </td>
        <td>
          <input
            type="number"
            value={component.quantity}
            onChange={(e) => handleQuantityChange(component.id, parseFloat(e.target.value) || 0)}
            className="h-8 w-24 text-center rounded border border-gray-300 px-2 text-sm"
            step="0.01"
            min="0"
          />
        </td>
        <td>
          <span className="text-gray-700">{component.uom}</span>
        </td>
        <td>
          <input
            type="number"
            value={component.scrapPercent}
            onChange={(e) => handleScrapPercentChange(component.id, parseFloat(e.target.value) || 0)}
            className="h-8 w-20 text-center rounded border border-gray-300 px-2 text-sm"
            step="0.1"
            min="0"
            max="100"
          />
        </td>
        <td>
          <div className="flex items-center justify-end text-gray-900">
            <Banknote className="h-3.5 w-3.5" />
            <span>{Number(component.costPerUnit ?? 0).toFixed(2)}</span>
          </div>
        </td>
        <td>
          <div className="flex items-center justify-end text-gray-900 font-semibold">
            <Banknote className="h-4 w-4" />
            <span>{Number(component.extendedCost ?? 0).toFixed(2)}</span>
          </div>
        </td>
        <td>
          <select
            value={component.makeOrBuy}
            onChange={(e) => {
              const updateMakeOrBuy = (comps: BOMComponent[]): BOMComponent[] => {
                return comps.map((comp) => {
                  if (comp.id === component.id) {
                    return { ...comp, makeOrBuy: e.target.value as 'make' | 'buy' };
                  }
                  if (comp.children) {
                    return { ...comp, children: updateMakeOrBuy(comp.children) };
                  }
                  return comp;
                });
              };
              setComponents(updateMakeOrBuy(components));
            }}
            className="h-8 rounded border border-gray-300 px-2 text-sm"
          >
            <option value="make">Make</option>
            <option value="buy">Buy</option>
          </select>
        </td>
        <td>
          <div className="flex items-center space-x-1">
            <label className="flex items-center">
              <input
                type="checkbox"
                checked={component.isRequired}
                onChange={(e) => {
                  const updateRequired = (comps: BOMComponent[]): BOMComponent[] => {
                    return comps.map((comp) => {
                      if (comp.id === component.id) {
                        return { ...comp, isRequired: e.target.checked };
                      }
                      if (comp.children) {
                        return { ...comp, children: updateRequired(comp.children) };
                      }
                      return comp;
                    });
                  };
                  setComponents(updateRequired(components));
                }}
                className="mr-1"
              />
              <span className="text-xs text-gray-600">Req</span>
            </label>
            <label className="flex items-center ml-2">
              <input
                type="checkbox"
                checked={component.isPhantom}
                onChange={(e) => {
                  const updatePhantom = (comps: BOMComponent[]): BOMComponent[] => {
                    return comps.map((comp) => {
                      if (comp.id === component.id) {
                        return { ...comp, isPhantom: e.target.checked };
                      }
                      if (comp.children) {
                        return { ...comp, children: updatePhantom(comp.children) };
                      }
                      return comp;
                    });
                  };
                  setComponents(updatePhantom(components));
                }}
                className="mr-1"
              />
              <span className="text-xs text-gray-600">Phantom</span>
            </label>
          </div>
        </td>
        <td>
          <div className="flex items-center space-x-1">
            {component.level < 3 && (
              <Button
                variant="ghost"
                size="icon"
                onClick={() => addComponent(component.level + 1, component.id)}
                className="h-7 w-7"
              >
                <Plus />
              </Button>
            )}
            <Button
              variant="ghost"
              size="icon"
              title="Move up"
              onClick={() => moveComponentUp(component.id)}
              className="h-7 w-7"
            >
              <ArrowUp />
            </Button>
            <Button
              variant="ghost"
              size="icon"
              title="Move down"
              onClick={() => moveComponentDown(component.id)}
              className="h-7 w-7"
            >
              <ArrowDown />
            </Button>
            {component.level > 1 && (
              <Button
                variant="ghost"
                size="icon"
                title="Outdent"
                onClick={() => outdentComponent(component.id)}
                className="h-7 w-7"
              >
                <Outdent />
              </Button>
            )}
            {component.level < 3 && (
              <Button
                variant="ghost"
                size="icon"
                title="Indent"
                onClick={() => indentComponent(component.id)}
                className="h-7 w-7"
              >
                <Indent />
              </Button>
            )}
            <Button
              variant="ghost"
              size="icon"
              title="Remove"
              onClick={() => removeComponent(component.id)}
              className="text-red-700 h-7 w-7"
            >
              <Trash2 />
            </Button>
          </div>
        </td>
      </tr>,
    ];

    if (isExpanded && hasChildren && component.children) {
      (component.children ?? []).forEach((child) => {
        rows.push(...renderComponentRow(child, component.id));
      });
    }

    return rows;
  };

  return (
    <div className="p-3">
      {loading && (
        <div className="mb-2 rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-sm text-blue-700">
          Loading BOM…
        </div>
      )}
      {error && (
        <div className="mb-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
          {error}
        </div>
      )}
      {status && status !== 'Draft' && (
        <div className="mb-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-800">
          This BOM is {status}. Only a draft BOM can be edited: copy it as a new version from the BOM list.
        </div>
      )}
      {/* Header */}
      <div className="mb-2">
        <button
          onClick={() => router.push('/production/bom')}
          className="flex items-center space-x-2 text-gray-600 hover:text-gray-900 mb-2"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>Back to BOM List</span>
        </button>

        <div className="flex items-start justify-between">
          <div className="flex items-start space-x-3">
            <div>
              <h1 className="text-xl font-semibold text-gray-900">Edit Bill of Materials</h1>
              <p className="text-sm text-gray-500 mt-1">{bom.bomNumber}</p>
            </div>
          </div>

          <div className="flex items-center space-x-2">
            <Button
              onClick={handleSave}
              disabled={saving || (status !== '' && status !== 'Draft')}
            >
              <Save />
              <span>{saving ? 'Saving...' : 'Save Changes'}</span>
            </Button>
            <Button
              variant="outline"
              onClick={handleCancel}
            >
              <X />
              <span>Cancel</span>
            </Button>
          </div>
        </div>
      </div>

      {/* Validation Errors */}
      {validationErrors.length > 0 && (
        <div className="mb-2 bg-red-50 border border-red-200 rounded-lg p-3">
          <div className="flex items-start space-x-2">
            <AlertCircle className="h-4 w-4 text-red-600 flex-shrink-0 mt-0.5" />
            <div className="flex-1">
              <h4 className="text-sm font-semibold text-red-900 mb-2">Please fix the following errors:</h4>
              <ul className="list-disc list-inside space-y-1">
                {validationErrors.map((error, index) => (
                  <li key={index} className="text-sm text-red-700">{error}</li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      )}

      {/* BOM Details Form */}
      <div className="bg-white rounded-lg border border-gray-200 p-3 mb-3">
        <h3 className="text-sm font-semibold text-gray-900 mb-2 flex items-center space-x-2">
          <span>BOM Header Information</span>
        </h3>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2">
          {/* Product Selection */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Product <span className="text-red-500">*</span>
            </label>
            <select
              value={bom.productCode}
              onChange={(e) => handleProductChange(e.target.value)}
              className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
            >
              <option value="">Select Product</option>
              {bom.productCode && !products.some((p) => p.code === bom.productCode) && (
                <option value={bom.productCode}>
                  {bom.productCode} - {bom.productName}
                </option>
              )}
              {products.map((product) => (
                <option key={product.code} value={product.code}>
                  {product.code} - {product.name}
                </option>
              ))}
            </select>
          </div>

          {/* Version */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Version</label>
            <input
              type="text"
              value={bom.version}
              onChange={(e) => setBom({ ...bom, version: e.target.value })}
              className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
              placeholder="V1.0"
            />
          </div>

          {/* Revision */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Revision</label>
            <input
              type="text"
              value={bom.revision}
              onChange={(e) => setBom({ ...bom, revision: e.target.value })}
              className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
              placeholder="R1"
            />
          </div>

          {/* BOM Type */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">BOM Type</label>
            <ListSelect list="bom_type" keepEmpty
              value={bom.bomType}
              onChange={(e) => setBom({ ...bom, bomType: e.target.value as BOMType })}
              className="h-8 w-full rounded border border-gray-300 px-2 text-sm" />
          </div>

          {/* Effective Date */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Effective Date</label>
            <input
              type="date"
              value={bom.effectiveDate}
              onChange={(e) => setBom({ ...bom, effectiveDate: e.target.value })}
              className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
            />
          </div>

          {/* Expiry Date */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Expiry Date</label>
            <input
              type="date"
              value={bom.expiryDate}
              onChange={(e) => setBom({ ...bom, expiryDate: e.target.value })}
              className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
            />
          </div>

          {/* Batch Size */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Batch Size</label>
            <input
              type="number"
              value={bom.batchSize}
              onChange={(e) => setBom({ ...bom, batchSize: parseInt(e.target.value) || 0 })}
              className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
              placeholder="10"
              min="1"
            />
          </div>

          {/* Lead Time */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Lead Time (days)</label>
            <input
              type="number"
              value={bom.leadTime}
              onChange={(e) => setBom({ ...bom, leadTime: parseInt(e.target.value) || 0 })}
              className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
              placeholder="7"
              min="0"
            />
          </div>

          {/* Scrap Percentage */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Scrap Percentage (%)</label>
            <input
              type="number"
              value={bom.scrapPercentage}
              onChange={(e) => setBom({ ...bom, scrapPercentage: parseFloat(e.target.value) || 0 })}
              className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
              placeholder="3.5"
              step="0.1"
              min="0"
              max="100"
            />
          </div>
        </div>

        {/* Product Details (Auto-populated) */}
        {selectedProduct && (
          <div className="mt-3 p-3 bg-blue-50 rounded-lg border border-blue-200">
            <h4 className="text-sm font-semibold text-blue-900 mb-2">Product Details</h4>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2 text-sm">
              <div>
                <span className="font-medium text-blue-700">Name:</span>{' '}
                <span className="text-blue-900">{selectedProduct.name}</span>
              </div>
              <div>
                <span className="font-medium text-blue-700">Drawing No:</span>{' '}
                <span className="text-blue-900">{selectedProduct.drawingNumber}</span>
              </div>
              <div>
                <span className="font-medium text-blue-700">Category:</span>{' '}
                <span className="text-blue-900">{selectedProduct.category}</span>
              </div>
              <div>
                <span className="font-medium text-blue-700">UOM:</span>{' '}
                <span className="text-blue-900">{selectedProduct.uom}</span>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Components Section */}
      <div className="bg-white rounded-lg border border-gray-200 p-3">
        <div className="flex items-center justify-between mb-2">
          <h3 className="text-sm font-semibold text-gray-900 flex items-center space-x-2">
            <span>Multi-Level Component Tree</span>
          </h3>
          <Button
            onClick={() => addComponent(1)}
          >
            <Plus />
            <span>Add Component</span>
          </Button>
        </div>

        <div className="overflow-x-auto border border-gray-200 rounded-lg">
          <DataGrid search={false} emptyText={null}>
            <thead>
              <tr>
                <th>Level</th>
                <th>Item Code</th>
                <th className="text-center">Quantity</th>
                <th className="text-center">UOM</th>
                <th className="text-center">Scrap %</th>
                <th className="text-right">Cost/Unit</th>
                <th className="text-right">Extended</th>
                <th className="text-center">Make/Buy</th>
                <th className="text-center">Properties</th>
                <th className="text-center">Actions</th>
              </tr>
            </thead>
            <tbody>
              {components.map((component) => renderComponentRow(component))}
            </tbody>
            <tfoot className="bg-gray-50 border-t-2 border-gray-300">
              <tr>
                <td colSpan={6} className="text-right">
                  <span className="text-base font-semibold text-gray-900">Total Cost:</span>
                </td>
                <td colSpan={4}>
                  <div className="flex items-center text-xl font-semibold text-green-700">
                    <Banknote className="h-4 w-4" />
                    <span>{calculateTotalCost(components).toFixed(2)}</span>
                  </div>
                </td>
              </tr>
            </tfoot>
          </DataGrid>
        </div>

        {/* Helper Text */}
        <div className="mt-3 p-3 bg-gray-50 rounded-lg border border-gray-200">
          <div className="flex items-start space-x-2">
            <Info className="h-4 w-4 text-blue-600 flex-shrink-0 mt-0.5" />
            <div className="text-xs text-gray-600">
              <p className="font-semibold text-gray-900 mb-1">Tips:</p>
              <ul className="list-disc list-inside space-y-0.5">
                <li>Use the + button next to a component to add child components (sub-assemblies)</li>
                <li>Use arrow buttons to reorder components</li>
                <li>Use indent/outdent buttons to change component levels</li>
                <li>Check "Phantom" for intermediate assemblies that don't go to stock</li>
                <li>Uncheck "Required" for optional components</li>
              </ul>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
