'use client';

import { DataGrid } from '@/components/data-grid';
import { Button } from '@/components/ui/button';
import { useState, useEffect } from 'react';
import { projectManagementService } from '@/services/ProjectManagementService';
import { exportToCsv } from '@/lib/export';
import { Package, TrendingUp, AlertTriangle, CheckCircle, Plus, Calendar, Edit, Eye, BarChart2, CheckSquare, XCircle, Upload, FileDown, RotateCcw, Sliders, MessageSquare, FileBarChart } from 'lucide-react';
import {
 AddConsumptionModal,
 EditConsumptionModal,
 ViewDetailsModal,
 VarianceAnalysisModal,
 ApproveConsumptionModal,
 RejectConsumptionModal,
 BulkUploadModal,
 ExportReportModal,
 MaterialReturnModal,
 AdjustQuantityModal,
 AddCommentsModal,
 GenerateVarianceReportModal,
} from '@/components/project-management/MaterialConsumptionModals';
import { currentActorName } from '@/lib/current-actor';
import { localDay } from '@/lib/local-day';
import { inNamedPeriod } from '@/lib/periods';
import { exportReport } from '@/lib/report-export';
import { compactMoney, currencySign } from '@/lib/currency';

interface MaterialConsumption {
 id: string;
 date: string;
 projectId: string;
 projectName: string;
 workPackage: string;
 materialCode: string;
 materialName: string;
 category: string;
 unit: string;
 plannedQty: number;
 consumedQty: number;
 variance: number;
 variancePercent: number;
 unitCost: number;
 totalCost: number;
 source: 'Stock' | 'Direct Purchase' | 'Subcontractor';
 issuedBy: string;
 receivedBy: string;
 warehouseLocation: string;
 remarks: string;
 returnedQty?: number;
 comments?: string[];
 status: 'Within Budget' | 'Over Budget' | 'Critical';
}

