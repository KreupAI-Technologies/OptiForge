'use client';

import { Button } from '@/components/ui/button';
import { dateText, daysLeftText } from '@/lib/date-text';
import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { Plus, Search, Eye, Edit, Send, Download, Copy, Trash2, FileText, Banknote, Clock, CheckCircle, XCircle, AlertCircle, Calendar, User } from 'lucide-react';
import { ConfirmDialog, useToast } from '@/components/ui';
import { crmService, asArray } from '@/services/crm.service';
import { downloadProposalPdf } from '@/lib/crm/document-pdf';
import { compactMoney, sharedCurrency } from '@/lib/currency';

interface Proposal {
  id: string;
  proposalNumber: string;
  title: string;
  customer: string;
  customerCompany: string;
  contactPerson: string;
  status: 'draft' | 'sent' | 'viewed' | 'accepted' | 'rejected' | 'expired' | 'negotiation';
  totalValue: number;
  sections: number;
  pages: number;
  submittedDate?: string;
  viewedDate?: string;
  respondedDate?: string;
  validUntil: string;
  probability: number;
  assignedTo: string;
  tags: string[];
  notes: string;
  attachments: number;
  lastActivity: string;
  createdDate: string; currency?: string;
}

const toProposal = (p: any): Proposal => ({
  id: String(p?.id ?? ''),
  proposalNumber: p?.proposalNumber ?? '',
  title: p?.title ?? '',
  customer: p?.customer ?? '',
  customerCompany: p?.customerCompany ?? '',
  contactPerson: p?.contactPerson ?? '',
  status: (p?.status ?? 'draft') as Proposal['status'],
  totalValue: Number(p?.totalValue ?? 0),
  sections: Number(p?.sections ?? 0),
  pages: Number(p?.pages ?? 0),
  submittedDate: p?.submittedDate ?? undefined,
  viewedDate: p?.viewedDate ?? undefined,
  respondedDate: p?.respondedDate ?? undefined,
  validUntil: p?.validUntil ?? '',
  probability: Number(p?.probability ?? 0),
  assignedTo: p?.assignedTo ?? '',
  tags: Array.isArray(p?.tags) ? p.tags : [],
  notes: p?.notes ?? '',
  attachments: Number(p?.attachments ?? 0),
  lastActivity: p?.lastActivity ?? '',
  createdDate: p?.createdDate ?? (p?.createdAt ?? ''), currency: p?.currency,
});

