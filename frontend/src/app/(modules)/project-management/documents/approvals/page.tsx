'use client';

import { Button, buttonVariants } from '@/components/ui/button';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { projectManagementService } from '@/services/ProjectManagementService';
import { AttachmentsService } from '@/services/attachments.service';
import { apiErrorMessage, pmDocumentApprovals } from '@/services/pm-execution.service';
import {
  ArrowLeft,
  FileText,
  CheckCircle,
  Clock,
  XCircle,
  Send,
  User,
  Calendar,
  Mail,
  PenTool,
  AlertCircle,
  Download,
  Eye,
} from 'lucide-react';
import { openUrl } from '@/lib/safe-url';

interface ApprovalRequest {
  id: string;
  documentNumber: string;
  documentName: string;
  version: string;
  documentType: string;
  projectName: string;
  sentToClient: string;
  clientEmail: string;
  sentDate: string;
  dueDate: string;
  status: 'Pending' | 'Approved' | 'Rejected' | 'Expired';
  approvedBy?: string;
  approvalDate?: string;
  signatureUrl?: string;
  comments?: string;
  remindersSent: number;
  documentId?: string | null;
}

interface DocOption {
  id: string;
  documentNumber: string;
  documentName: string;
  version: string;
  projectName: string;
  attachmentId?: string | null;
}

const EMPTY_REQUEST = { documentId: '', sentToClient: '', clientEmail: '', dueDate: '', comments: '' };

