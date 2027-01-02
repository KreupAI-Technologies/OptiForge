'use client';

import { DataGrid } from '@/components/data-grid';
import { Button } from '@/components/ui/button';
import { dateText, withNumbers } from '@/lib/date-text';
import React, { useState, useEffect } from 'react';
import { exportToCsv } from '@/lib/export';
import { parseCsv } from '@/lib/import';
import { exportReport } from '@/lib/report-export';
import { projectManagementService } from '@/services/ProjectManagementService';
import {
  Package,
  Plus,
  AlertTriangle,
  CheckCircle,
  Clock,
  Search,
  ShoppingCart,
  Edit,
  Eye,
  RefreshCw,
  Truck,
  Calendar,
  FileDown,
  FileUp,
  BarChart,
  TrendingUp,
} from 'lucide-react';
import {
 AddMaterialModal,
 EditMaterialModal,
 ViewMaterialDetailsModal,
 CreatePurchaseOrderModal,
 UpdateStockModal,
 TrackDeliveryModal,
 ScheduleDeliveryModal,
 MarkShortageModal,
 ExportMRPModal,
 ImportMaterialsModal,
 GenerateReportModal,
 ForecastDemandModal,
} from '@/components/project-management/MRPModals';
import { companyCurrency } from '@/lib/currency';

interface Material {
 id: string;
 itemCode: string;
 itemName: string;
 category: string;
 requiredQuantity: number;
 unit: string;
 availableStock: number;
 requiredDate: string;
 status: 'Available' | 'Partial' | 'Out of Stock' | 'Ordered';
 supplier: string;
 unitCost: number;
 totalCost: number;
 leadTime: number;
 projectPhase: string;
}


