'use client';

import { DataGrid } from '@/components/data-grid';
import { Button } from '@/components/ui/button';
import { withNumbers } from '@/lib/date-text';
import { useState, useEffect } from 'react';
import { projectManagementService } from '@/services/ProjectManagementService';
import { useRouter } from 'next/navigation';
import { exportToCsv } from '@/lib/export';
import {
 Users,
 TrendingUp,
 Calendar,
 DollarSign,
 Clock,
 AlertCircle,
 CheckCircle,
 BarChart3,
 PieChart,
 Download,
 Filter,
 RefreshCw,
 Eye,
 TrendingDown,
 Target,
 Sparkles,
} from 'lucide-react';
import {
 ViewUtilizationModal,
 FilterUtilizationModal,
 ExportReportModal,
 ComparePeriodsModal,
 SetTargetsModal,
 ViewTrendsModal,
 OptimizeSuggestionsModal,
 ViewDetailsModal,
} from '@/components/project-management/ResourceUtilizationModals';

interface ResourceUtilization {
 id: string;
 resourceId: string;
 resourceName: string;
 role: string;
 department: string;
 employeeType: 'Permanent' | 'Contract' | 'Consultant';
 totalCapacity: number; // hours per month
 allocatedHours: number;
 actualHours: number;
 utilization: number; // percentage
 efficiency: number; // percentage
 billableHours: number;
 nonBillableHours: number;
 overtimeHours: number;
 leaveHours: number;
 idleHours: number;
 activeProjects: number;
 costPerHour: number;
 totalRevenue: number;
 totalCost: number;
 availability: 'Available' | 'Partially Available' | 'Fully Allocated' | 'Overallocated';
 status: 'Active' | 'On Leave' | 'Resigned' | 'Training';
 currentProjects: ProjectAllocation[];
}

interface ProjectAllocation {
 projectId: string;
 projectName: string;
 allocatedHours: number;
 actualHours: number;
 startDate: string;
 endDate: string;
}

interface DepartmentMetrics {
 department: string;
 totalResources: number;
 avgUtilization: number;
 totalCapacity: number;
 allocatedCapacity: number;
 availableCapacity: number;
 totalRevenue: number;
 efficiency: number;
}

// Decimal columns arrive as text.
const NUMERIC = [
 'totalCapacity',
 'allocatedHours',
 'actualHours',
 'utilization',
 'efficiency',
 'billableHours',
 'nonBillableHours',
 'overtimeHours',
 'leaveHours',
 'idleHours',
 'costPerHour',
 'totalRevenue',
 'totalCost',
] as const;

