'use client';

import { Button } from '@/components/ui/button';
import React, { useState, useMemo, useEffect } from 'react';
import {
  Layout,
  Plus,
  Search,
  Edit2,
  Trash2,
  CheckCircle2,
  XCircle,
  Ruler,
  Home,
  Grid,
  Copy,
  FileText,
} from 'lucide-react';
import { manufacturingMastersService } from '@/services/manufacturing-masters.service';
import { commonMastersService } from '@/services/common-masters.service';
import { lookup } from '@/lib/lookup';
import { currencySign } from '@/lib/currency';

interface KitchenLayout {
  id: string;
  code: string;
  name: string;
  layoutType: 'L-Shape' | 'U-Shape' | 'Straight' | 'Island' | 'Parallel' | 'G-Shape';
  style: 'Modern' | 'Contemporary' | 'Traditional' | 'Transitional' | 'Industrial' | 'Minimalist';
  dimensions: {
    length: number;
    width: number;
    height: number;
    unit: string;
  };
  features: string[];
  cabinetUnits: {
    baseUnits: number;
    wallUnits: number;
    tallUnits: number;
    cornerUnits: number;
  };
  workTriangle: {
    sink: string;
    stove: string;
    refrigerator: string;
    optimized: boolean;
  };
  specifications: {
    counterHeight: number;
    wallCabinetHeight: number;
    depthBase: number;
    depthWall: number;
  };
  appliances: string[];
  imageUrl?: string;
  thumbnailUrl?: string;
  estimatedCost: number;
  popularity: number;
  status: string;
  metadata?: {
    createdAt: Date;
    updatedAt: Date;
    createdBy: string;
  };
}