export default function MRPPage() {
 const [materials, setMaterials] = useState<Material[]>([]);
 const [savingMaterial, setSavingMaterial] = useState(false);

 const reloadMaterials = async () => {
  const rows = await projectManagementService.listMrpMaterials();
  setMaterials(Array.isArray(rows) ? withNumbers(rows as unknown as Material[], ['requiredQuantity', 'availableStock', 'unitCost', 'totalCost']) : []);
 };

 useEffect(() => {
  reloadMaterials().catch(() => setMaterials([]));
 }, []);

 const [searchTerm, setSearchTerm] = useState('');
 const [statusFilter, setStatusFilter] = useState('All');
 const [categoryFilter, setCategoryFilter] = useState('All');

 // Modal states
 const [showAddModal, setShowAddModal] = useState(false);
 const [showEditModal, setShowEditModal] = useState(false);
 const [showDetailsModal, setShowDetailsModal] = useState(false);
 const [showPurchaseOrderModal, setShowPurchaseOrderModal] = useState(false);
 const [showUpdateStockModal, setShowUpdateStockModal] = useState(false);
 const [showTrackDeliveryModal, setShowTrackDeliveryModal] = useState(false);
 const [showScheduleDeliveryModal, setShowScheduleDeliveryModal] = useState(false);
 const [showMarkShortageModal, setShowMarkShortageModal] = useState(false);
 const [showExportModal, setShowExportModal] = useState(false);
 const [showImportModal, setShowImportModal] = useState(false);
 const [showReportModal, setShowReportModal] = useState(false);
 const [showForecastModal, setShowForecastModal] = useState(false);
 const [selectedMaterial, setSelectedMaterial] = useState<Material | null>(null);

 // Statistics
 const stats = {
  total: materials.length,
  available: materials.filter(m => m.status === 'Available').length,
  partial: materials.filter(m => m.status === 'Partial').length,
  outOfStock: materials.filter(m => m.status === 'Out of Stock').length,
  ordered: materials.filter(m => m.status === 'Ordered').length,
  totalCost: materials.reduce((sum, m) => sum + (Number(m.totalCost) || 0), 0),
 };

 // Filter materials
 const filteredMaterials = materials.filter(material => {
  const matchesSearch =
   (material.itemName ?? '').toLowerCase().includes(searchTerm.toLowerCase()) ||
   (material.itemCode ?? '').toLowerCase().includes(searchTerm.toLowerCase());
  const matchesStatus = statusFilter === 'All' || material.status === statusFilter;
  const matchesCategory = categoryFilter === 'All' || material.category === categoryFilter;
  return matchesSearch && matchesStatus && matchesCategory;
 });

 const categories = Array.from(new Set(materials.map(m => m.category)));

 const getStatusColor = (status: string) => {
  switch (status) {
   case 'Available': return 'bg-green-100 text-green-700';
   case 'Partial': return 'bg-yellow-100 text-yellow-700';
   case 'Out of Stock': return 'bg-red-100 text-red-700';
   case 'Ordered': return 'bg-blue-100 text-blue-700';
   default: return 'bg-gray-100 text-gray-700';
  }
 };

 const getStatusIcon = (status: string) => {
  switch (status) {
   case 'Available': return <CheckCircle className="w-4 h-4" />;
   case 'Partial': return <AlertTriangle className="w-4 h-4" />;
   case 'Out of Stock': return <AlertTriangle className="w-4 h-4" />;
   case 'Ordered': return <Clock className="w-4 h-4" />;
   default: return <Clock className="w-4 h-4" />;
  }
 };

 const formatCurrency = (amount: number) => {
  return new Intl.NumberFormat('en-IN', {
   style: 'currency',
   currency: companyCurrency(),
   minimumFractionDigits: 0,
  }).format(amount);
 };

 const formatDate = (dateString: string) => {
  return dateText(dateString, 'en-IN', {
   day: '2-digit',
   month: 'short',
   year: 'numeric',
  });
 };

 // Persist an MRP material create/update, then refresh.
 const saveMaterial = async (data: any, close: () => void, mode: 'create' | 'update') => {
  setSavingMaterial(true);
  try {
   if (mode === 'create') {
    const created = await projectManagementService.createMrpMaterial(data);
    if (!created) throw new Error('Create failed');
   } else {
    if (!selectedMaterial) { close(); return; }
    const updated = await projectManagementService.updateMrpMaterial(String((selectedMaterial as any).id), data);
    if (!updated) throw new Error('Update failed');
   }
   await reloadMaterials();
   close();
   setSelectedMaterial(null);
  } catch (err) {
   alert(err instanceof Error ? err.message : 'Failed to save material');
  } finally {
   setSavingMaterial(false);
  }
 };

 /** The stock on hand, and the status that follows from it. */
 const stockFigures = (availableStock: number) => {
  const required = Number(selectedMaterial?.requiredQuantity) || 0;
  return { availableStock, status: availableStock >= required ? 'Available' : availableStock > 0 ? 'Partial' : 'Out of Stock' };
 };

 // Modal handlers
 const handleAddMaterial = (data: any) => saveMaterial(data, () => setShowAddModal(false), 'create');
 const handleEditMaterial = (data: any) => saveMaterial(data, () => setShowEditModal(false), 'update');

 const handleViewDetails = () => {
  // View only, no action needed
 };

 const handleUpdateStock = (data: { quantity: string }) => saveMaterial(stockFigures(Number(data.quantity)), () => setShowUpdateStockModal(false), 'update');

 const handleTrackDelivery = () => {
  // View only, no action needed
 };

 const handleScheduleDelivery = (data: { deliveryDate: string }) => saveMaterial({ expectedDelivery: data.deliveryDate }, () => setShowScheduleDeliveryModal(false), 'update');
 const handleMarkShortage = (data: { notes: string }) => saveMaterial({ status: 'Shortage', shortageNotes: data.notes }, () => setShowMarkShortageModal(false), 'update');

 const handleExport = (_data: any) => {
  exportToCsv('mrp', filteredMaterials as unknown as Record<string, unknown>[]);
  setShowExportModal(false);
 };

 const handleImport = async (data: { file: File }) => {
  setSavingMaterial(true);
  try {
   const rows = await parseCsv(data.file);
   const missing = rows.findIndex((r) => !r.itemCode || !r.itemName);
   if (!rows.length) throw new Error('The file has no rows below the heading row.');
   if (missing >= 0) throw new Error(`Row ${missing + 2} has no itemCode or itemName. Nothing was imported.`);
   for (const r of rows) {
    await projectManagementService.createMrpMaterial({
     itemCode: r.itemCode,
     itemName: r.itemName,
     category: r.category || undefined,
     requiredQuantity: Number(r.requiredQuantity) || 0,
     unit: r.unit || undefined,
     availableStock: Number(r.availableStock) || 0,
     requiredDate: r.requiredDate || undefined,
     supplier: r.supplier || undefined,
     unitCost: Number(r.unitCost) || 0,
     totalCost: (Number(r.requiredQuantity) || 0) * (Number(r.unitCost) || 0),
     projectPhase: r.projectPhase || undefined,
    });
   }
   await reloadMaterials();
   setShowImportModal(false);
  } catch (err) {
   alert(err instanceof Error ? err.message : 'Failed to import materials');
  } finally {
   setSavingMaterial(false);
  }
 };

 // MRP actions wired to pm-mrp endpoints: PO shell from shortfall, aggregated
 // report, and per-material demand forecast.
 const handleCreatePO = async (data: any) => {
  try {
   if (selectedMaterial) {
    const po = await projectManagementService.generateMrpPo(String(selectedMaterial.id), {
     supplier: data?.supplier ?? selectedMaterial.supplier,
     requestedBy: data?.requestedBy,
    });
    if (!po) throw new Error('Failed to generate purchase order');
    alert(
     po.lines?.length
      ? `PO shell created for ${po.lines[0].itemName}: ${po.totalQuantity} ${po.lines[0].unit} (est. ${formatCurrency(po.estimatedTotal)})`
      : (po.note || 'No shortfall to order.'),
    );
   }
  } catch (err) {
   alert(err instanceof Error ? err.message : 'Failed to generate purchase order');
  } finally {
   setShowPurchaseOrderModal(false);
   setSelectedMaterial(null);
  }
 };

 const handleGenerateReport = async () => {
  try {
   const report = await projectManagementService.getMrpReport();
   if (!report) throw new Error('Failed to generate report');
   exportReport('MRP report', report);
  } catch (err) {
   alert(err instanceof Error ? err.message : 'Failed to generate report');
  } finally {
   setShowReportModal(false);
  }
 };

 const handleForecast = async (data: any) => {
  try {
   const target = selectedMaterial ?? materials[0];
   if (!target) { setShowForecastModal(false); return; }
   const forecast = await projectManagementService.getMrpForecast(String(target.id), Number(data?.period) || 3);
   if (!forecast) throw new Error('Failed to generate forecast');
   const proj = (forecast.projections || [])
    .map((p: any) => `P${p.period}: demand ${p.projectedDemand}, reorder ${p.reorderPoint}`)
    .join('\n');
   alert(`Demand forecast for ${forecast.itemName || target.itemName}\n${proj}`);
  } catch (err) {
   alert(err instanceof Error ? err.message : 'Failed to generate forecast');
  } finally {
   setShowForecastModal(false);
   setSelectedMaterial(null);
  }
 };

 // Helper functions to open modals with material context
 const openEditModal = (material: Material) => {
  setSelectedMaterial(material);
  setShowEditModal(true);
 };

 const openDetailsModal = (material: Material) => {
  setSelectedMaterial(material);
  setShowDetailsModal(true);
 };

 const openPurchaseOrderModal = (material: Material) => {
  setSelectedMaterial(material);
  setShowPurchaseOrderModal(true);
 };

 const openUpdateStockModal = (material: Material) => {
  setSelectedMaterial(material);
  setShowUpdateStockModal(true);
 };

 const openTrackDeliveryModal = (material: Material) => {
  setSelectedMaterial(material);
  setShowTrackDeliveryModal(true);
 };

 const openScheduleDeliveryModal = (material: Material) => {
  setSelectedMaterial(material);
  setShowScheduleDeliveryModal(true);
 };

 const openMarkShortageModal = (material: Material) => {
  setSelectedMaterial(material);
  setShowMarkShortageModal(true);
 };

 return (
  <div className="p-3 space-y-2">
   {/* Header */}
   <div className="space-y-2">
    <div className="flex justify-between items-center">
     <div>
      <h1 className="text-xl font-semibold text-gray-900">Material Requirements Planning (MRP)</h1>
      <p className="text-gray-600 mt-1">Track material requirements and procurement status</p>
     </div>
    </div>

    {/* Action Buttons */}
    <div className="flex flex-wrap gap-3">
     <Button
      onClick={() => setShowAddModal(true)}
     >
      <Plus />
      Add Material
     </Button>
     <Button
      onClick={() => setShowImportModal(true)}
     >
      <FileUp />
      Import Materials
     </Button>
     <Button
      onClick={() => setShowExportModal(true)}
     >
      <FileDown />
      Export MRP
     </Button>
     <Button
      onClick={() => setShowReportModal(true)}
     >
      <BarChart />
      Generate Report
     </Button>
     <Button
      onClick={() => setShowForecastModal(true)}
     >
      <TrendingUp />
      Forecast Demand
     </Button>
    </div>
   </div>

   {/* Statistics Cards */}
   <div className="grid grid-cols-1 md:grid-cols-3 lg:grid-cols-6 gap-2">
    <div className="bg-white rounded-lg border border-gray-200 p-3">
     <div className="flex items-center justify-between mb-2">
      <p className="text-sm text-gray-600">Total Items</p>
      <Package className="w-4 h-4 text-gray-400" />
     </div>
     <p className="text-xl font-semibold text-gray-900">{stats.total}</p>
    </div>

    <div className="bg-white rounded-lg border border-gray-200 p-3">
     <div className="flex items-center justify-between mb-2">
      <p className="text-sm text-gray-600">Available</p>
      <CheckCircle className="w-4 h-4 text-green-600" />
     </div>
     <p className="text-xl font-semibold text-green-900">{stats.available}</p>
    </div>

    <div className="bg-white rounded-lg border border-gray-200 p-3">
     <div className="flex items-center justify-between mb-2">
      <p className="text-sm text-gray-600">Partial</p>
      <AlertTriangle className="w-4 h-4 text-yellow-600" />
     </div>
     <p className="text-xl font-semibold text-yellow-900">{stats.partial}</p>
    </div>

    <div className="bg-white rounded-lg border border-gray-200 p-3">
     <div className="flex items-center justify-between mb-2">
      <p className="text-sm text-gray-600">Out of Stock</p>
      <AlertTriangle className="w-4 h-4 text-red-600" />
     </div>
     <p className="text-xl font-semibold text-red-900">{stats.outOfStock}</p>
    </div>

    <div className="bg-white rounded-lg border border-gray-200 p-3">
     <div className="flex items-center justify-between mb-2">
      <p className="text-sm text-gray-600">Ordered</p>
      <ShoppingCart className="w-4 h-4 text-blue-600" />
     </div>
     <p className="text-xl font-semibold text-gray-900">{stats.ordered}</p>
    </div>

    <div className="bg-white rounded-lg border border-gray-200 p-3">
     <div className="flex items-center justify-between mb-2">
      <p className="text-sm text-gray-600">Total Cost</p>
      <Package className="w-4 h-4 text-purple-600" />
     </div>
     <p className="text-xl font-semibold text-gray-900">{formatCurrency(stats.totalCost)}</p>
    </div>
   </div>

   {/* Filters */}
   <div className="bg-white rounded-lg border border-gray-200 p-3">
    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-2">
     {/* Search */}
     <div className="lg:col-span-2">
      <div className="relative">
       <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 w-4 h-4" />
       <input
        type="text"
        placeholder="Search materials..."
        value={searchTerm}
        onChange={(e) => setSearchTerm(e.target.value)}
        className="h-8 w-full pl-8 rounded border border-gray-300 px-2 text-sm"
       />
      </div>
     </div>

     {/* Status Filter */}
     <select
      value={statusFilter}
      onChange={(e) => setStatusFilter(e.target.value)}
      className="h-8 rounded border border-gray-300 px-2 text-sm"
     >
      <option value="All">All Status</option>
      <option value="Available">Available</option>
      <option value="Partial">Partial</option>
      <option value="Out of Stock">Out of Stock</option>
      <option value="Ordered">Ordered</option>
     </select>

     {/* Category Filter */}
     <select
      value={categoryFilter}
      onChange={(e) => setCategoryFilter(e.target.value)}
      className="h-8 rounded border border-gray-300 px-2 text-sm"
     >
      <option value="All">All Categories</option>
      {categories.map(category => (
       <option key={category} value={category}>{category}</option>
      ))}
     </select>
    </div>
   </div>

   {/* Materials Table */}
   <div className="bg-white rounded-lg border border-gray-200 overflow-hidden">
    <div className="overflow-x-auto">
     <DataGrid search={false}>
      <thead>
       <tr>
        <th>
         Material
        </th>
        <th>
         Category
        </th>
        <th>
         Required
        </th>
        <th>
         Available
        </th>
        <th>
         Status
        </th>
        <th>
         Required Date
        </th>
        <th>
         Supplier
        </th>
        <th>
         Cost
        </th>
        <th>
         Actions
        </th>
       </tr>
      </thead>
      <tbody>
       {filteredMaterials.map((material) => (
        <tr key={material.id}>
         <td>
          <div>
           <p className="font-medium text-gray-900">{material.itemName}</p>
           <p className="text-gray-500">{material.itemCode}</p>
           <p className="text-xs text-gray-400 mt-1">{material.projectPhase}</p>
          </div>
         </td>
         <td>
          <span className="px-2 py-1 bg-gray-100 text-gray-700 rounded text-xs">
           {material.category}
          </span>
         </td>
         <td>
          <p className="font-medium text-gray-900">
           {material.requiredQuantity} {material.unit}
          </p>
         </td>
         <td>
          <p className={`font-medium ${
           material.availableStock >= material.requiredQuantity ? 'text-gray-900' :
           material.availableStock > 0 ? 'text-gray-900' :
           'text-gray-900'
          }`}>
           {material.availableStock} {material.unit}
          </p>
          {material.availableStock < material.requiredQuantity && (
           <p className="text-xs text-red-600 mt-1">
            Short by {material.requiredQuantity - material.availableStock}
           </p>
          )}
         </td>
         <td>
          <span className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-xs font-medium ${getStatusColor(material.status)}`}>
           {getStatusIcon(material.status)}
           {material.status}
          </span>
          {material.leadTime > 0 && (
           <p className="text-xs text-gray-500 mt-1">
            Lead: {material.leadTime} days
           </p>
          )}
         </td>
         <td>
          <p className="text-gray-900">{formatDate(material.requiredDate)}</p>
         </td>
         <td>
          <p className="text-gray-900">{material.supplier}</p>
         </td>
         <td>
          <p className="font-medium text-gray-900">{formatCurrency(material.totalCost)}</p>
          <p className="text-xs text-gray-500">{formatCurrency(material.unitCost)}/unit</p>
         </td>
         <td>
          <div className="space-y-2">
           <div className="flex gap-2">
            <Button
             variant="ghost"
             size="icon"
             onClick={() => openDetailsModal(material)}
             className="h-7 w-7"
             title="View Details"
            >
             <Eye />
            </Button>
            <Button
             variant="ghost"
             size="icon"
             onClick={() => openEditModal(material)}
             className="h-7 w-7"
             title="Edit Material"
            >
             <Edit />
            </Button>
            <Button
             variant="ghost"
             size="icon"
             onClick={() => openPurchaseOrderModal(material)}
             className="h-7 w-7"
             title="Create Purchase Order"
            >
             <ShoppingCart />
            </Button>
            <Button
             variant="ghost"
             size="icon"
             onClick={() => openUpdateStockModal(material)}
             className="h-7 w-7"
             title="Update Stock"
            >
             <RefreshCw />
            </Button>
           </div>
           <div className="flex gap-2">
            <Button
             variant="ghost"
             size="icon"
             onClick={() => openTrackDeliveryModal(material)}
             className="h-7 w-7"
             title="Track Delivery"
            >
             <Truck />
            </Button>
            <Button
             variant="ghost"
             size="icon"
             onClick={() => openScheduleDeliveryModal(material)}
             className="h-7 w-7"
             title="Schedule Delivery"
            >
             <Calendar />
            </Button>
            <Button
             variant="ghost"
             size="icon"
             onClick={() => openMarkShortageModal(material)}
             className="text-red-700 h-7 w-7"
             title="Mark Shortage"
            >
             <AlertTriangle />
            </Button>
           </div>
          </div>
         </td>
        </tr>
       ))}
      </tbody>
     </DataGrid>
    </div>
   </div>

   {/* Modals */}
   <AddMaterialModal
    isOpen={showAddModal}
    onClose={() => setShowAddModal(false)}
    onAdd={handleAddMaterial}
   />

   <EditMaterialModal
    isOpen={showEditModal}
    onClose={() => {
     setShowEditModal(false);
     setSelectedMaterial(null);
    }}
    onSave={handleEditMaterial}
    material={selectedMaterial}
   />

   <ViewMaterialDetailsModal
    isOpen={showDetailsModal}
    onClose={() => {
     setShowDetailsModal(false);
     setSelectedMaterial(null);
    }}
    material={selectedMaterial}
   />

   <CreatePurchaseOrderModal
    isOpen={showPurchaseOrderModal}
    onClose={() => {
     setShowPurchaseOrderModal(false);
     setSelectedMaterial(null);
    }}
    onCreate={handleCreatePO}
    material={selectedMaterial}
   />

   <UpdateStockModal
    isOpen={showUpdateStockModal}
    onClose={() => {
     setShowUpdateStockModal(false);
     setSelectedMaterial(null);
    }}
    onUpdate={handleUpdateStock}
    material={selectedMaterial}
   />

   <TrackDeliveryModal
    isOpen={showTrackDeliveryModal}
    onClose={() => {
     setShowTrackDeliveryModal(false);
     setSelectedMaterial(null);
    }}
    material={selectedMaterial}
   />

   <ScheduleDeliveryModal
    isOpen={showScheduleDeliveryModal}
    onClose={() => {
     setShowScheduleDeliveryModal(false);
     setSelectedMaterial(null);
    }}
    onSchedule={handleScheduleDelivery}
    material={selectedMaterial}
   />

   <MarkShortageModal
    isOpen={showMarkShortageModal}
    onClose={() => {
     setShowMarkShortageModal(false);
     setSelectedMaterial(null);
    }}
    onMark={handleMarkShortage}
    material={selectedMaterial}
   />

   <ExportMRPModal
    isOpen={showExportModal}
    onClose={() => setShowExportModal(false)}
    onExport={handleExport}
   />

   <ImportMaterialsModal
    isOpen={showImportModal}
    onClose={() => setShowImportModal(false)}
    onImport={handleImport}
   />

   <GenerateReportModal
    isOpen={showReportModal}
    onClose={() => setShowReportModal(false)}
    onGenerate={handleGenerateReport}
   />

   <ForecastDemandModal
    isOpen={showForecastModal}
    onClose={() => setShowForecastModal(false)}
    onForecast={handleForecast}
   />
  </div>
 );
}