export default function ResourceUtilizationPage() {
 const router = useRouter();
 const [searchTerm, setSearchTerm] = useState('');
 const [departmentFilter, setDepartmentFilter] = useState('all');
 const [availabilityFilter, setAvailabilityFilter] = useState('all');
 const [viewMode, setViewMode] = useState<'table' | 'cards'>('table');
 const [selectedPeriod, setSelectedPeriod] = useState('current-month');

 // Modal states
 const [showViewUtilizationModal, setShowViewUtilizationModal] = useState(false);
 const [showFilterModal, setShowFilterModal] = useState(false);
 const [showExportModal, setShowExportModal] = useState(false);
 const [showComparePeriodsModal, setShowComparePeriodsModal] = useState(false);
 const [showSetTargetsModal, setShowSetTargetsModal] = useState(false);
 const [showViewTrendsModal, setShowViewTrendsModal] = useState(false);
 const [showOptimizeSuggestionsModal, setShowOptimizeSuggestionsModal] = useState(false);
 const [showDetailsModal, setShowDetailsModal] = useState(false);
 const [selectedResource, setSelectedResource] = useState<ResourceUtilization | null>(null);

 // Resource records loaded from the backend (no seed/mock data).
 const [resources, setResources] = useState<ResourceUtilization[]>([]);
 const [loading, setLoading] = useState(true);
 // Target utilization % shown on the KPI card; adjustable via "Set Targets".
 const [utilizationTarget, setUtilizationTarget] = useState(85);

 const loadResources = () => {
  setLoading(true);
  return projectManagementService.listResourceUtilization()
   .then((rows) => {
    setResources(Array.isArray(rows) ? withNumbers(rows as unknown as ResourceUtilization[], NUMERIC) : []);
   })
   .catch(() => { setResources([]); })
   .finally(() => setLoading(false));
 };

 useEffect(() => {
  loadResources();
  // eslint-disable-next-line react-hooks/exhaustive-deps
 }, []);

 // Department metrics derived from the fetched rows.
 const departmentMetrics: DepartmentMetrics[] = Object.values(
  resources.reduce((acc, r) => {
   const key = r.department || 'Unassigned';
   if (!acc[key]) {
    acc[key] = {
     department: key,
     totalResources: 0,
     avgUtilization: 0,
     totalCapacity: 0,
     allocatedCapacity: 0,
     availableCapacity: 0,
     totalRevenue: 0,
     efficiency: 0,
    };
   }
   const d = acc[key];
   d.totalResources += 1;
   d.avgUtilization += r.utilization || 0;
   d.totalCapacity += r.totalCapacity || 0;
   d.allocatedCapacity += r.allocatedHours || 0;
   d.totalRevenue += r.totalRevenue || 0;
   d.efficiency += r.efficiency || 0;
   return acc;
  }, {} as Record<string, DepartmentMetrics>)
 ).map((d) => ({
  ...d,
  avgUtilization: d.totalResources ? d.avgUtilization / d.totalResources : 0,
  efficiency: d.totalResources ? d.efficiency / d.totalResources : 0,
  availableCapacity: d.totalCapacity - d.allocatedCapacity,
 }));

 // Overall metrics derived from the fetched rows.
 const withEfficiency = resources.filter(r => r.efficiency > 0);
 const overallMetrics = {
  totalResources: resources.filter(r => r.status === 'Active').length,
  avgUtilization: resources.length ? resources.reduce((sum, r) => sum + (Number(r.utilization) || 0), 0) / (resources.length || 1) : 0,
  totalCapacity: resources.reduce((sum, r) => sum + (Number(r.totalCapacity) || 0), 0),
  allocatedCapacity: resources.reduce((sum, r) => sum + (Number(r.allocatedHours) || 0), 0),
  availableCapacity: resources.reduce((sum, r) => sum + (r.totalCapacity - r.allocatedHours), 0),
  totalRevenue: resources.reduce((sum, r) => sum + (Number(r.totalRevenue) || 0), 0),
  totalCost: resources.reduce((sum, r) => sum + (Number(r.totalCost) || 0), 0),
  avgEfficiency: withEfficiency.length ? withEfficiency.reduce((sum, r) => sum + (Number(r.efficiency) || 0), 0) / (withEfficiency.length || 1) : 0,
 };

 // Distinct departments present in the data (drives the filter dropdown).
 const departmentOptions = Array.from(new Set(resources.map(r => r.department).filter(Boolean))).sort();

 const filteredResources = resources.filter((resource) => {
  const matchesSearch =
   (resource.resourceName ?? '').toLowerCase().includes(searchTerm.toLowerCase()) ||
   (resource.role ?? '').toLowerCase().includes(searchTerm.toLowerCase()) ||
   (resource.resourceId ?? '').toLowerCase().includes(searchTerm.toLowerCase());
  const matchesDepartment = departmentFilter === 'all' || resource.department === departmentFilter;
  const matchesAvailability = availabilityFilter === 'all' || resource.availability === availabilityFilter;
  return matchesSearch && matchesDepartment && matchesAvailability;
 });

 const getUtilizationColor = (utilization: number) => {
  if (utilization >= 100) return 'text-red-600 bg-red-50';
  if (utilization >= 80) return 'text-green-600 bg-green-50';
  if (utilization >= 60) return 'text-yellow-600 bg-yellow-50';
  return 'text-gray-600 bg-gray-50';
 };

 const getAvailabilityColor = (availability: string) => {
  switch (availability) {
   case 'Available':
    return 'text-green-600 bg-green-50';
   case 'Partially Available':
    return 'text-yellow-600 bg-yellow-50';
   case 'Fully Allocated':
    return 'text-blue-600 bg-blue-50';
   case 'Overallocated':
    return 'text-red-600 bg-red-50';
   default:
    return 'text-gray-600 bg-gray-50';
  }
 };

 const getStatusColor = (status: string) => {
  switch (status) {
   case 'Active':
    return 'text-green-600 bg-green-50';
   case 'On Leave':
    return 'text-yellow-600 bg-yellow-50';
   case 'Resigned':
    return 'text-red-600 bg-red-50';
   case 'Training':
    return 'text-blue-600 bg-blue-50';
   default:
    return 'text-gray-600 bg-gray-50';
  }
 };

 // Modal handler functions
 const handleViewUtilization = (resource: ResourceUtilization) => {
  setSelectedResource(resource);
  setShowViewUtilizationModal(true);
 };

 const handleViewDetails = (resource: ResourceUtilization) => {
  setSelectedResource(resource);
  setShowDetailsModal(true);
 };

 const handleViewTrends = (resource: ResourceUtilization) => {
  setSelectedResource(resource);
  setShowViewTrendsModal(true);
 };

 const handleApplyFilters = (filters: any) => {
  // Apply the modal's selections to the page's live filter state, then refetch.
  if (filters?.department) setDepartmentFilter(filters.department);
  setShowFilterModal(false);
  loadResources();
 };

 const handleExportReport = (options: any) => {
  exportToCsv('resource-utilization', filteredResources as unknown as Record<string, unknown>[]);
  setShowExportModal(false);
 };

 const handleSetTargets = (target: any) => {
  const value = Number(target?.target);
  if (!Number.isNaN(value) && value > 0) setUtilizationTarget(value);
  setShowSetTargetsModal(false);
 };

 return (
  <div className="w-full h-screen overflow-y-auto overflow-x-hidden">
   <div className="px-3 py-2">
    {/* Page Header */}
    <div className="mb-2">
     <h1 className="text-xl font-semibold text-gray-900">Resource Utilization Analytics</h1>
     <p className="mt-2 text-sm text-gray-600">
      Monitor and optimize resource allocation across all departments and projects. Track utilization rates, efficiency metrics, and identify optimization opportunities.
     </p>
    </div>

    {/* Header Actions */}
    <div className="flex flex-wrap justify-end gap-3 mb-2">
     <Button
      variant="outline"
      onClick={() => setShowFilterModal(true)}
     >
      <Filter />
      Filter
     </Button>
     <Button
      variant="outline"
      onClick={() => setShowComparePeriodsModal(true)}
     >
      <BarChart3 />
      Compare Periods
     </Button>
     <Button
      variant="outline"
      onClick={() => setShowSetTargetsModal(true)}
     >
      <Target />
      Set Targets
     </Button>
     <Button
      variant="outline"
      onClick={() => setShowViewTrendsModal(true)}
     >
      <TrendingUp />
      View Trends
     </Button>
     <Button
      onClick={() => setShowOptimizeSuggestionsModal(true)}
     >
      <Sparkles />
      Optimize
     </Button>
     <select
      value={selectedPeriod}
      onChange={(e) => setSelectedPeriod(e.target.value)}
      className="h-8 rounded border border-gray-300 px-2 text-sm"
     >
      <option value="current-month">Current Month</option>
      <option value="last-month">Last Month</option>
      <option value="current-quarter">Current Quarter</option>
      <option value="last-quarter">Last Quarter</option>
      <option value="ytd">Year to Date</option>
     </select>
     <Button
      variant="outline"
      onClick={() => loadResources()}
      disabled={loading}
     >
      <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
      Refresh
     </Button>
     <Button
      onClick={() => setShowExportModal(true)}
     >
      <Download />
      Export Report
     </Button>
    </div>

    {/* Overall Metrics Cards */}
    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-2 mb-2">
     <div className="bg-white p-3 rounded-lg border border-gray-200">
      <div className="flex items-center justify-between">
       <div>
        <p className="text-sm text-gray-600">Total Resources</p>
        <p className="text-xl font-semibold text-gray-900 mt-1">{overallMetrics.totalResources}</p>
        <p className="text-xs text-green-600 mt-1">Active team members</p>
       </div>
       <div className="flex-shrink-0 text-gray-400">
        <Users className="h-4 w-4" />
       </div>
      </div>
     </div>

     <div className="bg-white p-3 rounded-lg border border-gray-200">
      <div className="flex items-center justify-between">
       <div>
        <p className="text-sm text-gray-600">Avg Utilization</p>
        <p className="text-xl font-semibold text-gray-900 mt-1">{Number(overallMetrics.avgUtilization ?? 0).toFixed(1)}%</p>
        <p className="text-xs text-yellow-600 mt-1">Target: {utilizationTarget}%</p>
       </div>
       <div className="flex-shrink-0 text-gray-400">
        <TrendingUp className="h-4 w-4" />
       </div>
      </div>
     </div>

     <div className="bg-white p-3 rounded-lg border border-gray-200">
      <div className="flex items-center justify-between">
       <div>
        <p className="text-sm text-gray-600">Available Capacity</p>
        <p className="text-xl font-semibold text-gray-900 mt-1">{overallMetrics.availableCapacity}h</p>
        <p className="text-xs text-gray-600 mt-1">of {overallMetrics.totalCapacity}h total</p>
       </div>
       <div className="flex-shrink-0 text-gray-400">
        <Clock className="h-4 w-4" />
       </div>
      </div>
     </div>

     <div className="bg-white p-3 rounded-lg border border-gray-200">
      <div className="flex items-center justify-between">
       <div>
        <p className="text-sm text-gray-600">Total Revenue</p>
        <p className="text-xl font-semibold text-gray-900 mt-1">
         ₹{((Number(overallMetrics.totalRevenue) || 0) / 100000).toFixed(1)}L
        </p>
        <p className="text-xs text-green-600 mt-1">
         Profit: ₹{((overallMetrics.totalRevenue - overallMetrics.totalCost) / 100000).toFixed(1)}L
        </p>
       </div>
       <div className="flex-shrink-0 text-gray-400">
        <DollarSign className="h-4 w-4" />
       </div>
      </div>
     </div>
    </div>

    {/* Department Metrics */}
    <div className="bg-white p-3 rounded-lg border border-gray-200 mb-2">
     <h3 className="text-sm font-semibold text-gray-900 mb-2 flex items-center gap-2">
      Department-wise Utilization
     </h3>
     <div className="overflow-x-auto">
      <DataGrid search={false}>
       <thead>
        <tr>
         <th>Department</th>
         <th className="text-center">Resources</th>
         <th className="text-center">Avg Utilization</th>
         <th className="text-right">Total Capacity</th>
         <th className="text-right">Allocated</th>
         <th className="text-right">Available</th>
         <th className="text-right">Revenue</th>
         <th className="text-center">Efficiency</th>
        </tr>
       </thead>
       <tbody>
        {departmentMetrics.length === 0 && (
         <tr>
          <td colSpan={8} className="text-center text-gray-500">
           {loading ? 'Loading department metrics…' : 'No department data available'}
          </td>
         </tr>
        )}
        {departmentMetrics.map((dept) => (
         <tr key={dept.department}>
          <td className="font-medium text-gray-900">{dept.department}</td>
          <td className="text-gray-600 text-center">{dept.totalResources}</td>
          <td className="text-center">
           <span className={`inline-flex items-center px-1.5 py-0.5 rounded text-xs font-medium ${getUtilizationColor(dept.avgUtilization)}`}>
            {Number(dept.avgUtilization ?? 0).toFixed(1)}%
           </span>
          </td>
          <td className="text-gray-600 text-right">{dept.totalCapacity}h</td>
          <td className="text-gray-600 text-right">{dept.allocatedCapacity}h</td>
          <td className="text-right">
           <span className={dept.availableCapacity < 0 ? 'text-red-600 font-medium' : 'text-green-600'}>
            {dept.availableCapacity}h
           </span>
          </td>
          <td className="text-gray-900 text-right font-medium">
           ₹{((Number(dept.totalRevenue) || 0) / 100000).toFixed(2)}L
          </td>
          <td className="text-center">
           <span className={`inline-flex items-center px-1.5 py-0.5 rounded text-xs font-medium ${dept.efficiency >= 100 ? 'text-green-600 bg-green-50' : 'text-yellow-600 bg-yellow-50'}`}>
            {Number(dept.efficiency ?? 0).toFixed(1)}%
           </span>
          </td>
         </tr>
        ))}
       </tbody>
      </DataGrid>
     </div>
    </div>

    {/* Filters */}
    <div className="bg-white p-3 rounded-lg border border-gray-200 mb-3">
    <div className="flex flex-col md:flex-row gap-2">
     <div className="flex-1">
      <input
       type="text"
       placeholder="Search by name, role, or employee ID..."
       value={searchTerm}
       onChange={(e) => setSearchTerm(e.target.value)}
       className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
      />
     </div>
     <select
      value={departmentFilter}
      onChange={(e) => setDepartmentFilter(e.target.value)}
      className="h-8 rounded border border-gray-300 px-2 text-sm"
     >
      <option value="all">All Departments</option>
      {departmentOptions.map((dept) => (
       <option key={dept} value={dept}>{dept}</option>
      ))}
     </select>
     <select
      value={availabilityFilter}
      onChange={(e) => setAvailabilityFilter(e.target.value)}
      className="h-8 rounded border border-gray-300 px-2 text-sm"
     >
      <option value="all">All Availability</option>
      <option value="Available">Available</option>
      <option value="Partially Available">Partially Available</option>
      <option value="Fully Allocated">Fully Allocated</option>
      <option value="Overallocated">Overallocated</option>
     </select>
     <div className="flex gap-2">
      <button
       onClick={() => setViewMode('table')}
       className={`px-4 py-2 rounded-lg ${viewMode === 'table' ? 'bg-cyan-600 text-white' : 'bg-gray-100 text-gray-700 hover:bg-gray-200'}`}
      >
       Table
      </button>
      <button
       onClick={() => setViewMode('cards')}
       className={`px-4 py-2 rounded-lg ${viewMode === 'cards' ? 'bg-cyan-600 text-white' : 'bg-gray-100 text-gray-700 hover:bg-gray-200'}`}
      >
       Cards
      </button>
     </div>
    </div>
   </div>

    {/* Resources List - Table View */}
    {viewMode === 'table' && (
     <div className="bg-white rounded-lg border border-gray-200 overflow-hidden">
     <div className="overflow-x-auto">
      <DataGrid search={false} emptyText={null}>
       <thead>
        <tr>
         <th>
          Resource
         </th>
         <th>
          Department
         </th>
         <th className="text-center">
          Utilization
         </th>
         <th className="text-center">
          Capacity
         </th>
         <th className="text-center">
          Projects
         </th>
         <th className="text-center">
          Efficiency
         </th>
         <th className="text-right">
          Revenue
         </th>
         <th className="text-center">
          Availability
         </th>
         <th className="text-center">
          Status
         </th>
         <th className="text-center">
          Actions
         </th>
        </tr>
       </thead>
       <tbody>
        {filteredResources.map((resource) => (
         <tr key={resource.id}>
          <td>
           <div>
            <div className="font-medium text-gray-900">{resource.resourceName}</div>
            <div className="text-gray-500">{resource.role}</div>
            <div className="text-xs text-gray-400">{resource.resourceId} • {resource.employeeType}</div>
           </div>
          </td>
          <td>
           <div className="text-gray-900">{resource.department}</div>
          </td>
          <td className="text-center">
           <span className={`inline-flex items-center px-1.5 py-0.5 rounded text-xs font-medium ${getUtilizationColor(resource.utilization)}`}>
            {Number(resource.utilization ?? 0).toFixed(1)}%
           </span>
           <div className="text-xs text-gray-500 mt-1">
            {resource.allocatedHours}h / {resource.totalCapacity}h
           </div>
          </td>
          <td className="text-center">
           <div className="text-gray-900">{resource.actualHours}h</div>
           <div className="text-xs text-gray-500">Billable: {resource.billableHours}h</div>
          </td>
          <td className="text-center">
           <span className="inline-flex items-center px-1.5 py-0.5 rounded text-xs font-medium bg-blue-100 text-blue-800">
            {resource.activeProjects}
           </span>
          </td>
          <td className="text-center">
           <span className={`inline-flex items-center px-1.5 py-0.5 rounded text-xs font-medium ${resource.efficiency >= 100 ? 'text-green-600 bg-green-50' : 'text-yellow-600 bg-yellow-50'}`}>
            {Number(resource.efficiency ?? 0).toFixed(1)}%
           </span>
          </td>
          <td className="text-right">
           <div className="font-medium text-gray-900">
            ₹{((Number(resource.totalRevenue) || 0) / 100000).toFixed(2)}L
           </div>
           <div className="text-xs text-gray-500">
            Cost: ₹{((Number(resource.totalCost) || 0) / 100000).toFixed(2)}L
           </div>
          </td>
          <td className="text-center">
           <span className={`inline-flex items-center px-1.5 py-0.5 rounded text-xs font-medium ${getAvailabilityColor(resource.availability)}`}>
            {resource.availability}
           </span>
          </td>
          <td className="text-center">
           <span className={`inline-flex items-center px-1.5 py-0.5 rounded text-xs font-medium ${getStatusColor(resource.status)}`}>
            {resource.status}
           </span>
          </td>
          <td className="text-center">
           <div className="flex items-center justify-center gap-2">
            <Button
             variant="ghost"
             size="icon"
             onClick={() => handleViewDetails(resource)}
             className="h-7 w-7"
             title="View Details"
            >
             <Eye />
            </Button>
            <Button
             variant="ghost"
             size="icon"
             onClick={() => handleViewTrends(resource)}
             className="h-7 w-7"
             title="View Trends"
            >
             <TrendingUp />
            </Button>
           </div>
          </td>
         </tr>
        ))}
       </tbody>
      </DataGrid>
     </div>
    </div>
    )}

    {/* Resources List - Cards View */}
    {viewMode === 'cards' && (
     <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2">
     {filteredResources.map((resource) => (
      <div key={resource.id} className="bg-white rounded-lg border border-gray-200 p-3">
       <div className="flex items-start justify-between mb-2">
        <div>
         <h3 className="text-sm font-semibold text-gray-900">{resource.resourceName}</h3>
         <p className="text-sm text-gray-600">{resource.role}</p>
         <p className="text-xs text-gray-500 mt-1">{resource.resourceId} • {resource.employeeType}</p>
        </div>
        <span className={`inline-flex items-center px-1.5 py-0.5 rounded text-xs font-medium ${getStatusColor(resource.status)}`}>
         {resource.status}
        </span>
       </div>

       <div className="space-y-2">
        <div className="flex items-center justify-between">
         <span className="text-sm text-gray-600">Department:</span>
         <span className="text-sm font-medium text-gray-900">{resource.department}</span>
        </div>

        <div className="flex items-center justify-between">
         <span className="text-sm text-gray-600">Utilization:</span>
         <span className={`inline-flex items-center px-1.5 py-0.5 rounded text-xs font-medium ${getUtilizationColor(resource.utilization)}`}>
          {Number(resource.utilization ?? 0).toFixed(1)}%
         </span>
        </div>

        <div className="flex items-center justify-between">
         <span className="text-sm text-gray-600">Hours:</span>
         <span className="text-sm text-gray-900">{resource.allocatedHours}h / {resource.totalCapacity}h</span>
        </div>

        <div className="flex items-center justify-between">
         <span className="text-sm text-gray-600">Active Projects:</span>
         <span className="inline-flex items-center px-1.5 py-0.5 rounded text-xs font-medium bg-blue-100 text-blue-800">
          {resource.activeProjects}
         </span>
        </div>

        <div className="flex items-center justify-between">
         <span className="text-sm text-gray-600">Efficiency:</span>
         <span className={`inline-flex items-center px-1.5 py-0.5 rounded text-xs font-medium ${resource.efficiency >= 100 ? 'text-green-600 bg-green-50' : 'text-yellow-600 bg-yellow-50'}`}>
          {Number(resource.efficiency ?? 0).toFixed(1)}%
         </span>
        </div>

        <div className="flex items-center justify-between">
         <span className="text-sm text-gray-600">Revenue:</span>
         <span className="text-sm font-medium text-gray-900">₹{((Number(resource.totalRevenue) || 0) / 100000).toFixed(2)}L</span>
        </div>

        <div className="flex items-center justify-between">
         <span className="text-sm text-gray-600">Availability:</span>
         <span className={`inline-flex items-center px-1.5 py-0.5 rounded text-xs font-medium ${getAvailabilityColor(resource.availability)}`}>
          {resource.availability}
         </span>
        </div>
       </div>

       {(resource.currentProjects ?? []).length > 0 && (
        <div className="mt-3 pt-3 border-t border-gray-200">
         <p className="text-xs font-medium text-gray-700 mb-2">Current Projects:</p>
         <div className="space-y-1">
          {resource.currentProjects.slice(0, 3).map((project, idx) => (
           <div key={idx} className="text-xs text-gray-600 flex items-center justify-between">
            <span className="truncate flex-1">{project.projectName}</span>
            <span className="ml-2 text-gray-500">{project.allocatedHours}h</span>
           </div>
          ))}
          {(resource.currentProjects ?? []).length > 3 && (
           <p className="text-xs text-cyan-600">+{(resource.currentProjects ?? []).length - 3} more</p>
          )}
         </div>
        </div>
       )}

       <div className="mt-3 flex gap-2">
        <Button
         variant="outline"
         onClick={() => handleViewDetails(resource)}
         className="flex-1"
        >
         <Eye />
         View Details
        </Button>
        <Button
         variant="outline"
         onClick={() => handleViewUtilization(resource)}
         className="flex-1"
        >
         <BarChart3 />
         View Utilization
        </Button>
       </div>
      </div>
     ))}
    </div>
    )}

    {/* Empty State */}
    {filteredResources.length === 0 && (
     <div className="bg-white rounded-lg border border-gray-200 p-3 text-center">
      <AlertCircle className="w-5 h-5 text-gray-400 mb-2" />
      <h3 className="text-sm font-medium text-gray-900 mb-2">
       {loading ? 'Loading resources…' : 'No resources found'}
      </h3>
      <p className="text-gray-600">
       {loading ? 'Please wait while we fetch resource utilization data.' : 'Try adjusting your search or filter criteria'}
      </p>
     </div>
    )}
   </div>

   {/* Modals */}
   <ViewUtilizationModal
    isOpen={showViewUtilizationModal}
    onClose={() => setShowViewUtilizationModal(false)}
    resource={selectedResource ? { name: selectedResource.resourceName } : null}
   />

   <FilterUtilizationModal
    isOpen={showFilterModal}
    onClose={() => setShowFilterModal(false)}
    onApply={handleApplyFilters}
   />

   <ExportReportModal
    isOpen={showExportModal}
    onClose={() => setShowExportModal(false)}
    onExport={handleExportReport}
   />

   <ComparePeriodsModal
    isOpen={showComparePeriodsModal}
    onClose={() => setShowComparePeriodsModal(false)}
   />

   <SetTargetsModal
    isOpen={showSetTargetsModal}
    onClose={() => setShowSetTargetsModal(false)}
    onSet={handleSetTargets}
   />

   <ViewTrendsModal
    isOpen={showViewTrendsModal}
    onClose={() => setShowViewTrendsModal(false)}
   />

   <OptimizeSuggestionsModal
    isOpen={showOptimizeSuggestionsModal}
    onClose={() => setShowOptimizeSuggestionsModal(false)}
   />

   <ViewDetailsModal
    isOpen={showDetailsModal}
    onClose={() => setShowDetailsModal(false)}
    data={selectedResource}
   />
  </div>
 );
}