export default function ProposalsPage() {
  const router = useRouter();
  const { addToast } = useToast();
  const [proposals, setProposals] = useState<Proposal[]>([]);
  const [loadError, setLoadError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const data = await crmService.proposals.getAll();
        if (!active) return;
        const rows = asArray<any>(data);
        setProposals(
          rows.map(toProposal),
        );
      } catch (err) {
        if (active) setLoadError(err instanceof Error ? err.message : 'The proposals could not be loaded.');
      }
    })();
    return () => {
      active = false;
    };
  }, []);
  const [searchTerm, setSearchTerm] = useState('');
  const [filterStatus, setFilterStatus] = useState<'all' | 'draft' | 'sent' | 'viewed' | 'accepted' | 'rejected' | 'expired' | 'negotiation'>('all');
  const [sortBy, setSortBy] = useState<'date' | 'value' | 'probability'>('date');
  const [proposalToDelete, setProposalToDelete] = useState<Proposal | null>(null);
  const [showDeleteDialog, setShowDeleteDialog] = useState(false);

  const filteredProposals = proposals
    .filter(proposal => {
      const matchesSearch = (proposal.title ?? '').toLowerCase().includes(searchTerm.toLowerCase()) ||
                           (proposal.proposalNumber ?? '').toLowerCase().includes(searchTerm.toLowerCase()) ||
                           (proposal.customerCompany ?? '').toLowerCase().includes(searchTerm.toLowerCase()) ||
                           (proposal.tags ?? []).some(tag => tag.toLowerCase().includes(searchTerm.toLowerCase()));
      const matchesStatus = filterStatus === 'all' || proposal.status === filterStatus;
      return matchesSearch && matchesStatus;
    })
    .sort((a, b) => {
      switch (sortBy) {
        case 'value':
          return b.totalValue - a.totalValue;
        case 'probability':
          return b.probability - a.probability;
        case 'date':
        default:
          return new Date(b.createdDate).getTime() - new Date(a.createdDate).getTime();
      }
    });

  const stats = {
    totalProposals: proposals.length,
    totalValue: proposals.reduce((sum, p) => sum + (Number(p.totalValue) || 0), 0),
    accepted: proposals.filter(p => p.status === 'accepted').length,
    avgProbability: proposals.length > 0
      ? Math.round(proposals.reduce((sum, p) => sum + (Number(p.probability) || 0), 0) / (proposals.length || 1))
      : 0,
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'draft': return 'bg-gray-100 text-gray-700';
      case 'sent': return 'bg-blue-100 text-blue-700';
      case 'viewed': return 'bg-purple-100 text-purple-700';
      case 'accepted': return 'bg-green-100 text-green-700';
      case 'rejected': return 'bg-red-100 text-red-700';
      case 'expired': return 'bg-orange-100 text-orange-700';
      case 'negotiation': return 'bg-yellow-100 text-yellow-700';
      default: return 'bg-gray-100 text-gray-700';
    }
  };

  const getStatusIcon = (status: string) => {
    switch (status) {
      case 'draft': return <FileText className="w-4 h-4" />;
      case 'sent': return <Send className="w-4 h-4" />;
      case 'viewed': return <Eye className="w-4 h-4" />;
      case 'accepted': return <CheckCircle className="w-4 h-4" />;
      case 'rejected': return <XCircle className="w-4 h-4" />;
      case 'expired': return <Clock className="w-4 h-4" />;
      case 'negotiation': return <AlertCircle className="w-4 h-4" />;
      default: return <FileText className="w-4 h-4" />;
    }
  };

  const isExpiringSoon = (validUntil: string) => {
    const daysUntilExpiry = Math.ceil((new Date(validUntil).getTime() - new Date().getTime()) / (1000 * 60 * 60 * 24));
    return daysUntilExpiry <= 7 && daysUntilExpiry >= 0;
  };

  const handleCreateProposal = () => {
    router.push('/crm/proposals/create');
  };

  const handleViewProposal = (proposal: Proposal) => {
    router.push(`/crm/proposals/view/${proposal.id}`);
  };

  const handleEditProposal = (proposal: Proposal) => {
    router.push(`/crm/proposals/edit/${proposal.id}`);
  };

  const fail = (title: string, err: unknown) =>
    addToast({ title, message: err instanceof Error ? err.message : 'Please try again.', variant: 'error' });

  const handleDownloadProposal = (proposal: Proposal) => {
    downloadProposalPdf(proposal);
  };

  const handleCopyProposal = async (proposal: Proposal) => {
    try {
      const copy = toProposal(await crmService.proposals.duplicate(proposal.id));
      setProposals((prev) => [copy, ...prev]);
      addToast({ title: 'Proposal Copied', message: `${copy.proposalNumber} created as a draft`, variant: 'success' });
    } catch (err) {
      fail('Copy Failed', err);
    }
  };

  const handleSendProposal = async (proposal: Proposal) => {
    try {
      const sent = toProposal(await crmService.proposals.send(proposal.id));
      setProposals((prev) => prev.map((p) => (p.id === proposal.id ? sent : p)));
      addToast({ title: 'Proposal Sent', message: `${sent.proposalNumber} marked as sent`, variant: 'success' });
    } catch (err) {
      fail('Send Failed', err);
    }
  };

  const handleDeleteProposal = (proposal: Proposal) => {
    setProposalToDelete(proposal);
    setShowDeleteDialog(true);
  };

  const confirmDelete = async () => {
    if (!proposalToDelete) return;
    const id = proposalToDelete.id;
    try {
      await crmService.proposals.delete(id);
      setProposals((prev) => prev.filter(p => p.id !== id));
    } catch (err) {
      fail('Delete Failed', err);
    } finally {
      setShowDeleteDialog(false);
      setProposalToDelete(null);
    }
  };

  return (
    <div className="p-3">
      {loadError && (
        <div className="mb-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{loadError}</div>
      )}
      <div className="mb-3">
        <div className="flex justify-end mb-2">
          <Button
            onClick={handleCreateProposal}
          >
            <Plus />
            Create Proposal
          </Button>
        </div>

        {/* Statistics */}
        <div className="grid grid-cols-1 md:grid-cols-4 gap-2 mb-2">
          <div className="rounded-lg p-3 border border-gray-200 bg-white">
            <FileText className="w-5 h-5 mb-2" />
            <div className="text-xl font-semibold mb-1">{stats.totalProposals}</div>
            <div className="text-gray-600">Total Proposals</div>
          </div>

          <div className="rounded-lg p-3 border border-gray-200 bg-white">
            <Banknote className="w-5 h-5 mb-2" />
            <div className="text-xl font-semibold mb-1">{compactMoney(Number(stats.totalValue) || 0, sharedCurrency(proposals))}</div>
            <div className="text-gray-600">Total Value</div>
          </div>

          <div className="rounded-lg p-3 border border-gray-200 bg-white">
            <CheckCircle className="w-5 h-5 mb-2" />
            <div className="text-xl font-semibold mb-1">{stats.accepted}</div>
            <div className="text-gray-600">Accepted</div>
          </div>

          <div className="rounded-lg p-3 border border-gray-200 bg-white">
            <AlertCircle className="w-5 h-5 mb-2" />
            <div className="text-xl font-semibold mb-1">{stats.avgProbability}%</div>
            <div className="text-gray-600">Avg Probability</div>
          </div>
        </div>

        {/* Filters */}
        <div className="bg-white rounded-lg border border-gray-200 p-3 mb-3">
          <div className="flex gap-2 items-center">
            <div className="flex-1">
              <div className="relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 w-4 h-4" />
                <input
                  type="text"
                  placeholder="Search proposals..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="h-8 w-full pl-8 rounded border border-gray-300 px-2 text-sm"
                />
              </div>
            </div>

            <select
              value={filterStatus}
              onChange={(e) => setFilterStatus(e.target.value as any)}
              className="h-8 rounded border border-gray-300 px-2 text-sm"
            >
              <option value="all">All Status</option>
              <option value="draft">Draft</option>
              <option value="sent">Sent</option>
              <option value="viewed">Viewed</option>
              <option value="negotiation">Negotiation</option>
              <option value="accepted">Accepted</option>
              <option value="rejected">Rejected</option>
              <option value="expired">Expired</option>
            </select>

            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as any)}
              className="h-8 rounded border border-gray-300 px-2 text-sm"
            >
              <option value="date">Sort by Date</option>
              <option value="value">Sort by Value</option>
              <option value="probability">Sort by Probability</option>
            </select>
          </div>
        </div>
      </div>

      {/* Proposals List */}
      <div className="space-y-2">
        {filteredProposals.map((proposal) => {
          const expiringSoon = isExpiringSoon(proposal.validUntil);

          return (
            <div
              key={proposal.id}
              className={`bg-white rounded-lg border p-3 ${
                expiringSoon && proposal.status !== 'accepted' && proposal.status !== 'rejected' && proposal.status !== 'expired'
                  ? 'border-orange-300 bg-orange-50'
                  : 'border-gray-200'
              }`}
            >
              <div className="flex items-start justify-between mb-2">
                <div className="flex-1">
                  <div className="flex items-center gap-3 mb-2">
                    <h3 className="text-sm font-semibold text-gray-900">{proposal.title}</h3>
                    <span className={`flex items-center gap-1 px-1.5 py-0.5 rounded text-xs font-medium ${getStatusColor(proposal.status)}`}>
                      {getStatusIcon(proposal.status)}
                      {proposal.status}
                    </span>
                    {expiringSoon && proposal.status !== 'accepted' && proposal.status !== 'rejected' && proposal.status !== 'expired' && (
                      <span className="flex items-center gap-1 px-2 py-1 bg-orange-100 text-orange-700 rounded text-xs font-medium">
                        <AlertCircle className="w-3 h-3" />
                        Expiring Soon
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-2 text-sm text-gray-600">
                    <span className="font-medium">{proposal.proposalNumber}</span>
                    <span>•</span>
                    <span className="flex items-center gap-1">
                      <User className="w-4 h-4" />
                      {proposal.customerCompany}
                    </span>
                    <span>•</span>
                    <span>{proposal.contactPerson}</span>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <Button
                    variant="ghost"
                    onClick={() => handleViewProposal(proposal)}
                  >
                    <Eye />
                    <span>View</span>
                  </Button>
                  <Button
                    variant="ghost"
                    onClick={() => handleEditProposal(proposal)}
                  >
                    <Edit />
                    <span>Edit</span>
                  </Button>
                  <Button
                    variant="ghost"
                    onClick={() => handleDownloadProposal(proposal)}
                  >
                    <Download />
                    <span>Download</span>
                  </Button>
                  <Button
                    variant="ghost"
                    onClick={() => handleCopyProposal(proposal)}
                  >
                    <Copy />
                    <span>Copy</span>
                  </Button>
                  {proposal.status === 'draft' && (
                    <Button
                      onClick={() => handleSendProposal(proposal)}
                    >
                      <Send />
                      Send
                    </Button>
                  )}
                  <Button
                    variant="ghost"
                    onClick={() => handleDeleteProposal(proposal)}
                    className="text-red-700"
                  >
                    <Trash2 />
                    <span>Delete</span>
                  </Button>
                </div>
              </div>

              <div className="grid grid-cols-5 gap-2 mb-2">
                {/* Total Value */}
                <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
                  <div className="flex items-center gap-1 text-gray-600 mb-1">
                    <Banknote className="h-4 w-4 text-gray-400" />
                    <span className="text-xs font-medium">Total Value</span>
                  </div>
                  <div className="text-xl font-semibold text-gray-900">
                    {compactMoney(Number(proposal.totalValue) || 0, proposal.currency)}
                  </div>
                </div>

                {/* Probability */}
                <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
                  <div className="flex items-center gap-1 text-gray-600 mb-1">
                    <AlertCircle className="h-4 w-4 text-gray-400" />
                    <span className="text-xs font-medium">Win Probability</span>
                  </div>
                  <div className="text-xl font-semibold text-gray-900">{proposal.probability}%</div>
                  <div className="w-full bg-gray-100 rounded-full h-1.5 mt-2">
                    <div className="bg-purple-600 h-1.5 rounded-full" style={{ width: `${proposal.probability}%` }}></div>
                  </div>
                </div>

                {/* Document Details */}
                <div className="bg-white border border-gray-200 rounded-lg p-3">
                  <div className="flex items-center gap-1 text-blue-700 mb-1">
                    <FileText className="w-4 h-4" />
                    <span className="text-xs font-medium">Document</span>
                  </div>
                  <div className="text-sm font-medium text-blue-900">
                    {proposal.sections} sections
                  </div>
                  <div className="text-sm text-blue-700">{proposal.pages} pages</div>
                </div>

                {/* Valid Until */}
                <div className="bg-white border border-gray-200 rounded-lg p-3">
                  <div className="flex items-center gap-1 text-orange-700 mb-1">
                    <Calendar className="w-4 h-4" />
                    <span className="text-xs font-medium">Valid Until</span>
                  </div>
                  <div className="text-sm font-semibold text-orange-900">
                    {dateText(proposal.validUntil)}
                  </div>
                  <div className="text-xs text-orange-700">
                    {proposal.validUntil && daysLeftText(Math.ceil((new Date(proposal.validUntil).getTime() - Date.now()) / 86_400_000))}
                  </div>
                </div>

                {/* Assigned To */}
                <div className="bg-white border border-gray-200 rounded-lg p-3">
                  <div className="flex items-center gap-1 text-gray-700 mb-1">
                    <User className="w-4 h-4" />
                    <span className="text-xs font-medium">Assigned To</span>
                  </div>
                  <div className="text-sm font-medium text-gray-900">{proposal.assignedTo}</div>
                  <div className="text-xs text-gray-600">{proposal.attachments} attachments</div>
                </div>
              </div>

              {/* Timeline */}
              {(proposal.submittedDate || proposal.viewedDate || proposal.respondedDate) && (
                <div className="mb-2 pb-3 border-b border-gray-200">
                  <div className="text-xs font-medium text-gray-700 mb-2">Timeline:</div>
                  <div className="flex items-center gap-3 text-xs">
                    {proposal.submittedDate && (
                      <div className="flex items-center gap-2">
                        <Send className="w-3 h-3 text-blue-600" />
                        <span className="text-gray-600">Sent:</span>
                        <span className="font-medium">{dateText(proposal.submittedDate)}</span>
                      </div>
                    )}
                    {proposal.viewedDate && (
                      <div className="flex items-center gap-2">
                        <Eye className="w-3 h-3 text-purple-600" />
                        <span className="text-gray-600">Viewed:</span>
                        <span className="font-medium">{dateText(proposal.viewedDate)}</span>
                      </div>
                    )}
                    {proposal.respondedDate && (
                      <div className="flex items-center gap-2">
                        <CheckCircle className="w-3 h-3 text-green-600" />
                        <span className="text-gray-600">Responded:</span>
                        <span className="font-medium">{dateText(proposal.respondedDate)}</span>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* Tags */}
              <div className="flex flex-wrap gap-2 mb-2">
                {(proposal.tags ?? []).map((tag, index) => (
                  <span key={index} className="px-2 py-1 bg-blue-50 text-blue-700 rounded text-xs">
                    {tag}
                  </span>
                ))}
              </div>

              {/* Notes */}
              {proposal.notes && (
                <div className="bg-gray-50 rounded p-3 text-sm text-gray-700 border border-gray-200">
                  <span className="font-medium">Notes: </span>
                  {proposal.notes}
                </div>
              )}

              <div className="mt-3 pt-3 border-t border-gray-100 flex justify-between items-center text-xs text-gray-500">
                <span>Created: {dateText(proposal.createdDate)}</span>
                <span>Last Activity: {dateText(proposal.lastActivity)}</span>
              </div>
            </div>
          );
        })}
      </div>

      {filteredProposals.length === 0 && (
        <div className="text-center py-6 bg-white rounded-lg border border-gray-200">
          <FileText className="w-5 h-5 text-gray-400 mb-2" />
          <h3 className="text-sm font-medium text-gray-900 mb-2">No proposals found</h3>
          <p className="text-gray-600">Try adjusting your search or filters</p>
        </div>
      )}

      {/* Delete Confirmation Dialog */}
      {proposalToDelete && (
        <ConfirmDialog
          isOpen={showDeleteDialog}
          onClose={() => {
            setShowDeleteDialog(false);
            setProposalToDelete(null);
          }}
          onConfirm={confirmDelete}
          title="Delete Proposal"
          message={`Are you sure you want to delete ${proposalToDelete.proposalNumber} - "${proposalToDelete.title}"? This action cannot be undone.`}
          confirmLabel="Delete"
          variant="danger"
        />
      )}
    </div>
  );
}