export default function MaterialConsumptionPage() {
 const [searchQuery, setSearchQuery] = useState('');
 const [filterStatus, setFilterStatus] = useState<string>('all');
 const [filterProject, setFilterProject] = useState<string>('all');

 // Modal states
 const [showAddConsumptionModal, setShowAddConsumptionModal] = useState(false);
 const [showEditModal, setShowEditModal] = useState(false);
 const [showDetailsModal, setShowDetailsModal] = useState(false);
 const [showVarianceModal, setShowVarianceModal] = useState(false);
 const [showApproveModal, setShowApproveModal] = useState(false);
 const [showRejectModal, setShowRejectModal] = useState(false);
 const [showBulkUploadModal, setShowBulkUploadModal] = useState(false);
 const [showExportModal, setShowExportModal] = useState(false);
 const [showReturnModal, setShowReturnModal] = useState(false);
 const [showAdjustModal, setShowAdjustModal] = useState(false);
 const [showCommentsModal, setShowCommentsModal] = useState(false);
 const [showVarianceReportModal, setShowVarianceReportModal] = useState(false);
 const [selectedConsumption, setSelectedConsumption] = useState<MaterialConsumption | null>(null);

 const [consumptions, setConsumptions] = useState<MaterialConsumption[]>([]);
 const loadConsumptions = () => {
   projectManagementService.listMaterialConsumption().then((rows) => {
     if (Array.isArray(rows)) setConsumptions(rows as unknown as MaterialConsumption[]);
   });
 };
 useEffect(() => {
   loadConsumptions();
 }, []);

 const stats = {
  totalConsumptions: consumptions.length,
  withinBudget: consumptions.filter(m => m.status === 'Within Budget').length,
  overused: consumptions.filter(m => m.status === 'Over Budget').length,
  critical: consumptions.filter(m => m.status === 'Critical').length,
  totalCost: consumptions.reduce((sum, m) => sum + (Number(m.totalCost) || 0), 0),
  avgVariance: (consumptions.reduce((sum, m) => sum + Math.abs(m.variancePercent), 0) / (consumptions.length || 1)).toFixed(2),
 };

 const filteredConsumptions = consumptions.filter((consumption) => {
  const matchesSearch =
   (consumption.materialName ?? '').toLowerCase().includes(searchQuery.toLowerCase()) ||
   (consumption.materialCode ?? '').toLowerCase().includes(searchQuery.toLowerCase()) ||
   (consumption.projectName ?? '').toLowerCase().includes(searchQuery.toLowerCase());
  const matchesStatus = filterStatus === 'all' || consumption.status === filterStatus;
  const matchesProject = filterProject === 'all' || consumption.projectId === filterProject;
  return matchesSearch && matchesStatus && matchesProject;
 });


 const uniqueProjects = Array.from(new Set(consumptions.map(m => m.projectId)));

 // Handler functions
 const [submitting, setSubmitting] = useState(false);
 const runSave = async (fn: () => Promise<unknown>, onDone: () => void) => {
  setSubmitting(true);
  try {
   const result = await fn();
   if (result === null) throw new Error('Request failed');
   loadConsumptions();
   onDone();
  } catch (err) {
   alert(err instanceof Error ? err.message : 'Failed to save. Please try again.');
  } finally {
   setSubmitting(false);
  }
 };

 const handleAddConsumption = (data: any) => runSave(
  () => projectManagementService.createMaterialConsumption(data),
  () => setShowAddConsumptionModal(false),
 );

 const handleEditConsumption = (data: any) => runSave(
  () => projectManagementService.updateMaterialConsumption(selectedConsumption!.id, data),
  () => { setShowEditModal(false); setSelectedConsumption(null); },
 );

 const handleViewDetails = (consumption: MaterialConsumption) => {
  setSelectedConsumption(consumption);
 };

 const handleVarianceAnalysis = (consumption: MaterialConsumption) => {
  setSelectedConsumption(consumption);
 };

 const handleApprove = (data: { approvalNotes: string }) => runSave(
  () => projectManagementService.updateMaterialConsumption(selectedConsumption!.id, { approval: 'Approved', approvalNotes: data.approvalNotes }),
  () => { setShowApproveModal(false); setSelectedConsumption(null); },
 );

 const handleReject = (data: { reason: string }) => runSave(
  () => projectManagementService.updateMaterialConsumption(selectedConsumption!.id, { approval: 'Rejected', rejectionReason: data.reason }),
  () => { setShowRejectModal(false); setSelectedConsumption(null); },
 );

 // Bulk import: parse the selected CSV file (header row + rows) and POST every
 // row in one call to /material-consumption/bulk, then reload the table.
 const parseCsv = (text: string): Record<string, string>[] => {
  const lines = text.split(/\r?\n/).filter((l) => l.trim().length > 0);
  if (lines.length < 2) return [];
  const splitRow = (line: string) =>
   line.split(',').map((c) => c.trim().replace(/^"(.*)"$/, '$1'));
  const headers = splitRow(lines[0]);
  return lines.slice(1).map((line) => {
   const cells = splitRow(line);
   const row: Record<string, string> = {};
   headers.forEach((h, i) => { row[h] = cells[i] ?? ''; });
   return row;
  });
 };

 const numeric = new Set([
  'plannedQty', 'consumedQty', 'variance', 'variancePercent', 'unitCost', 'totalCost',
 ]);

 const handleBulkUpload = async (data: any) => {
  const file: File | undefined = data?.file;
  if (!file) { setShowBulkUploadModal(false); return; }
  setSubmitting(true);
  try {
   const text = await file.text();
   const rows = parseCsv(text);
   if (rows.length === 0) throw new Error('No data rows found in the file.');
   const items = rows.map((r) => {
    const item: Record<string, unknown> = {};
    Object.entries(r).forEach(([k, v]) => {
     if (v === '') return;
     item[k] = numeric.has(k) ? Number(v) : v;
    });
    return item;
   });
   const saved = await projectManagementService.bulkCreateMaterialConsumption(items as any);
   loadConsumptions();
   setShowBulkUploadModal(false);
   alert(`Imported ${saved.length} record(s).`);
  } catch (err) {
   alert(err instanceof Error ? err.message : 'Bulk upload failed. Please check the file format.');
  } finally {
   setSubmitting(false);
  }
 };

 const handleExport = (_data: any) => {
  exportToCsv('material-consumption', filteredConsumptions as unknown as Record<string, unknown>[]);
  setShowExportModal(false);
 };

 const handleReturn = (data: { returnQty: string; reason: string }) => {
  const row = selectedConsumption!;
  const back = Number(data.returnQty);
  if (!(back > 0) || back > Number(row.consumedQty)) {
   alert(`Enter a quantity between 0 and ${row.consumedQty}.`);
   return;
  }
  return runSave(
   () => projectManagementService.updateMaterialConsumption(row.id, {
    consumedQty: Number(row.consumedQty) - back,
    returnedQty: (Number(row.returnedQty) || 0) + back,
    returnReason: data.reason,
   }),
   () => { setShowReturnModal(false); setSelectedConsumption(null); },
  );
 };

 const handleAdjustQuantity = (data: { newQty: string; adjustmentReason: string }) => {
  if (data.newQty.trim() === '' || !(Number(data.newQty) >= 0)) {
   alert('Enter the corrected quantity.');
   return;
  }
  return runSave(
   () => projectManagementService.updateMaterialConsumption(selectedConsumption!.id, {
    consumedQty: Number(data.newQty),
    adjustmentReason: data.adjustmentReason,
   }),
   () => { setShowAdjustModal(false); setSelectedConsumption(null); },
  );
 };

 const handleAddComments = ({ comment }: { comment: string }) => runSave(
  () => projectManagementService.updateMaterialConsumption(selectedConsumption!.id, {
   comments: [...(selectedConsumption!.comments ?? []), `${localDay()} ${currentActorName()}: ${comment.trim()}`],
  }),
  () => { setShowCommentsModal(false); setSelectedConsumption(null); },
 );

 const handleGenerateVarianceReport = ({ reportType, dateRange }: { reportType: string; dateRange: string }) => {
  const rows = filteredConsumptions.filter((c) => inNamedPeriod(c.date, dateRange));
  const row = (c: MaterialConsumption) => ({
   date: c.date, project: c.projectName, material: c.materialName, unit: c.unit,
   planned: c.plannedQty, consumed: c.consumedQty, variance: c.variance, variancePercent: c.variancePercent,
   totalCost: c.totalCost, status: c.status,
  });
  const total = (key: 'plannedQty' | 'consumedQty' | 'totalCost', list: MaterialConsumption[]) =>
   list.reduce((sum, c) => sum + (Number(c[key]) || 0), 0);
  const projects = [...new Set(rows.map((c) => c.projectName))];
  exportReport(`Material variance ${dateRange}`, {
   records: rows.length,
   overBudget: rows.filter((c) => Number(c.variance) < 0).length,
   totalCost: total('totalCost', rows),
   byProject: projects.map((project) => {
    const list = rows.filter((c) => c.projectName === project);
    return { project, records: list.length, planned: total('plannedQty', list), consumed: total('consumedQty', list), totalCost: total('totalCost', list) };
   }),
   ...(reportType === 'Summary' ? {} : { materials: rows.map(row) }),
  });
  setShowVarianceReportModal(false);
 };

 // Helper functions to open modals with context
 const openEditModal = (consumption: MaterialConsumption) => {
  setSelectedConsumption(consumption);
  setShowEditModal(true);
 };

 const openDetailsModal = (consumption: MaterialConsumption) => {
  setSelectedConsumption(consumption);
  setShowDetailsModal(true);
 };

 const openVarianceModal = (consumption: MaterialConsumption) => {
  setSelectedConsumption(consumption);
  setShowVarianceModal(true);
 };

 const openApproveModal = (consumption: MaterialConsumption) => {
  setSelectedConsumption(consumption);
  setShowApproveModal(true);
 };

 const openRejectModal = (consumption: MaterialConsumption) => {
  setSelectedConsumption(consumption);
  setShowRejectModal(true);
 };

 const openReturnModal = (consumption: MaterialConsumption) => {
  setSelectedConsumption(consumption);
  setShowReturnModal(true);
 };

 const openAdjustModal = (consumption: MaterialConsumption) => {
  setSelectedConsumption(consumption);
  setShowAdjustModal(true);
 };

 const openCommentsModal = (consumption: MaterialConsumption) => {
  setSelectedConsumption(consumption);
  setShowCommentsModal(true);
 };

 const getStatusColor = (status: string) => {
  switch (status) {
   case 'Within Budget':
    return 'bg-green-100 text-green-800';
   case 'Over Budget':
    return 'bg-yellow-100 text-yellow-800';
   case 'Critical':
    return 'bg-red-100 text-red-800';
   default:
    return 'bg-gray-100 text-gray-800';
  }
 };

 const getVarianceColor = (variance: number) => {
  if (variance > 0) return 'text-green-600';
  if (variance < -10) return 'text-red-600';
  return 'text-yellow-600';
 };

 return (
  <div className="p-3 space-y-2">
   {/* Header */}
   <div className="space-y-2">
    <div className="flex justify-between items-center">
     <div>
      <h1 className="text-xl font-semibold text-gray-900">Material Consumption Tracking</h1>
      <p className="text-gray-600 mt-1">Track material usage vs planned quantities</p>
     </div>
    </div>

    {/* Action Buttons */}
    <div className="flex flex-wrap gap-3">
     <Button
      onClick={() => setShowAddConsumptionModal(true)}
     >
      <Plus />
      <span>Add Consumption</span>
     </Button>
     <Button
      onClick={() => setShowBulkUploadModal(true)}
      title="Upload multiple consumption records from a CSV file"
     >
      <Upload />
      <span>Bulk Upload</span>
     </Button>
     <Button
      onClick={() => setShowExportModal(true)}
     >
      <FileDown />
      <span>Export Report</span>
     </Button>
     <Button
      onClick={() => setShowVarianceReportModal(true)}
     >
      <FileBarChart />
      <span>Generate Variance Report</span>
     </Button>
     <Button
      variant="outline"
      onClick={() => { setSearchQuery(''); setFilterStatus('all'); setFilterProject('all');  }}
     >
      <Sliders />
      <span>Reset Filters</span>
     </Button>
    </div>
   </div>

   {/* Statistics Cards */}
   <div className="grid grid-cols-1 md:grid-cols-6 gap-2">
    <div className="bg-white p-3 rounded-lg border border-gray-200">
     <div className="flex items-center justify-between">
      <div>
       <p className="text-sm text-gray-600">Total Records</p>
       <p className="text-xl font-semibold text-gray-900">{stats.totalConsumptions}</p>
      </div>
      <Package className="h-5 w-5 text-blue-600" />
     </div>
    </div>
    <div className="bg-white p-3 rounded-lg border border-gray-200">
     <div className="flex items-center justify-between">
      <div>
       <p className="text-sm text-gray-600">Within Budget</p>
       <p className="text-xl font-semibold text-green-600">{stats.withinBudget}</p>
      </div>
      <CheckCircle className="h-5 w-5 text-green-600" />
     </div>
    </div>
    <div className="bg-white p-3 rounded-lg border border-gray-200">
     <div className="flex items-center justify-between">
      <div>
       <p className="text-sm text-gray-600">Over Budget</p>
       <p className="text-xl font-semibold text-yellow-600">{stats.overused}</p>
      </div>
      <TrendingUp className="h-5 w-5 text-yellow-600" />
     </div>
    </div>
    <div className="bg-white p-3 rounded-lg border border-gray-200">
     <div className="flex items-center justify-between">
      <div>
       <p className="text-sm text-gray-600">Critical</p>
       <p className="text-xl font-semibold text-red-600">{stats.critical}</p>
      </div>
      <AlertTriangle className="h-5 w-5 text-red-600" />
     </div>
    </div>
    <div className="bg-white p-3 rounded-lg border border-gray-200">
     <div className="flex items-center justify-between">
      <div>
       <p className="text-sm text-gray-600">Total Cost</p>
       <p className="text-xl font-semibold text-gray-900">
        {compactMoney(Number(stats.totalCost) || 0)}
       </p>
      </div>
      <TrendingUp className="h-5 w-5 text-purple-600" />
     </div>
    </div>
    <div className="bg-white p-3 rounded-lg border border-gray-200">
     <div className="flex items-center justify-between">
      <div>
       <p className="text-sm text-gray-600">Avg Variance</p>
       <p className="text-xl font-semibold text-gray-900">{stats.avgVariance}%</p>
      </div>
      <TrendingUp className="h-5 w-5 text-indigo-600" />
     </div>
    </div>
   </div>

   {/* Filters */}
   <div className="bg-white p-3 rounded-lg border border-gray-200">
    <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
     <div>
      <label className="block text-sm font-medium text-gray-700 mb-1">Search</label>
      <input
       type="text"
       placeholder="Search material, code, project..."
       value={searchQuery}
       onChange={(e) => setSearchQuery(e.target.value)}
       className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
      />
     </div>
     <div>
      <label className="block text-sm font-medium text-gray-700 mb-1">Status</label>
      <select
       value={filterStatus}
       onChange={(e) => setFilterStatus(e.target.value)}
       className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
      >
       <option value="all">All Status</option>
       <option value="Within Budget">Within Budget</option>
       <option value="Over Budget">Over Budget</option>
       <option value="Critical">Critical</option>
      </select>
     </div>
     <div>
      <label className="block text-sm font-medium text-gray-700 mb-1">Project</label>
      <select
       value={filterProject}
       onChange={(e) => setFilterProject(e.target.value)}
       className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
      >
       <option value="all">All Projects</option>
       {uniqueProjects.map((project) => (
        <option key={project} value={project}>
         {project}
        </option>
       ))}
      </select>
     </div>
    </div>
   </div>

   {/* Consumption Table */}
   <div className="bg-white rounded-lg border border-gray-200 overflow-hidden">
    <div className="overflow-x-auto">
     <DataGrid search={false}>
      <thead>
       <tr>
        <th>
         Date / Material
        </th>
        <th>
         Project / Work Package
        </th>
        <th>
         Category
        </th>
        <th className="text-right">
         Planned
        </th>
        <th className="text-right">
         Consumed
        </th>
        <th className="text-right">
         Variance
        </th>
        <th className="text-right">
         Total Cost
        </th>
        <th>
         Status
        </th>
        <th className="text-center">
         Actions
        </th>
       </tr>
      </thead>
      <tbody>
       {filteredConsumptions.map((consumption) => (
        <tr key={consumption.id}>
         <td>
          <div className="flex items-center space-x-2">
           <Calendar className="h-4 w-4 text-gray-400" />
           <div>
            <div className="font-medium text-gray-900">{consumption.materialCode}</div>
            <div className="text-gray-600">{consumption.materialName}</div>
            <div className="text-xs text-gray-500">{consumption.date}</div>
           </div>
          </div>
         </td>
         <td>
          <div className="font-medium text-gray-900">{consumption.projectId}</div>
          <div className="text-gray-600">{consumption.projectName}</div>
          <div className="text-xs text-gray-500">{consumption.workPackage}</div>
         </td>
         <td>
          <div className="text-gray-900">{consumption.category}</div>
          <div className="text-xs text-gray-500">{consumption.source}</div>
         </td>
         <td className="text-right">
          <div className="font-medium text-gray-900">
           {consumption.plannedQty} {consumption.unit}
          </div>
         </td>
         <td className="text-right">
          <div className="font-medium text-gray-900">
           {consumption.consumedQty} {consumption.unit}
          </div>
         </td>
         <td className="text-right">
          <div className={`font-semibold ${getVarianceColor(consumption.variance)}`}>
           {consumption.variance > 0 ? '+' : ''}{consumption.variance} {consumption.unit}
          </div>
          <div className={`text-xs ${getVarianceColor(consumption.variance)}`}>
           ({consumption.variancePercent > 0 ? '+' : ''}{Number(consumption.variancePercent ?? 0).toFixed(2)}%)
          </div>
         </td>
         <td className="text-right">
          <div className="font-medium text-gray-900">
           {currencySign()}{(consumption.totalCost ?? 0).toLocaleString('en-IN')}
          </div>
          <div className="text-xs text-gray-500">
           @ {currencySign()}{consumption.unitCost}/{consumption.unit}
          </div>
         </td>
         <td>
          <span className={`inline-flex items-center px-1.5 py-0.5 rounded text-xs font-medium ${getStatusColor(consumption.status)}`}>
           {consumption.status}
          </span>
         </td>
         <td>
          <div className="flex flex-col gap-2">
           {/* Row 1: View Details, Edit, Variance Analysis, Approve */}
           <div className="flex gap-1 justify-center">
            <Button
             variant="ghost"
             size="icon"
             onClick={() => openDetailsModal(consumption)}
             className="h-7 w-7"
             title="View Details"
            >
             <Eye />
            </Button>
            <Button
             variant="ghost"
             size="icon"
             onClick={() => openEditModal(consumption)}
             className="h-7 w-7"
             title="Edit"
            >
             <Edit />
            </Button>
            <Button
             variant="ghost"
             size="icon"
             onClick={() => openVarianceModal(consumption)}
             className="h-7 w-7"
             title="Variance Analysis"
            >
             <BarChart2 />
            </Button>
            <Button
             variant="ghost"
             size="icon"
             onClick={() => openApproveModal(consumption)}
             className="h-7 w-7"
             title="Approve"
            >
             <CheckSquare />
            </Button>
           </div>
           {/* Row 2: Reject, Return Material, Adjust Qty, Add Comments */}
           <div className="flex gap-1 justify-center">
            <Button
             variant="ghost"
             size="icon"
             onClick={() => openRejectModal(consumption)}
             className="text-red-700 h-7 w-7"
             title="Reject"
            >
             <XCircle />
            </Button>
            <Button
             variant="ghost"
             size="icon"
             onClick={() => openReturnModal(consumption)}
             className="h-7 w-7"
             title="Return Material"
            >
             <RotateCcw />
            </Button>
            <Button
             variant="ghost"
             size="icon"
             onClick={() => openAdjustModal(consumption)}
             className="h-7 w-7"
             title="Adjust Quantity"
            >
             <Sliders />
            </Button>
            <Button
             variant="ghost"
             size="icon"
             onClick={() => openCommentsModal(consumption)}
             className="h-7 w-7"
             title="Add Comments"
            >
             <MessageSquare />
            </Button>
           </div>
          </div>
         </td>
        </tr>
       ))}
      </tbody>
     </DataGrid>
    </div>

    {/* Pagination */}
   </div>

   {/* All Modals */}
   <AddConsumptionModal
    isOpen={showAddConsumptionModal}
    onClose={() => setShowAddConsumptionModal(false)}
    onAdd={handleAddConsumption}
   />

   <EditConsumptionModal
    isOpen={showEditModal}
    onClose={() => {
     setShowEditModal(false);
     setSelectedConsumption(null);
    }}
    onSave={handleEditConsumption}
    consumption={selectedConsumption}
   />

   <ViewDetailsModal
    isOpen={showDetailsModal}
    onClose={() => {
     setShowDetailsModal(false);
     setSelectedConsumption(null);
    }}
    consumption={selectedConsumption}
   />

   <VarianceAnalysisModal
    isOpen={showVarianceModal}
    onClose={() => {
     setShowVarianceModal(false);
     setSelectedConsumption(null);
    }}
    consumption={selectedConsumption}
   />

   <ApproveConsumptionModal
    isOpen={showApproveModal}
    onClose={() => {
     setShowApproveModal(false);
     setSelectedConsumption(null);
    }}
    onApprove={handleApprove}
    consumption={selectedConsumption}
   />

   <RejectConsumptionModal
    isOpen={showRejectModal}
    onClose={() => {
     setShowRejectModal(false);
     setSelectedConsumption(null);
    }}
    onReject={handleReject}
    consumption={selectedConsumption}
   />

   <BulkUploadModal
    isOpen={showBulkUploadModal}
    onClose={() => setShowBulkUploadModal(false)}
    onUpload={handleBulkUpload}
   />

   <ExportReportModal
    isOpen={showExportModal}
    onClose={() => setShowExportModal(false)}
    onExport={handleExport}
   />

   <MaterialReturnModal
    isOpen={showReturnModal}
    onClose={() => {
     setShowReturnModal(false);
     setSelectedConsumption(null);
    }}
    onReturn={handleReturn}
    consumption={selectedConsumption}
   />

   <AdjustQuantityModal
    isOpen={showAdjustModal}
    onClose={() => {
     setShowAdjustModal(false);
     setSelectedConsumption(null);
    }}
    onAdjust={handleAdjustQuantity}
    consumption={selectedConsumption}
   />

   <AddCommentsModal
    isOpen={showCommentsModal}
    onClose={() => {
     setShowCommentsModal(false);
     setSelectedConsumption(null);
    }}
    onAdd={handleAddComments}
    consumption={selectedConsumption}
   />

   <GenerateVarianceReportModal
    isOpen={showVarianceReportModal}
    onClose={() => setShowVarianceReportModal(false)}
    onGenerate={handleGenerateVarianceReport}
   />
  </div>
 );
}