export default function KitchenLayoutMaster() {
  const companyId = '123e4567-e89b-12d3-a456-426614174000';
  const codeRef = React.useRef<HTMLInputElement>(null);
  const nameRef = React.useRef<HTMLInputElement>(null);
  const layoutTypeRef = React.useRef<HTMLSelectElement>(null);
  const styleRef = React.useRef<HTMLSelectElement>(null);
  const statusRef = React.useRef<HTMLSelectElement>(null);
  const lengthRef = React.useRef<HTMLInputElement>(null);
  const widthRef = React.useRef<HTMLInputElement>(null);
  const heightRef = React.useRef<HTMLInputElement>(null);
  const estimatedCostRef = React.useRef<HTMLInputElement>(null);
  const [layouts, setLayouts] = useState<KitchenLayout[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [selectedLayout, setSelectedLayout] = useState<KitchenLayout | null>(null);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [filterType, setFilterType] = useState<string>('All');
  const [filterStyle, setFilterStyle] = useState<string>('All');

  useEffect(() => {
    fetchLayouts();
  }, []);

  const fetchLayouts = async () => {
    try {
      setIsLoading(true);
      const data = await manufacturingMastersService.getAllKitchenLayouts(companyId);

      const mapped: KitchenLayout[] = data.map(kl => ({
        id: kl.id,
        code: kl.code,
        name: kl.name,
        layoutType: kl.layoutType as any,
        style: kl.style as any,
        dimensions: {
          length: kl.dimensions?.length || 0,
          width: kl.dimensions?.width || 0,
          height: kl.dimensions?.height || 0,
          unit: kl.dimensions?.unit || 'mm'
        },
        features: kl.features,
        cabinetUnits: {
          baseUnits: kl.cabinetUnits?.baseUnits || 0,
          wallUnits: kl.cabinetUnits?.wallUnits || 0,
          tallUnits: kl.cabinetUnits?.tallUnits || 0,
          cornerUnits: kl.cabinetUnits?.cornerUnits || 0
        },
        workTriangle: {
          sink: kl.workTriangle?.sink || '',
          stove: kl.workTriangle?.stove || '',
          refrigerator: kl.workTriangle?.refrigerator || '',
          optimized: kl.workTriangle?.optimized || false
        },
        specifications: {
          counterHeight: kl.specifications?.counterHeight || 0,
          wallCabinetHeight: kl.specifications?.wallCabinetHeight || 0,
          depthBase: kl.specifications?.depthBase || 0,
          depthWall: kl.specifications?.depthWall || 0
        },
        appliances: kl.appliances,
        estimatedCost: kl.estimatedCost,
        popularity: kl.popularity,
        status: kl.status
      }));

      setLayouts(mapped);
    } catch (error) {
      console.error('Error fetching layout:', error);
    } finally {
      setIsLoading(false);
    }
  };

  const handleEdit = (layout: KitchenLayout) => {
    setSelectedLayout(layout);
    setIsModalOpen(true);
  };

  const handleSave = async () => {
    const code = codeRef.current?.value?.trim() || '';
    const name = nameRef.current?.value?.trim() || '';
    const layoutType = layoutTypeRef.current?.value || '';
    const style = styleRef.current?.value || '';
    const status = statusRef.current?.value || '';
    const length = Number(lengthRef.current?.value) || 0;
    const width = Number(widthRef.current?.value) || 0;
    const height = Number(heightRef.current?.value) || 0;
    const estimatedCost = Number(estimatedCostRef.current?.value) || 0;

    if (!code || !name) {
      alert('Code and Name are required');
      return;
    }

    const payload = {
      code,
      name,
      companyId,
      layoutType,
      style,
      status,
      dimensions: { length, width, height, unit: 'mm' },
      estimatedCost
    };

    try {
      if (selectedLayout) {
        await commonMastersService.updateKitchenLayout(selectedLayout.id, payload as any);
      } else {
        await commonMastersService.createKitchenLayout(payload as any);
      }
      setIsModalOpen(false);
      await fetchLayouts();
    } catch (error) {
      console.error('Error saving layout:', error);
      alert('Failed to save layout');
    }
  };

  const handleDelete = async (id: string) => {
    if (confirm('Are you sure you want to delete this kitchen layout?')) {
      try {
        await commonMastersService.deleteKitchenLayout(id);
        await fetchLayouts();
      } catch (error) {
        console.error('Error deleting layout:', error);
        alert('Failed to delete layout');
      }
    }
  };

  const handleCopy = async (layout: KitchenLayout) => {
    try {
      await commonMastersService.createKitchenLayout({
        code: `${layout.code}-COPY`,
        name: `${layout.name} (Copy)`,
        companyId,
        layoutType: layout.layoutType,
        description: layout.name,
        image: layout.imageUrl
      });
      await fetchLayouts();
    } catch (e) {
      console.error(e);
      alert('Failed to copy layout');
    }
  };

  const getStatusBadge = (status: string) => {
    const statusConfig = {
      'Active': { bg: 'bg-green-100', text: 'text-green-800', icon: CheckCircle2 },
      'Inactive': { bg: 'bg-gray-100', text: 'text-gray-800', icon: XCircle },
      'Draft': { bg: 'bg-yellow-100', text: 'text-yellow-800', icon: FileText }
    };
    const config = lookup(statusConfig, status);
    const Icon = config.icon;
    return (
      <span className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-xs font-medium ${config.bg} ${config.text}`}>
        <Icon className="h-3 w-3" />
        {status}
      </span>
    );
  };

  const filteredLayouts = useMemo(() => {
    return layouts.filter(layout => {
      const matchesSearch = (layout.name ?? '').toLowerCase().includes(searchTerm.toLowerCase()) ||
        (layout.code ?? '').toLowerCase().includes(searchTerm.toLowerCase());
      const matchesType = filterType === 'All' || layout.layoutType === filterType;
      const matchesStyle = filterStyle === 'All' || layout.style === filterStyle;
      return matchesSearch && matchesType && matchesStyle;
    });
  }, [layouts, searchTerm, filterType, filterStyle]);

  return (
    <div className="p-3">
      <div className="mb-2">
        <h1 className="text-xl font-semibold text-gray-900">Kitchen Layout Master</h1>
        <p className="text-gray-600">Manage kitchen design templates and configurations</p>
      </div>

      <div className="bg-white rounded-lg">
        <div className="p-3 border-b border-gray-200">
          <div className="flex flex-col sm:flex-row gap-2 items-start sm:items-center justify-between">
            <div className="flex flex-1 gap-2">
              <div className="relative flex-1 max-w-md">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
                <input
                  type="text"
                  placeholder="Search layouts..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="h-8 pl-8 w-full rounded border border-gray-300 px-2 text-sm"
                />
              </div>
              <select
                value={filterType}
                onChange={(e) => setFilterType(e.target.value)}
                className="h-8 rounded border border-gray-300 px-2 text-sm"
              >
                <option value="All">All Types</option>
                <option value="L-Shape">L-Shape</option>
                <option value="U-Shape">U-Shape</option>
                <option value="Straight">Straight</option>
                <option value="Island">Island</option>
                <option value="Parallel">Parallel</option>
                <option value="G-Shape">G-Shape</option>
              </select>
              <select
                value={filterStyle}
                onChange={(e) => setFilterStyle(e.target.value)}
                className="h-8 rounded border border-gray-300 px-2 text-sm"
              >
                <option value="All">All Styles</option>
                <option value="Modern">Modern</option>
                <option value="Contemporary">Contemporary</option>
                <option value="Traditional">Traditional</option>
                <option value="Transitional">Transitional</option>
                <option value="Industrial">Industrial</option>
                <option value="Minimalist">Minimalist</option>
              </select>
            </div>
            <Button
              onClick={() => {
                setSelectedLayout(null);
                setIsModalOpen(true);
              }}
            >
              <Plus />
              Add Layout
            </Button>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2 p-3">
          {filteredLayouts.map((layout) => (
            <div key={layout.id} className="border border-gray-200 rounded-lg overflow-hidden">
              <div className="bg-white border border-gray-200 p-3 flex items-center justify-center h-48">
                <Layout className="h-5 w-5 text-blue-400" />
              </div>

              <div className="p-3">
                <div className="flex justify-between items-start mb-2">
                  <div>
                    <h3 className="text-sm font-semibold text-gray-900">{layout.name}</h3>
                    <p className="text-xs text-gray-500">{layout.code}</p>
                  </div>
                  {getStatusBadge(layout.status)}
                </div>

                <div className="space-y-2 mb-2">
                  <div className="flex items-center gap-2 text-sm">
                    <Grid className="h-4 w-4 text-gray-400" />
                    <span className="font-medium">{layout.layoutType}</span>
                    <span className="text-gray-500">• {layout.style}</span>
                  </div>

                  <div className="flex items-center gap-2 text-sm text-gray-600">
                    <Ruler className="h-4 w-4 text-gray-400" />
                    <span>{(layout.dimensions ?? []).length} × {layout.dimensions.width} {layout.dimensions.unit}</span>
                  </div>

                  <div className="flex items-center gap-2 text-sm text-gray-600">
                    <Home className="h-4 w-4 text-gray-400" />
                    <span>{layout.cabinetUnits.baseUnits + layout.cabinetUnits.wallUnits + layout.cabinetUnits.tallUnits} Total Units</span>
                  </div>

                  <div className="flex items-center gap-2 text-sm text-green-600 font-medium">
                    {currencySign()}{(layout.estimatedCost ?? 0).toLocaleString()}
                  </div>
                </div>

                <div className="flex flex-wrap gap-1 mb-2">
                  {layout.features.slice(0, 3).map((feature, i) => (
                    <span key={i} className="text-xs bg-gray-100 text-gray-600 px-2 py-1 rounded">
                      {feature}
                    </span>
                  ))}
                  {(layout.features ?? []).length > 3 && (
                    <span className="text-xs text-blue-600">+{(layout.features ?? []).length - 3} more</span>
                  )}
                </div>

                <div className="flex gap-2 pt-3 border-t border-gray-200">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => handleEdit(layout)}
                    className="flex-1"
                  >
                    <Edit2 />
                    Edit
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => handleCopy(layout)}
                    className="flex-1"
                  >
                    <Copy />
                    Copy
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => handleDelete(layout.id)}
                    className="text-red-700"
                  >
                    <Trash2 />
                  </Button>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>

      {isModalOpen && (
        <div className="fixed inset-0 bg-gray-950/40 flex items-center justify-center z-50">
          <div className="bg-white rounded-lg w-full  max-h-[90vh] overflow-hidden">
            <div className="p-3 border-b border-gray-200 flex justify-between items-center">
              <h3 className="text-sm font-semibold">
                {selectedLayout ? 'Edit Kitchen Layout' : 'Add New Kitchen Layout'}
              </h3>
              <button onClick={() => setIsModalOpen(false)} className="text-gray-500 hover:text-gray-700">
                ✕
              </button>
            </div>

            <div className="p-3 overflow-y-auto max-h-[calc(90vh-140px)]">
              <div className="space-y-2">
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      Layout Code *
                    </label>
                    <input
                      ref={codeRef}
                      type="text"
                      defaultValue={selectedLayout?.code}
                      className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                      placeholder="KL-XXX"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      Layout Name *
                    </label>
                    <input
                      ref={nameRef}
                      type="text"
                      defaultValue={selectedLayout?.name}
                      className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                      placeholder="Enter layout name"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-2">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      Layout Type *
                    </label>
                    <select
                      ref={layoutTypeRef}
                      defaultValue={selectedLayout?.layoutType || 'L-Shape'}
                      className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                    >
                      <option value="L-Shape">L-Shape</option>
                      <option value="U-Shape">U-Shape</option>
                      <option value="Straight">Straight</option>
                      <option value="Island">Island</option>
                      <option value="Parallel">Parallel</option>
                      <option value="G-Shape">G-Shape</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      Style *
                    </label>
                    <select
                      ref={styleRef}
                      defaultValue={selectedLayout?.style || 'Modern'}
                      className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                    >
                      <option value="Modern">Modern</option>
                      <option value="Contemporary">Contemporary</option>
                      <option value="Traditional">Traditional</option>
                      <option value="Transitional">Transitional</option>
                      <option value="Industrial">Industrial</option>
                      <option value="Minimalist">Minimalist</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      Status
                    </label>
                    <select
                      ref={statusRef}
                      defaultValue={selectedLayout?.status || 'Active'}
                      className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                    >
                      <option value="Active">Active</option>
                      <option value="Inactive">Inactive</option>
                      <option value="Draft">Draft</option>
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-2">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      Length (mm) *
                    </label>
                    <input
                      ref={lengthRef}
                      type="number"
                      defaultValue={selectedLayout?.dimensions.length}
                      className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      Width (mm) *
                    </label>
                    <input
                      ref={widthRef}
                      type="number"
                      defaultValue={selectedLayout?.dimensions.width}
                      className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      Height (mm) *
                    </label>
                    <input
                      ref={heightRef}
                      type="number"
                      defaultValue={selectedLayout?.dimensions.height}
                      className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    Estimated Cost ({currencySign()}) *
                  </label>
                  <input
                    ref={estimatedCostRef}
                    type="number"
                    defaultValue={selectedLayout?.estimatedCost}
                    className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                  />
                </div>
              </div>
            </div>

            <div className="p-3 border-t border-gray-200 flex justify-end gap-2">
              <Button
                variant="outline"
                onClick={() => setIsModalOpen(false)}
              >
                Cancel
              </Button>
              <Button onClick={handleSave}>
                Save Layout
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
