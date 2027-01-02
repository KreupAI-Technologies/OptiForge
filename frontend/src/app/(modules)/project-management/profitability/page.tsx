'use client';

import { DataGrid } from '@/components/data-grid';
import { Button } from '@/components/ui/button';
import { percentOf } from '@/lib/date-text';
import { useState, useEffect } from 'react';
import { projectManagementService } from '@/services/ProjectManagementService';
import { useRouter } from 'next/navigation';
import { exportToCsv } from '@/lib/export';
import {
  TrendingUp,
  TrendingDown,
  Banknote,
  PieChart,
  BarChart3,
  ArrowUpRight,
  Download,
  Eye,
  Target,
  Calculator,
  AlertTriangle,
  FileText,
} from 'lucide-react';
import {
  ProfitabilityDetailsModal,
  MarginAnalysisModal,
  RevenueRecognitionModal,
  ProfitForecastModal,
  CostAllocationModal,
  PaymentTrackingModal,
  ProfitabilityReportModal,
  ExportProfitabilityModal,
  BenchmarkComparisonModal,
  RiskAssessmentModal,
} from '@/components/project-management/ProfitabilityModals';
import { compactMoney } from '@/lib/currency';
import { ListSelect } from '@/components/ui/ListSelect';

interface ProjectProfitability {
  id: string;
  projectId: string;
  projectName: string;
  clientName: string;
  projectType: string;
  startDate: string;
  endDate: string;
  status: 'Planning' | 'In Progress' | 'Completed' | 'On Hold' | 'Cancelled';
  contractValue: number;
  actualRevenue: number;
  revenueRecognized: number;
  totalBudget: number;
  actualCost: number;
  directCosts: CostBreakdown;
  indirectCosts: CostBreakdown;
  grossProfit: number;
  grossMargin: number;
  netProfit: number;
  netMargin: number;
  budgetVariance: number;
  variancePercent: number;
  billedAmount: number;
  outstandingAmount: number;
  paymentStatus: 'Fully Paid' | 'Partially Paid' | 'Pending' | 'Overdue';
  riskLevel: 'Low' | 'Medium' | 'High' | 'Critical';
}

interface CostBreakdown {
  material: number;
  labor: number;
  subcontractor: number;
  equipment: number;
  overhead: number;
  other: number;
  total: number;
}

interface ProfitabilityMetrics {
  totalProjects: number;
  totalRevenue: number;
  totalCost: number;
  totalProfit: number;
  avgGrossMargin: number;
  avgNetMargin: number;
  profitableProjects: number;
  lossProjects: number;
  bestPerformer: string;
  worstPerformer: string;
}

