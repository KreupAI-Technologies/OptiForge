'use client';

import { DataGrid } from '@/components/data-grid';
import { Button } from '@/components/ui/button';
import { dateText } from '@/lib/date-text';
import { useState, useEffect, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import {
  Search,
  Filter,
  Download,
  Eye,
  Edit2,
  Send,
  TrendingUp,
  FileText,
  CheckCircle,
  Award,
  Loader2,
  AlertCircle,
} from 'lucide-react';
import { exportToCsv } from '@/lib/export';
import { RFPService } from '@/services/rfp.service';
import { RFP as ServiceRFP, RFPStatus } from '@/types/rfp';
import { currentActorName } from '@/lib/current-actor';

interface RFP {
  id: string;
  rfpNumber: string;
  clientName: string;
  projectTitle: string;
  industry: 'manufacturing' | 'construction' | 'automotive' | 'pharma' | 'energy' | 'electronics';
  submissionDate: string;
  closingDate: string;
  estimatedValue: number;
  status: 'draft' | 'submitted' | 'under_review' | 'shortlisted' | 'won' | 'lost';
  salesOwner: string;
  requirementDetails: string;
  technicalSpecs: string;
  commercialTerms: string;
  competitorInfo: string;
  winProbability: number;
}

const statusColors = {
  draft: 'bg-gray-100 text-gray-700 border-gray-300',
  submitted: 'bg-blue-100 text-blue-700 border-blue-300',
  under_review: 'bg-yellow-100 text-yellow-700 border-yellow-300',
  shortlisted: 'bg-purple-100 text-purple-700 border-purple-300',
  won: 'bg-green-100 text-green-700 border-green-300',
  lost: 'bg-red-100 text-red-700 border-red-300',
};

const industryOptions = [
  { value: '', label: 'All Industries' },
  { value: 'manufacturing', label: 'Manufacturing' },
  { value: 'construction', label: 'Construction' },
  { value: 'automotive', label: 'Automotive' },
  { value: 'pharma', label: 'Pharmaceutical' },
  { value: 'energy', label: 'Energy' },
  { value: 'electronics', label: 'Electronics' },
];

const statusOptions = [
  { value: '', label: 'All Status' },
  { value: 'draft', label: 'Draft' },
  { value: 'submitted', label: 'Submitted' },
  { value: 'under_review', label: 'Under Review' },
  { value: 'shortlisted', label: 'Shortlisted' },
  { value: 'won', label: 'Won' },
  { value: 'lost', label: 'Lost' },
];

export default function RFPPage() {
  const router = useRouter();
  const [rfps, setRfps] = useState<RFP[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [submittingId, setSubmittingId] = useState<string | null>(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [industryFilter, setIndustryFilter] = useState('');

  const loadRFPs = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const data = await RFPService.getAllRFPs();

      // Map service RFPs to page format
      const mappedRFPs: RFP[] = data.map((rfp: ServiceRFP) => {
        // Map status from service format to page format
        let pageStatus: RFP['status'] = 'draft';
        const statusValue = rfp.status;
        if (statusValue === RFPStatus.DRAFT) pageStatus = 'draft';
        else if (statusValue === RFPStatus.SUBMITTED) pageStatus = 'submitted';
        else if (statusValue === RFPStatus.UNDER_REVIEW) pageStatus = 'under_review';
        else if (statusValue === RFPStatus.IN_PROGRESS) pageStatus = 'shortlisted';
        else if (statusValue === RFPStatus.APPROVED) pageStatus = 'won';
        else if (statusValue === RFPStatus.REJECTED) pageStatus = 'lost';
        else if (statusValue === RFPStatus.AWAITING_APPROVAL) pageStatus = 'shortlisted';

        // Map industry (default to manufacturing if not in our list)
        let industry: RFP['industry'] = 'manufacturing';
        const categoryLower = (rfp.category || '').toLowerCase();
        if (categoryLower.includes('construction')) industry = 'construction';
        else if (categoryLower.includes('auto')) industry = 'automotive';
        else if (categoryLower.includes('pharma')) industry = 'pharma';
        else if (categoryLower.includes('energy')) industry = 'energy';
        else if (categoryLower.includes('electron')) industry = 'electronics';

        return {
          id: rfp.id,
          rfpNumber: rfp.rfpNumber,
          clientName: rfp.customerName,
          projectTitle: rfp.title,
          industry: industry,
          submissionDate: (rfp.issueDate ?? '').split('T')[0],
          closingDate: (rfp.submissionDeadline ?? '').split('T')[0],
          estimatedValue: rfp.estimatedBudget || 0,
          status: pageStatus,
          salesOwner: rfp.salesPerson || rfp.assignedTo || 'Unassigned',
          requirementDetails: rfp.projectScope || '',
          technicalSpecs: rfp.technicalSpecifications || '',
          commercialTerms: rfp.paymentTerms || '',
          competitorInfo: rfp.competitorAnalysis || '',
          winProbability: rfp.winProbability || 50,
        };
      });

      setRfps(mappedRFPs);
    } catch (err) {
      setError('Failed to load RFPs. Please try again.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadRFPs();
  }, [loadRFPs]);

  const filteredRFPs = rfps.filter((rfp) => {
    const matchesSearch =
      (rfp.rfpNumber ?? '').toLowerCase().includes(searchTerm.toLowerCase()) ||
      (rfp.clientName ?? '').toLowerCase().includes(searchTerm.toLowerCase()) ||
      (rfp.projectTitle ?? '').toLowerCase().includes(searchTerm.toLowerCase());
    const matchesStatus = !statusFilter || rfp.status === statusFilter;
    const matchesIndustry = !industryFilter || rfp.industry === industryFilter;
    return matchesSearch && matchesStatus && matchesIndustry;
  });


  const stats = {
    activeRFPs: rfps.filter((r) => ['submitted', 'under_review', 'shortlisted'].includes(r.status)).length,
    underReview: rfps.filter((r) => r.status === 'under_review').length,
    won: rfps.filter((r) => r.status === 'won').length,
    winRate: rfps.filter((r) => ['won', 'lost'].includes(r.status)).length > 0
      ? Math.round(
          (rfps.filter((r) => r.status === 'won').length /
            rfps.filter((r) => ['won', 'lost'].includes(r.status)).length) *
            100
        )
      : 0,
  };

  const handleExport = () => {
    exportToCsv('rfp', filteredRFPs as unknown as Record<string, unknown>[]);
  };

  const handleView = (id: string) => {
    router.push(`/sales/rfp/view/${id}`);
  };

  const handleEdit = (id: string) => {
    router.push(`/sales/rfp/edit/${id}`);
  };

  const handleSubmit = async (id: string) => {
    setSubmittingId(id);
    setActionError(null);
    try {
      await RFPService.updateStatus(id, RFPStatus.SUBMITTED, currentActorName());
      await loadRFPs();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Failed to submit RFP.');
    } finally {
      setSubmittingId(null);
    }
  };

  if (loading) {
    return (
      <div className="w-full min-h-screen px-3 py-2 flex items-center justify-center">
        <div className="flex flex-col items-center gap-2">
          <Loader2 className="h-5 w-5 animate-spin text-blue-600" />
          <p className="text-gray-600">Loading RFPs...</p>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="w-full min-h-screen px-3 py-2 flex items-center justify-center">
        <div className="flex flex-col items-center gap-2 text-center">
          <AlertCircle className="h-5 w-5 text-red-500" />
          <p className="text-red-600 font-medium">{error}</p>
          <Button
            onClick={() => window.location.reload()}
          >
            Retry
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="p-3">
      {actionError && (
        <div className="mb-2 flex items-center justify-between gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
          <span>{actionError}</span>
          <button onClick={() => setActionError(null)} className="text-red-500 hover:text-red-700">×</button>
        </div>
      )}
      {/* Stats with Export Button */}
      <div className="mb-2 flex items-start gap-2">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-2 flex-1">
          <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-gray-600">Active RFPs</p>
                <p className="text-xl font-semibold text-gray-900 mt-1">{stats.activeRFPs}</p>
              </div>
              <FileText className="h-4 w-4 text-gray-400" />
            </div>
          </div>

          <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-gray-600">Under Review</p>
                <p className="text-xl font-semibold text-gray-900 mt-1">{stats.underReview}</p>
              </div>
              <Filter className="h-4 w-4 text-gray-400" />
            </div>
          </div>

          <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-gray-600">Won RFPs</p>
                <p className="text-xl font-semibold text-gray-900 mt-1">{stats.won}</p>
              </div>
              <CheckCircle className="h-4 w-4 text-gray-400" />
            </div>
          </div>

          <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-gray-600">Win Rate</p>
                <p className="text-xl font-semibold text-gray-900 mt-1">{stats.winRate}%</p>
              </div>
              <Award className="h-4 w-4 text-gray-400" />
            </div>
          </div>
        </div>

        <Button
          onClick={handleExport}
          className="flex-shrink-0"
        >
          <Download />
          <span>Export</span>
        </Button>
        <Button
          variant="outline"
          onClick={() => router.push('/sales/rfp/create')}
          className="flex-shrink-0"
        >
          <span>Register RFP</span>
        </Button>
      </div>

      {/* Filters */}
      <div className="bg-white rounded-lg p-3">
          <div className="grid grid-cols-1 md:grid-cols-4 gap-2">
            <div className="md:col-span-2">
              <div className="relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 w-4 h-4" />
                <input
                  type="text"
                  placeholder="Search by RFP number, client, or project..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="h-8 w-full pl-8 rounded border border-gray-300 px-2 text-sm"
                />
              </div>
            </div>

            <div>
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
              >
                {statusOptions.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <select
                value={industryFilter}
                onChange={(e) => setIndustryFilter(e.target.value)}
                className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
              >
                {industryOptions.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>

        {/* Table */}
        <div className="bg-white rounded-lg overflow-hidden">
          <div className="overflow-x-auto overflow-y-auto max-h-[calc(100vh-24rem)]">
            <DataGrid search={false}>
              <thead>
                <tr>
                  <th>
                    RFP Number
                  </th>
                  <th>
                    Client Name
                  </th>
                  <th>
                    Project Title
                  </th>
                  <th>
                    Industry
                  </th>
                  <th>
                    Submission Date
                  </th>
                  <th>
                    Closing Date
                  </th>
                  <th>
                    Estimated Value
                  </th>
                  <th>
                    Status
                  </th>
                  <th>
                    Sales Owner
                  </th>
                  <th>
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody>
                {filteredRFPs.map((rfp) => (
                  <tr key={rfp.id}>
                    <td>
                      <span className="font-medium text-gray-900">{rfp.rfpNumber}</span>
                    </td>
                    <td>
                      <span className="text-gray-900">{rfp.clientName}</span>
                    </td>
                    <td>
                      <span className="text-gray-900">{rfp.projectTitle}</span>
                    </td>
                    <td>
                      <span className="text-gray-600 capitalize">{rfp.industry}</span>
                    </td>
                    <td>
                      <span className="text-gray-600">
                        {dateText(rfp.submissionDate, 'en-IN')}
                      </span>
                    </td>
                    <td>
                      <span className="text-gray-600">
                        {dateText(rfp.closingDate, 'en-IN')}
                      </span>
                    </td>
                    <td>
                      <span className="font-medium text-gray-900">
                        ₹{((Number(rfp.estimatedValue) || 0) / 100000).toFixed(2)}L
                      </span>
                    </td>
                    <td>
                      <span
                        className={`px-1.5 py-0.5 inline-flex text-xs leading-5 font-semibold rounded border ${
                          statusColors[rfp.status]
                        }`}
                      >
                        {(rfp.status ?? '').replace('_', ' ').toUpperCase()}
                      </span>
                    </td>
                    <td>
                      <span className="text-gray-900">{rfp.salesOwner}</span>
                    </td>
                    <td>
                      <div className="flex items-center gap-2">
                        <Button
                          variant="ghost"
                          size="icon"
                          onClick={() => handleView(rfp.id)}
                          className="h-7 w-7"
                        >
                          <Eye />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          onClick={() => handleEdit(rfp.id)}
                          className="h-7 w-7"
                        >
                          <Edit2 />
                        </Button>
                        {rfp.status === 'draft' && (
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => handleSubmit(rfp.id)}
                            disabled={submittingId === rfp.id}
                          >
                            {submittingId === rfp.id ? (
                              <Loader2 className="w-4 h-4 animate-spin" />
                            ) : (
                              <Send className="w-4 h-4" />
                            )}
                          </Button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </DataGrid>
          </div>

          {/* Pagination */}
        </div>
    </div>
  );
}