export default function ClientApprovalsPage() {
  const [approvals, setApprovals] = useState<ApprovalRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState('All');
  const [showSignatureModal, setShowSignatureModal] = useState(false);
  const [selectedApproval, setSelectedApproval] = useState<ApprovalRequest | null>(null);

  const [docs, setDocs] = useState<DocOption[]>([]);
  const [notice, setNotice] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [showRequestModal, setShowRequestModal] = useState(false);
  const [requestForm, setRequestForm] = useState(EMPTY_REQUEST);
  const [decision, setDecision] = useState<{ approval: ApprovalRequest; kind: 'approve' | 'reject' } | null>(null);
  const [decisionComments, setDecisionComments] = useState('');

  const load = async () => {
    try {
      setLoading(true);
      const [rows, documents] = await Promise.all([
        pmDocumentApprovals.list(),
        projectManagementService.listPmDocuments(),
      ]);
      setApprovals(rows.map((r) => ({
        id: r.id,
        documentNumber: r.documentNumber || '',
        documentName: r.documentName || '',
        version: r.version || '',
        documentType: r.documentType || '',
        projectName: r.projectName || '',
        sentToClient: r.sentToClient || '',
        clientEmail: r.clientEmail || '',
        sentDate: r.sentDate || '',
        dueDate: r.dueDate || '',
        status: r.status || 'Pending',
        approvedBy: r.approvedBy,
        approvalDate: r.approvalDate,
        signatureUrl: r.signatureUrl,
        comments: r.comments,
        remindersSent: r.remindersSent ?? 0,
        documentId: r.documentId,
      })));
      setDocs((documents as any[]).filter((d) => d.documentType !== 'Folder').map((d) => ({
        id: String(d.id),
        documentNumber: d.documentNumber || '',
        documentName: d.documentName || '',
        version: d.version || '',
        projectName: d.projectName || '',
        attachmentId: d.attachmentId,
      })));
      setError(null);
    } catch (e) {
      setError(apiErrorMessage(e, 'Failed to load approval requests'));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(); }, []);

  const fileOf = (a: ApprovalRequest) => docs.find((d) => d.id === a.documentId)?.attachmentId || null;

  const run = async (id: string, fn: () => Promise<unknown>, done: string) => {
    setBusyId(id);
    setError(null);
    try {
      await fn();
      setNotice(done);
      await load();
      return true;
    } catch (e) {
      setError(apiErrorMessage(e));
      return false;
    } finally {
      setBusyId(null);
    }
  };

  const submitRequest = async () => {
    if (!requestForm.documentId || !requestForm.sentToClient || !requestForm.clientEmail) {
      setError('Choose a document and enter the approver name and e-mail.');
      return;
    }
    let emailed = true;
    const ok = await run('new', async () => {
      const r = await pmDocumentApprovals.request({
        documentId: requestForm.documentId,
        sentToClient: requestForm.sentToClient,
        clientEmail: requestForm.clientEmail,
        dueDate: requestForm.dueDate || undefined,
        comments: requestForm.comments || undefined,
      });
      emailed = r.emailSent !== false;
    }, 'Approval request sent.');
    if (ok) {
      setShowRequestModal(false);
      setRequestForm(EMPTY_REQUEST);
      if (!emailed) {
        // The request is recorded (and blocks a second one), so point at Remind to retry delivery.
        setNotice(null);
        setError(`Approval request recorded, but the e-mail to ${requestForm.clientEmail} could not be sent (check SMTP settings). Use Remind to retry.`);
      }
    }
  };

  const submitDecision = async () => {
    if (!decision) return;
    const { approval, kind } = decision;
    if (kind === 'reject' && !decisionComments.trim()) {
      setError('Give a reason for the rejection.');
      return;
    }
    const ok = await run(approval.id, () => kind === 'approve'
      ? pmDocumentApprovals.approve(approval.id, decisionComments || undefined)
      : pmDocumentApprovals.reject(approval.id, decisionComments), kind === 'approve' ? 'Approval recorded.' : 'Rejection recorded.');
    if (ok) { setDecision(null); setDecisionComments(''); }
  };

  const remind = (a: ApprovalRequest) => run(a.id, async () => {
    const r = await pmDocumentApprovals.remind(a.id);
    if (!r.emailSent) throw new Error('Reminder recorded, but the e-mail could not be sent (check SMTP settings).');
  }, `Reminder e-mailed to ${a.clientEmail}.`);

  const openFile = (a: ApprovalRequest, download: boolean) => {
    const id = fileOf(a);
    if (!id) return;
    const url = AttachmentsService.downloadUrl(id);
    if (download) {
      const link = document.createElement('a');
      link.href = url;
      link.download = a.documentName;
      link.click();
    } else {
      openUrl(url, '_blank', 'noopener');
    }
  };

  const downloadCertificate = (a: ApprovalRequest) => {
    const text = [
      'DOCUMENT APPROVAL CERTIFICATE',
      '',
      `Document:      ${a.documentName} (${a.documentNumber})`,
      `Version:       ${a.version}`,
      `Project:       ${a.projectName}`,
      `Status:        ${a.status}`,
      `Decided by:    ${a.approvedBy ?? ''}`,
      `Decision date: ${a.approvalDate ?? ''}`,
      `Approver mail: ${a.clientEmail}`,
      `Comments:      ${a.comments ?? ''}`,
      '',
      `Generated ${new Date().toISOString()}`,
    ].join('\n');
    const blob = new Blob([text], { type: 'text/plain' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = `approval-${a.documentNumber || a.id}.txt`;
    link.click();
    URL.revokeObjectURL(link.href);
  };

  const filteredApprovals = approvals.filter(
    (a) => statusFilter === 'All' || a.status === statusFilter
  );

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'Pending':
        return 'bg-yellow-100 text-yellow-800';
      case 'Approved':
        return 'bg-green-100 text-green-800';
      case 'Rejected':
        return 'bg-red-100 text-red-800';
      case 'Expired':
        return 'bg-gray-100 text-gray-800';
      default:
        return 'bg-gray-100 text-gray-800';
    }
  };

  const getStatusIcon = (status: string) => {
    switch (status) {
      case 'Pending':
        return <Clock className="w-4 h-4 text-yellow-600" />;
      case 'Approved':
        return <CheckCircle className="w-4 h-4 text-green-600" />;
      case 'Rejected':
        return <XCircle className="w-4 h-4 text-red-600" />;
      case 'Expired':
        return <AlertCircle className="w-4 h-4 text-gray-600" />;
      default:
        return null;
    }
  };

  const stats = {
    total: approvals.length,
    pending: approvals.filter((a) => a.status === 'Pending').length,
    approved: approvals.filter((a) => a.status === 'Approved').length,
    rejected: approvals.filter((a) => a.status === 'Rejected').length,
    expired: approvals.filter((a) => a.status === 'Expired').length,
  };

  return (
    <div className="w-full h-screen overflow-y-auto overflow-x-hidden">
      <div className="px-3 py-2 space-y-2">
        {error && (
          <div className="bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold px-3 py-2 rounded-lg">{error}</div>
        )}
        {notice && (
          <div className="bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs font-semibold px-3 py-2 rounded-lg flex justify-between">
            <span>{notice}</span>
            <button onClick={() => setNotice(null)} aria-label="Dismiss">✕</button>
          </div>
        )}
        {loading && (
          <div className="bg-slate-50 border border-slate-200 text-slate-500 text-xs font-semibold px-3 py-2 rounded-lg">Loading approvals…</div>
        )}
        {/* Header */}
        <div className="bg-white rounded-lg border border-gray-200 p-3">
          <div className="flex items-center justify-between mb-2">
            <div className="flex items-center gap-2">
              <Link
                href="/project-management/documents"
                className={buttonVariants({ variant: 'ghost', size: 'icon' })}
              >
                <ArrowLeft />
              </Link>
              <div>
                <h1 className="text-xl font-semibold text-gray-900">
                  Client Approvals & E-Signatures
                </h1>
                <p className="text-sm text-gray-600 mt-1">
                  Phase 2: Send documents for client approval and receive e-signatures
                </p>
              </div>
            </div>
            <Button
              onClick={() => { setRequestForm(EMPTY_REQUEST); setShowRequestModal(true); }}
            >
              <Send />
              Send for Approval
            </Button>
          </div>
        </div>

        {/* Statistics */}
        <div className="grid grid-cols-1 md:grid-cols-5 gap-2">
          <div className="bg-white p-3 rounded-lg border border-gray-200">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-gray-600">Total Requests</p>
                <p className="text-xl font-semibold text-gray-900">{stats.total}</p>
              </div>
              <FileText className="w-5 h-5 text-gray-600" />
            </div>
          </div>
          <div className="bg-white p-3 rounded-lg border border-gray-200">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-gray-600">Pending</p>
                <p className="text-xl font-semibold text-yellow-600">{stats.pending}</p>
              </div>
              <Clock className="w-5 h-5 text-yellow-600" />
            </div>
          </div>
          <div className="bg-white p-3 rounded-lg border border-gray-200">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-gray-600">Approved</p>
                <p className="text-xl font-semibold text-green-600">{stats.approved}</p>
              </div>
              <CheckCircle className="w-5 h-5 text-green-600" />
            </div>
          </div>
          <div className="bg-white p-3 rounded-lg border border-gray-200">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-gray-600">Rejected</p>
                <p className="text-xl font-semibold text-red-600">{stats.rejected}</p>
              </div>
              <XCircle className="w-5 h-5 text-red-600" />
            </div>
          </div>
          <div className="bg-white p-3 rounded-lg border border-gray-200">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-gray-600">Expired</p>
                <p className="text-xl font-semibold text-gray-600">{stats.expired}</p>
              </div>
              <AlertCircle className="w-5 h-5 text-gray-600" />
            </div>
          </div>
        </div>

        {/* Filter */}
        <div className="bg-white p-3 rounded-lg border border-gray-200">
          <div className="flex items-center gap-2">
            <label className="text-sm font-medium text-gray-700">Status:</label>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="h-8 rounded border border-gray-300 px-2 text-sm"
            >
              <option value="All">All Status</option>
              <option value="Pending">Pending</option>
              <option value="Approved">Approved</option>
              <option value="Rejected">Rejected</option>
              <option value="Expired">Expired</option>
            </select>
          </div>
        </div>

        {/* Approvals List */}
        <div className="bg-white rounded-lg border border-gray-200 overflow-hidden">
          <div className="px-3 py-2 border-b border-gray-200 bg-gray-50">
            <h2 className="text-base font-semibold text-gray-900">Approval Requests</h2>
          </div>
          <div className="divide-y divide-gray-200">
            {!loading && filteredApprovals.length === 0 && (
              <div className="p-3 text-center text-sm font-semibold text-gray-400">No approval requests found.</div>
            )}
            {filteredApprovals.map((approval) => (
              <div key={approval.id} className="p-3 hover:bg-gray-50">
                <div className="flex items-start justify-between">
                  <div className="flex-1">
                    <div className="flex items-center gap-3 mb-2">
                      {getStatusIcon(approval.status)}
                      <div>
                        <h3 className="text-sm font-semibold text-gray-900">
                          {approval.documentName}
                        </h3>
                        <p className="text-sm text-gray-600">
                          {approval.documentNumber} • {approval.projectName}
                        </p>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 md:grid-cols-4 gap-2 mb-2 text-sm">
                      <div>
                        <p className="text-xs text-gray-500">Sent To</p>
                        <p className="font-medium text-gray-900 flex items-center gap-1">
                          <User className="w-3 h-3" />
                          {approval.sentToClient}
                        </p>
                        <p className="text-xs text-gray-500 flex items-center gap-1 mt-0.5">
                          <Mail className="w-3 h-3" />
                          {approval.clientEmail}
                        </p>
                      </div>
                      <div>
                        <p className="text-xs text-gray-500">Sent Date</p>
                        <p className="font-medium text-gray-900 flex items-center gap-1">
                          <Calendar className="w-3 h-3" />
                          {approval.sentDate}
                        </p>
                      </div>
                      <div>
                        <p className="text-xs text-gray-500">Due Date</p>
                        <p className="font-medium text-gray-900 flex items-center gap-1">
                          <Calendar className="w-3 h-3" />
                          {approval.dueDate}
                        </p>
                      </div>
                      <div>
                        <p className="text-xs text-gray-500">Reminders Sent</p>
                        <p className="font-medium text-gray-900">{approval.remindersSent}</p>
                      </div>
                    </div>

                    {approval.approvalDate && (
                      <div className="mb-2">
                        <p className="text-sm text-gray-600">
                          {approval.status === 'Approved' ? 'Approved' : 'Rejected'} by{' '}
                          <span className="font-medium">{approval.approvedBy}</span> on{' '}
                          {approval.approvalDate}
                        </p>
                      </div>
                    )}

                    {approval.comments && (
                      <div className="bg-gray-50 border border-gray-200 rounded-lg p-3">
                        <p className="text-xs font-medium text-gray-900 mb-1">Client Comments:</p>
                        <p className="text-sm text-gray-700">{approval.comments}</p>
                      </div>
                    )}

                    {approval.signatureUrl && (
                      <div className="mt-3">
                        <button
                          onClick={() => {
                            setSelectedApproval(approval);
                            setShowSignatureModal(true);
                          }}
                          className="flex items-center gap-2 text-sm text-blue-600 hover:text-blue-700 font-medium"
                        >
                          <PenTool className="w-4 h-4" />
                          View E-Signature
                        </button>
                      </div>
                    )}
                  </div>

                  <div className="ml-6 flex flex-col items-end gap-3">
                    <span
                      className={`px-1.5 py-0.5 text-xs font-medium rounded ${getStatusColor(approval.status)}`}
                    >
                      {approval.status}
                    </span>
                    <div className="flex items-center gap-2">
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={() => openFile(approval, false)}
                        disabled={!fileOf(approval)}
                        title={fileOf(approval) ? 'View Document' : 'No file uploaded for this document'}
                      >
                        <Eye />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={() => openFile(approval, true)}
                        disabled={!fileOf(approval)}
                        title={fileOf(approval) ? 'Download' : 'No file uploaded for this document'}
                      >
                        <Download />
                      </Button>
                      {approval.status === 'Pending' && (
                        <>
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => remind(approval)}
                            disabled={busyId === approval.id}
                          >
                            <Send />
                            Remind
                          </Button>
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => { setDecisionComments(''); setDecision({ approval, kind: 'approve' }); }}
                            disabled={busyId === approval.id}
                          >
                            <CheckCircle />
                            Approve
                          </Button>
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => { setDecisionComments(''); setDecision({ approval, kind: 'reject' }); }}
                            disabled={busyId === approval.id}
                            className="text-red-700"
                          >
                            <XCircle />
                            Reject
                          </Button>
                        </>
                      )}
                      {approval.status !== 'Pending' && approval.approvalDate && (
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => { setSelectedApproval(approval); setShowSignatureModal(true); }}
                        >
                          <PenTool />
                          Record
                        </Button>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* E-Signature Modal */}
        {showSignatureModal && selectedApproval && (
          <div className="fixed inset-0 bg-gray-950/40 flex items-center justify-center z-50">
            <div className="bg-white rounded-lg p-3 max-w-2xl w-full mx-3">
              <div className="flex items-center justify-between mb-2">
                <h2 className="text-base font-semibold text-gray-900">Client E-Signature</h2>
                <Button
                  variant="ghost"
                  onClick={() => setShowSignatureModal(false)}
                >
                  ✕
                </Button>
              </div>

              <div className="space-y-2">
                <div className="grid grid-cols-2 gap-2 text-sm">
                  <div>
                    <p className="text-gray-600">Document:</p>
                    <p className="font-medium text-gray-900">{selectedApproval.documentName}</p>
                  </div>
                  <div>
                    <p className="text-gray-600">Approved By:</p>
                    <p className="font-medium text-gray-900">{selectedApproval.approvedBy}</p>
                  </div>
                  <div>
                    <p className="text-gray-600">Approval Date:</p>
                    <p className="font-medium text-gray-900">{selectedApproval.approvalDate}</p>
                  </div>
                  <div>
                    <p className="text-gray-600">Email:</p>
                    <p className="font-medium text-gray-900">{selectedApproval.clientEmail}</p>
                  </div>
                </div>

                <div className="border-2 border-gray-300 rounded-lg p-3 bg-gray-50">
                  <p className="text-xs text-gray-500 mb-2">Digital Signature:</p>
                  <div className="bg-white border-2 border-blue-600 rounded-lg p-3 text-center">
                    <p className="text-xl font-signature text-blue-600">
                      {selectedApproval.approvedBy}
                    </p>
                    <p className="text-xs text-gray-500 mt-2">Digitally signed on {selectedApproval.approvalDate}</p>
                    <div className="mt-3 flex items-center justify-center gap-2 text-xs text-green-600">
                      <CheckCircle className="w-4 h-4" />
                      Verified Signature
                    </div>
                  </div>
                </div>

                {selectedApproval.comments && (
                  <div>
                    <p className="text-sm font-medium text-gray-900 mb-1">Comments:</p>
                    <p className="text-sm text-gray-700 bg-gray-50 border border-gray-200 rounded-lg p-3">
                      {selectedApproval.comments}
                    </p>
                  </div>
                )}
              </div>

              <div className="mt-3 flex justify-end gap-3">
                <Button
                  variant="outline"
                  onClick={() => setShowSignatureModal(false)}
                >
                  Close
                </Button>
                <Button
                  onClick={() => downloadCertificate(selectedApproval)}
                >
                  <Download />
                  Download Certificate
                </Button>
              </div>
            </div>
          </div>
        )}

        {/* Send for Approval Modal */}
        {showRequestModal && (
          <div className="fixed inset-0 bg-gray-950/40 flex items-center justify-center z-50">
            <div className="bg-white rounded-lg p-3 max-w-lg w-full mx-3 space-y-3">
              <h2 className="text-base font-semibold text-gray-900">Send for Approval</h2>
              {error && <p className="text-sm text-red-600">{error}</p>}
              <label className="block text-sm font-medium text-gray-700">
                Document
                <select
                  value={requestForm.documentId}
                  onChange={(e) => setRequestForm({ ...requestForm, documentId: e.target.value })}
                  className="h-8 mt-1 w-full rounded border border-gray-300 px-2 text-sm"
                >
                  <option value="">Select a document…</option>
                  {docs.map((d) => (
                    <option key={d.id} value={d.id}>{d.documentNumber} {d.documentName} {d.version ? `(v${d.version})` : ''}</option>
                  ))}
                </select>
              </label>
              <label className="block text-sm font-medium text-gray-700">
                Approver name
                <input value={requestForm.sentToClient} onChange={(e) => setRequestForm({ ...requestForm, sentToClient: e.target.value })} className="h-8 mt-1 w-full rounded border border-gray-300 px-2 text-sm" />
              </label>
              <label className="block text-sm font-medium text-gray-700">
                Approver e-mail
                <input type="email" value={requestForm.clientEmail} onChange={(e) => setRequestForm({ ...requestForm, clientEmail: e.target.value })} className="h-8 mt-1 w-full rounded border border-gray-300 px-2 text-sm" />
              </label>
              <label className="block text-sm font-medium text-gray-700">
                Due date
                <input type="date" value={requestForm.dueDate} onChange={(e) => setRequestForm({ ...requestForm, dueDate: e.target.value })} className="h-8 mt-1 w-full rounded border border-gray-300 px-2 text-sm" />
              </label>
              <label className="block text-sm font-medium text-gray-700">
                Message
                <textarea value={requestForm.comments} onChange={(e) => setRequestForm({ ...requestForm, comments: e.target.value })} rows={2} className="py-1.5 mt-1 w-full rounded border border-gray-300 px-2 text-sm" />
              </label>
              <div className="flex justify-end gap-2">
                <Button variant="outline" onClick={() => setShowRequestModal(false)}>Cancel</Button>
                <Button onClick={submitRequest} disabled={busyId === 'new'}>
                  {busyId === 'new' ? 'Sending…' : 'Send'}
                </Button>
              </div>
            </div>
          </div>
        )}

        {/* Approve / Reject Modal */}
        {decision && (
          <div className="fixed inset-0 bg-gray-950/40 flex items-center justify-center z-50">
            <div className="bg-white rounded-lg p-3 max-w-lg w-full mx-3 space-y-3">
              <h2 className="text-base font-semibold text-gray-900">
                {decision.kind === 'approve' ? 'Approve' : 'Reject'} {decision.approval.documentName}
              </h2>
              <p className="text-xs text-gray-500">
                The person who sent the request cannot record its decision; another user must.
              </p>
              {error && <p className="text-sm text-red-600">{error}</p>}
              <label className="block text-sm font-medium text-gray-700">
                {decision.kind === 'approve' ? 'Comments (optional)' : 'Reason for rejection'}
                <textarea value={decisionComments} onChange={(e) => setDecisionComments(e.target.value)} rows={3} className="py-1.5 mt-1 w-full rounded border border-gray-300 px-2 text-sm" />
              </label>
              <div className="flex justify-end gap-2">
                <Button variant="outline" onClick={() => setDecision(null)}>Cancel</Button>
                <button
                  onClick={submitDecision}
                  disabled={busyId === decision.approval.id}
                  className={`px-4 py-2 text-white rounded-lg disabled:opacity-50 ${decision.kind === 'approve' ? 'bg-green-600 hover:bg-green-700' : 'bg-red-600 hover:bg-red-700'}`}
                >
                  {decision.kind === 'approve' ? 'Approve' : 'Reject'}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Info Box */}
        <div className="bg-blue-50 border border-blue-200 rounded-lg p-3">
          <div className="flex items-start gap-3">
            <AlertCircle className="w-4 h-4 text-blue-600 mt-0.5" />
            <div>
              <h3 className="text-sm font-medium text-blue-900">About Client Approvals</h3>
              <p className="text-sm text-blue-700 mt-1">
                Steps 2.7-2.8: Send drawings and specifications to clients for approval via email.
                Clients can review, provide comments, and sign electronically. System tracks approval
                status, reminders, and maintains digital signature records.
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