export default function ProfitabilityAnalysisPage() {
  const router = useRouter();
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [projectTypeFilter, setProjectTypeFilter] = useState('all');
  const [selectedPeriod, setSelectedPeriod] = useState('all-time');

  // Modal states
  const [showProfitabilityDetailsModal, setShowProfitabilityDetailsModal] = useState(false);
  const [showMarginAnalysisModal, setShowMarginAnalysisModal] = useState(false);
  const [showRevenueAnalysisModal, setShowRevenueAnalysisModal] = useState(false);
  const [showCostAnalysisModal, setShowCostAnalysisModal] = useState(false);
  const [showRiskAssessmentModal, setShowRiskAssessmentModal] = useState(false);
  const [showPaymentAnalysisModal, setShowPaymentAnalysisModal] = useState(false);
  const [showComparisonModal, setShowComparisonModal] = useState(false);
  const [showForecastModal, setShowForecastModal] = useState(false);
  const [showReportModal, setShowReportModal] = useState(false);
  const [showExportModal, setShowExportModal] = useState(false);
  const [selectedProject, setSelectedProject] = useState<ProjectProfitability | null>(null);

  const [allProjects, setLoadedProjects] = useState<ProjectProfitability[]>([]);
  useEffect(() => {
    projectManagementService.listProfitability().then((rows) => {
      if (Array.isArray(rows)) setLoadedProjects(rows as unknown as ProjectProfitability[]);
    });
  }, []);

  // Projects that ran at any time in the chosen period.
  const loadedProjects = allProjects.filter((p) => {
    if (selectedPeriod === 'all-time') return true;
    const now = new Date();
    const year = now.getFullYear();
    const quarter = Math.floor(now.getMonth() / 3) * 3;
    const [from, to] =
      selectedPeriod === 'current-month'
        ? [new Date(year, now.getMonth(), 1), new Date(year, now.getMonth() + 1, 0)]
        : selectedPeriod === 'current-quarter'
          ? [new Date(year, quarter, 1), new Date(year, quarter + 3, 0)]
          : selectedPeriod === 'last-year'
            ? [new Date(year - 1, 0, 1), new Date(year - 1, 11, 31)]
            : [new Date(year, 0, 1), new Date(year, 11, 31)];
    const started = !p.startDate || new Date(p.startDate) <= to;
    const notOver = !p.endDate || new Date(p.endDate) >= from;
    return started && notOver;
  });

  // Calculate overall metrics
  const metrics: ProfitabilityMetrics = {
    totalProjects: loadedProjects.length,
    totalRevenue: loadedProjects.reduce((sum, p) => sum + (Number(p.actualRevenue) || 0), 0),
    totalCost: loadedProjects.reduce((sum, p) => sum + (Number(p.actualCost) || 0) + (Number(p.indirectCosts?.total) || 0), 0),
    totalProfit: loadedProjects.reduce((sum, p) => sum + (Number(p.netProfit) || 0), 0),
    avgGrossMargin: loadedProjects.reduce((sum, p) => sum + (Number(p.grossMargin) || 0), 0) / (loadedProjects.length || 1),
    avgNetMargin: loadedProjects.reduce((sum, p) => sum + (Number(p.netMargin) || 0), 0) / (loadedProjects.length || 1),
    profitableProjects: loadedProjects.filter(p => p.netProfit > 0).length,
    lossProjects: loadedProjects.filter(p => p.netProfit <= 0).length,
    bestPerformer: [...loadedProjects].sort((a, b) => b.netMargin - a.netMargin)[0]?.projectName || 'N/A',
    worstPerformer: [...loadedProjects].sort((a, b) => a.netMargin - b.netMargin)[0]?.projectName || 'N/A',
  };

  const filteredProjects = loadedProjects.filter((project) => {
    const matchesSearch =
      (project.projectName ?? '').toLowerCase().includes(searchTerm.toLowerCase()) ||
      (project.clientName ?? '').toLowerCase().includes(searchTerm.toLowerCase()) ||
      (project.projectId ?? '').toLowerCase().includes(searchTerm.toLowerCase());
    const matchesStatus = statusFilter === 'all' || project.status === statusFilter;
    const matchesType = projectTypeFilter === 'all' || project.projectType === projectTypeFilter;
    return matchesSearch && matchesStatus && matchesType;
  });


  const getMarginColor = (margin: number) => {
    if (margin >= 40) return 'text-green-600 bg-green-50';
    if (margin >= 25) return 'text-blue-600 bg-blue-50';
    if (margin >= 15) return 'text-yellow-600 bg-yellow-50';
    return 'text-red-600 bg-red-50';
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'Completed':
        return 'text-green-600 bg-green-50';
      case 'In Progress':
        return 'text-blue-600 bg-blue-50';
      case 'Planning':
        return 'text-gray-600 bg-gray-50';
      case 'On Hold':
        return 'text-yellow-600 bg-yellow-50';
      case 'Cancelled':
        return 'text-red-600 bg-red-50';
      default:
        return 'text-gray-600 bg-gray-50';
    }
  };

  const getPaymentColor = (status: string) => {
    switch (status) {
      case 'Fully Paid':
        return 'text-green-600 bg-green-50';
      case 'Partially Paid':
        return 'text-yellow-600 bg-yellow-50';
      case 'Pending':
        return 'text-orange-600 bg-orange-50';
      case 'Overdue':
        return 'text-red-600 bg-red-50';
      default:
        return 'text-gray-600 bg-gray-50';
    }
  };

  const getRiskColor = (risk: string) => {
    switch (risk) {
      case 'Low':
        return 'text-green-600 bg-green-50';
      case 'Medium':
        return 'text-yellow-600 bg-yellow-50';
      case 'High':
        return 'text-orange-600 bg-orange-50';
      case 'Critical':
        return 'text-red-600 bg-red-50';
      default:
        return 'text-gray-600 bg-gray-50';
    }
  };

  // Handler functions for modals
  const handleViewDetails = (project: ProjectProfitability) => {
    setSelectedProject(project);
    setShowProfitabilityDetailsModal(true);
  };

  const handleMarginAnalysis = (project: ProjectProfitability) => {
    setSelectedProject(project);
    setShowMarginAnalysisModal(true);
  };

  const handleCostAnalysis = (project: ProjectProfitability) => {
    setSelectedProject(project);
    setShowCostAnalysisModal(true);
  };

  const handleRevenueAnalysis = (project: ProjectProfitability) => {
    setSelectedProject(project);
    setShowRevenueAnalysisModal(true);
  };

  const handleRiskAssessment = (project: ProjectProfitability) => {
    setSelectedProject(project);
    setShowRiskAssessmentModal(true);
  };

  const handlePaymentAnalysis = (project: ProjectProfitability) => {
    setSelectedProject(project);
    setShowPaymentAnalysisModal(true);
  };

  const handleForecast = (project: ProjectProfitability) => {
    setSelectedProject(project);
    setShowForecastModal(true);
  };

  const handleRevenueUpdate = async (data: any) => {
    if (selectedProject) {
      await projectManagementService.updateProfitability(String((selectedProject as any).id), data);
      const rows = await projectManagementService.listProfitability();
      if (Array.isArray(rows)) setLoadedProjects(rows as unknown as ProjectProfitability[]);
    }
    setShowRevenueAnalysisModal(false);
    setSelectedProject(null);
  };

  const handleExport = (format: string) => {
    exportToCsv('profitability', filteredProjects as unknown as Record<string, unknown>[]);
    setShowExportModal(false);
  };

  return (
    <div className="p-3">
      {/* Header */}
      <div className="mb-3">
        <div className="flex items-center justify-between mb-2">
          <div>
            <h1 className="text-xl font-semibold text-gray-900">Profitability Analysis</h1>
            <p className="text-gray-600 mt-1">Project-wise financial performance and margin analysis</p>
          </div>
          <div className="flex gap-3">
            <Button
              onClick={() => setShowMarginAnalysisModal(true)}
            >
              <Target />
              Margin Analysis
            </Button>
            <Button
              variant="destructive"
              onClick={() => setShowRiskAssessmentModal(true)}
            >
              <AlertTriangle />
              Risk Assessment
            </Button>
            <Button
              onClick={() => setShowComparisonModal(true)}
            >
              <BarChart3 />
              Compare Projects
            </Button>
            <Button
              variant="outline"
              onClick={() => setShowReportModal(true)}
            >
              <FileText />
              Generate Report
            </Button>
            <select
              value={selectedPeriod}
              onChange={(e) => setSelectedPeriod(e.target.value)}
              className="h-8 rounded border border-gray-300 px-2 text-sm"
            >
              <option value="current-month">Running This Month</option>
              <option value="current-quarter">Running This Quarter</option>
              <option value="current-year">Running This Year</option>
              <option value="last-year">Running Last Year</option>
              <option value="all-time">All Projects</option>
            </select>
            <Button
              onClick={() => setShowExportModal(true)}
            >
              <Download />
              Export
            </Button>
          </div>
        </div>

        {/* Overall Metrics Cards */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-2 mb-2">
          <div className="bg-white p-3 rounded-lg border border-gray-200">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-gray-600">Total Revenue</p>
                <p className="text-xl font-semibold text-gray-900 mt-1">
                  {compactMoney(Number(metrics.totalRevenue) || 0)}
                </p>
                <p className="text-xs text-green-600 mt-1 flex items-center gap-1">
                  <ArrowUpRight className="w-3 h-3" />
                  From {metrics.totalProjects} projects
                </p>
              </div>
              <div className="flex-shrink-0 text-gray-400">
                <Banknote className="h-4 w-4" />
              </div>
            </div>
          </div>

          <div className="bg-white p-3 rounded-lg border border-gray-200">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-gray-600">Total Profit</p>
                <p className="text-xl font-semibold text-green-600 mt-1">
                  {compactMoney(Number(metrics.totalProfit) || 0)}
                </p>
                <p className="text-xs text-gray-600 mt-1">
                  Cost: {compactMoney(Number(metrics.totalCost) || 0)}
                </p>
              </div>
              <div className="flex-shrink-0 text-gray-400">
                <TrendingUp className="h-4 w-4" />
              </div>
            </div>
          </div>

          <div className="bg-white p-3 rounded-lg border border-gray-200">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-gray-600">Avg Gross Margin</p>
                <p className="text-xl font-semibold text-gray-900 mt-1">{Number(metrics.avgGrossMargin ?? 0).toFixed(1)}%</p>
                <p className="text-xs text-gray-600 mt-1">Net: {Number(metrics.avgNetMargin ?? 0).toFixed(1)}%</p>
              </div>
              <div className="flex-shrink-0 text-gray-400">
                <PieChart className="h-4 w-4" />
              </div>
            </div>
          </div>

          <div className="bg-white p-3 rounded-lg border border-gray-200">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-gray-600">Project Performance</p>
                <p className="text-xl font-semibold text-gray-900 mt-1">
                  {metrics.profitableProjects}/{metrics.totalProjects}
                </p>
                <p className="text-xs text-green-600 mt-1">
                  {percentOf(metrics.profitableProjects, metrics.totalProjects)}% profitable
                </p>
              </div>
              <div className="flex-shrink-0 text-gray-400">
                <BarChart3 className="h-4 w-4" />
              </div>
            </div>
          </div>
        </div>

        {/* Best & Worst Performers */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-2 mb-2">
          <div className="bg-white p-3 rounded-lg border border-gray-200">
            <div className="flex items-center gap-3">
              <div className="flex-shrink-0 text-gray-400">
                <TrendingUp className="h-4 w-4" />
              </div>
              <div>
                <p className="text-sm text-green-700 font-medium">Best Performing Project</p>
                <p className="text-base font-semibold text-green-900">{metrics.bestPerformer}</p>
              </div>
            </div>
          </div>

          <div className="bg-white p-3 rounded-lg border border-gray-200">
            <div className="flex items-center gap-3">
              <div className="flex-shrink-0 text-gray-400">
                <TrendingDown className="h-4 w-4" />
              </div>
              <div>
                <p className="text-sm text-yellow-700 font-medium">Needs Attention</p>
                <p className="text-base font-semibold text-yellow-900">{metrics.worstPerformer}</p>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Filters */}
      <div className="bg-white p-3 rounded-lg border border-gray-200 mb-3">
        <div className="flex flex-col md:flex-row gap-2">
          <div className="flex-1">
            <input
              type="text"
              placeholder="Search by project name, client, or ID..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
            />
          </div>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="h-8 rounded border border-gray-300 px-2 text-sm"
          >
            <option value="all">All Status</option>
            <option value="Planning">Planning</option>
            <option value="In Progress">In Progress</option>
            <option value="Completed">Completed</option>
            <option value="On Hold">On Hold</option>
            <option value="Cancelled">Cancelled</option>
          </select>
          <ListSelect list="projects_milestone_templates_project_type" keepEmpty
            value={projectTypeFilter}
            onChange={(e) => setProjectTypeFilter(e.target.value)}
            className="h-8 rounded border border-gray-300 px-2 text-sm"
          >
            <option value="all">All Types</option>
          </ListSelect>
        </div>
      </div>

      {/* Projects Table */}
      <div className="bg-white rounded-lg border border-gray-200 overflow-hidden">
        <div className="overflow-x-auto">
          <DataGrid search={false}>
            <thead>
              <tr>
                <th>
                  Project Details
                </th>
                <th className="text-right">
                  Contract Value
                </th>
                <th className="text-right">
                  Actual Cost
                </th>
                <th className="text-right">
                  Gross Profit
                </th>
                <th className="text-center">
                  Gross Margin
                </th>
                <th className="text-right">
                  Net Profit
                </th>
                <th className="text-center">
                  Net Margin
                </th>
                <th className="text-center">
                  Payment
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
              {filteredProjects.map((project) => (
                <tr key={project.id}>
                  <td>
                    <div>
                      <div className="font-medium text-gray-900">{project.projectName}</div>
                      <div className="text-gray-500">{project.clientName}</div>
                      <div className="text-xs text-gray-400 mt-1">
                        {project.projectId} • {project.projectType}
                      </div>
                    </div>
                  </td>
                  <td className="text-right">
                    <div className="font-medium text-gray-900">
                      {compactMoney(Number(project.contractValue) || 0)}
                    </div>
                    <div className="text-xs text-gray-500">
                      Budget: {compactMoney(Number(project.totalBudget) || 0)}
                    </div>
                  </td>
                  <td className="text-right">
                    <div className="text-gray-900">
                      {compactMoney(Number(project.actualCost) || 0)}
                    </div>
                    <div className="text-xs text-gray-500">
                      + {compactMoney(Number(project.indirectCosts?.total) || 0)} indirect
                    </div>
                  </td>
                  <td className="text-right">
                    <div className={`font-medium ${project.grossProfit >= 0 ? 'text-green-600' : 'text-red-600'}`}>
                      {compactMoney(Number(project.grossProfit) || 0)}
                    </div>
                  </td>
                  <td className="text-center">
                    <span className={`inline-flex items-center px-1.5 py-0.5 rounded text-xs font-medium ${getMarginColor(project.grossMargin)}`}>
                      {Number(project.grossMargin ?? 0).toFixed(1)}%
                    </span>
                  </td>
                  <td className="text-right">
                    <div className={`font-medium ${project.netProfit >= 0 ? 'text-green-600' : 'text-red-600'}`}>
                      {compactMoney(Number(project.netProfit) || 0)}
                    </div>
                  </td>
                  <td className="text-center">
                    <span className={`inline-flex items-center px-1.5 py-0.5 rounded text-xs font-medium ${getMarginColor(project.netMargin)}`}>
                      {Number(project.netMargin ?? 0).toFixed(1)}%
                    </span>
                  </td>
                  <td className="text-center">
                    <span className={`inline-flex items-center px-1.5 py-0.5 rounded text-xs font-medium ${getPaymentColor(project.paymentStatus)}`}>
                      {project.paymentStatus}
                    </span>
                    <div className="text-xs text-gray-500 mt-1">
                      Outstanding: {compactMoney(Number(project.outstandingAmount) || 0)}
                    </div>
                  </td>
                  <td className="text-center">
                    <span className={`inline-flex items-center px-1.5 py-0.5 rounded text-xs font-medium ${getStatusColor(project.status)}`}>
                      {project.status}
                    </span>
                  </td>
                  <td className="text-center">
                    <div className="flex items-center justify-center gap-2">
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={() => handleViewDetails(project)}
                        className="h-7 w-7"
                        title="View Details"
                      >
                        <Eye />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={() => handleMarginAnalysis(project)}
                        className="h-7 w-7"
                        title="Margin Analysis"
                      >
                        <Target />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={() => handleCostAnalysis(project)}
                        className="h-7 w-7"
                        title="Cost Analysis"
                      >
                        <Calculator />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={() => handleRevenueAnalysis(project)}
                        className="h-7 w-7"
                        title="Revenue Analysis"
                      >
                        <Banknote />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={() => handleRiskAssessment(project)}
                        className="text-red-700 h-7 w-7"
                        title="Risk Assessment"
                      >
                        <AlertTriangle />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={() => handlePaymentAnalysis(project)}
                        className="h-7 w-7"
                        title="Payment Analysis"
                      >
                        <Banknote />
                      </Button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </DataGrid>
        </div>

        {/* Pagination */}
      </div>

      {/* Modals */}
      <ProfitabilityDetailsModal
        isOpen={showProfitabilityDetailsModal}
        onClose={() => setShowProfitabilityDetailsModal(false)}
        project={selectedProject}
      />

      <MarginAnalysisModal
        isOpen={showMarginAnalysisModal}
        onClose={() => setShowMarginAnalysisModal(false)}
        project={selectedProject}
        projects={filteredProjects}
      />

      <RevenueRecognitionModal
        isOpen={showRevenueAnalysisModal}
        onClose={() => setShowRevenueAnalysisModal(false)}
        project={selectedProject}
        onUpdate={handleRevenueUpdate}
      />

      <ProfitForecastModal
        isOpen={showForecastModal}
        onClose={() => setShowForecastModal(false)}
        project={selectedProject}
      />

      <CostAllocationModal
        isOpen={showCostAnalysisModal}
        onClose={() => setShowCostAnalysisModal(false)}
        project={selectedProject}
      />

      <PaymentTrackingModal
        isOpen={showPaymentAnalysisModal}
        onClose={() => setShowPaymentAnalysisModal(false)}
        project={selectedProject}
      />

      <ProfitabilityReportModal
        isOpen={showReportModal}
        onClose={() => setShowReportModal(false)}
        project={selectedProject}
      />

      <ExportProfitabilityModal
        isOpen={showExportModal}
        onClose={() => setShowExportModal(false)}
        onExport={handleExport}
      />

      <BenchmarkComparisonModal
        isOpen={showComparisonModal}
        onClose={() => setShowComparisonModal(false)}
        projects={filteredProjects}
      />

      <RiskAssessmentModal
        isOpen={showRiskAssessmentModal}
        onClose={() => setShowRiskAssessmentModal(false)}
        project={selectedProject}
        projects={filteredProjects}
      />
    </div>
  );
}
