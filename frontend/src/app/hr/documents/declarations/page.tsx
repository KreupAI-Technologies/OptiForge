'use client';

import { Button } from '@/components/ui/button';
import { dateText } from '@/lib/date-text';
import { useState, useMemo, useEffect } from 'react';
import { FileSignature, Plus, Edit, CheckCircle, Clock, AlertCircle } from 'lucide-react';
import apiClient from '@/lib/api-client';
import { AttachmentsService } from '@/services/attachments.service';
import { HrComplianceDocsService } from '@/services/hr-compliance-docs.service';
import { compactMoney, currencySign, sharedCurrency } from '@/lib/currency';

interface Declaration {
  id: string;
  declarationType: string;
  financialYear: string;
  submittedOn: string;
  status: 'draft' | 'submitted' | 'approved' | 'rejected';
  amount?: number;
  proofStatus?: 'pending' | 'submitted' | 'verified';
  approvedBy?: string;
  approvedOn?: string;
  remarks?: string;
  meta?: Record<string, unknown>; currency?: string;
}

export default function DeclarationsPage() {
  const [selectedFY, setSelectedFY] = useState('2025-26');
  const [selectedStatus, setSelectedStatus] = useState('all');
  const [loadedDeclarations, setLoadedDeclarations] = useState<Declaration[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [editing, setEditing] = useState<Declaration | null>(null);
  const [editForm, setEditForm] = useState<{ declarationType: string; financialYear: string; amount: number }>({ declarationType: '', financialYear: '', amount: 0 });
  const [isSaving, setIsSaving] = useState(false);
  const [showAddForm, setShowAddForm] = useState(false);
  const [isCreating, setIsCreating] = useState(false);
  const emptyAddForm = { declarationType: '', financialYear: '2025-26', amount: '' };
  const [addForm, setAddForm] = useState({ ...emptyAddForm });

  const handleCreate = async () => {
    setIsCreating(true);
    setLoadError(null);
    try {
      await HrComplianceDocsService.createDocument({
        docCategory: 'declaration',
        documentType: addForm.declarationType,
        title: addForm.declarationType,
        status: 'draft',
        meta: {
          financialYear: addForm.financialYear,
          amount: addForm.amount ? Number(addForm.amount) : 0,
          proofStatus: 'pending',
        },
      });
      await load();
      setAddForm({ ...emptyAddForm });
      setShowAddForm(false);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Failed to create declaration');
    } finally {
      setIsCreating(false);
    }
  };

  const openEdit = (dec: Declaration) => {
    setEditing(dec);
    setEditForm({
      declarationType: dec.declarationType,
      financialYear: dec.financialYear,
      amount: dec.amount ?? 0,
    });
  };

  const [uploadingId, setUploadingId] = useState<string | null>(null);
  // Attach the investment proof to the declaration; HR verifies it later.
  const uploadProof = async (dec: Declaration, file: File) => {
    setUploadingId(dec.id);
    try {
      const attachment = await AttachmentsService.upload(file, 'hr-document', dec.id);
      await apiClient.put(`/hr/documents/${dec.id}`, {
        fileName: file.name,
        fileUrl: AttachmentsService.downloadUrl(attachment.id),
        meta: { ...(dec.meta ?? {}), proofStatus: 'submitted', proofUploadedOn: new Date().toISOString().slice(0, 10) },
      });
      setLoadedDeclarations(prev => prev.map(d => d.id === dec.id ? { ...d, proofStatus: 'submitted' } : d));
      setLoadError(null);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Failed to upload the proof');
    } finally {
      setUploadingId(null);
    }
  };

  const saveEdit = async () => {
    if (!editing) return;
    setIsSaving(true);
    try {
      await apiClient.put(`/hr/documents/${editing.id}`, {
        documentType: editForm.declarationType,
        title: editForm.declarationType,
        meta: { ...(editing.meta ?? {}), financialYear: editForm.financialYear, amount: Number(editForm.amount) || 0 },
      });
      setLoadedDeclarations(prev => prev.map(d => d.id === editing.id ? { ...d, ...editForm } : d));
      setEditing(null);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Failed to update declaration');
    } finally {
      setIsSaving(false);
    }
  };

  const load = async () => {
    setIsLoading(true);
    setLoadError(null);
    try {
      const rows = await HrComplianceDocsService.getDocuments('declaration');
      const mapped: Declaration[] = rows.map((row) => {
        const meta = (row.meta || {}) as any;
        return {
          id: String(row.id),
          declarationType: row.documentType ?? '',
          financialYear: meta.financialYear ?? '',
          submittedOn: row.uploadedOn ?? '',
          status: (row.status ?? 'draft') as Declaration['status'],
          amount: Number(meta.amount ?? 0),
          proofStatus: (meta.proofStatus ?? 'pending') as Declaration['proofStatus'],
          approvedBy: row.verifiedBy ?? '',
          approvedOn: row.verifiedOn ?? '',
          remarks: row.remarks ?? '',
          meta, currency: meta.currency,
        };
      });
      setLoadedDeclarations(mapped);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Failed to load declarations');
      setLoadedDeclarations([]);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const filteredDeclarations = useMemo(() => {
    return loadedDeclarations.filter(dec => {
      const matchesFY = selectedFY === 'all' || dec.financialYear === selectedFY;
      const matchesStatus = selectedStatus === 'all' || dec.status === selectedStatus;
      return matchesFY && matchesStatus;
    });
  }, [selectedFY, selectedStatus, loadedDeclarations]);

  const stats = {
    total: loadedDeclarations.filter(d => d.financialYear === selectedFY).length,
    approved: loadedDeclarations.filter(d => d.financialYear === selectedFY && d.status === 'approved').length,
    submitted: loadedDeclarations.filter(d => d.financialYear === selectedFY && d.status === 'submitted').length,
    draft: loadedDeclarations.filter(d => d.financialYear === selectedFY && d.status === 'draft').length,
    totalAmount: loadedDeclarations
      .filter(d => d.financialYear === selectedFY && d.status === 'approved')
      .reduce((sum, d) => sum + (d.amount || 0), 0)
  };

  const statusColors = {
    draft: 'bg-gray-100 text-gray-700',
    submitted: 'bg-yellow-100 text-yellow-700',
    approved: 'bg-green-100 text-green-700',
    rejected: 'bg-red-100 text-red-700'
  };

  const proofStatusColors = {
    pending: 'bg-gray-100 text-gray-700',
    submitted: 'bg-blue-100 text-blue-700',
    verified: 'bg-green-100 text-green-700'
  };

  return (
    <div className="p-3">
      <div className="flex items-center justify-between mb-2">
        <div>
          <h1 className="text-xl font-semibold text-gray-900">Tax Declarations</h1>
          <p className="text-sm text-gray-600 mt-1">Manage your tax saving investment declarations</p>
        </div>
        <Button
          onClick={() => setShowAddForm(true)}
        >
          <Plus />
          New Declaration
        </Button>
      </div>

      {isLoading && (
        <div className="mb-2 flex items-center gap-2 rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-sm text-blue-700">
          <div className="h-4 w-4 animate-spin rounded-full border-2 border-blue-300 border-t-blue-600" />
          Loading declarations…
        </div>
      )}
      {loadError && !isLoading && (
        <div className="mb-2 flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
          <AlertCircle className="h-4 w-4" />
          {loadError}
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-5 gap-2 mb-2">
        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-gray-600">Total Declarations</p>
              <p className="text-xl font-semibold text-gray-900 mt-1">{stats.total}</p>
            </div>
            <FileSignature className="h-4 w-4 text-gray-400" />
          </div>
        </div>

        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-gray-600">Approved</p>
              <p className="text-xl font-semibold text-gray-900 mt-1">{stats.approved}</p>
            </div>
            <CheckCircle className="h-4 w-4 text-gray-400" />
          </div>
        </div>

        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-gray-600">Pending</p>
              <p className="text-xl font-semibold text-gray-900 mt-1">{stats.submitted}</p>
            </div>
            <Clock className="h-4 w-4 text-gray-400" />
          </div>
        </div>

        <div className="bg-white rounded-lg p-3 border border-gray-200">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-gray-600">Draft</p>
              <p className="text-xl font-semibold text-gray-900 mt-1">{stats.draft}</p>
            </div>
          </div>
        </div>

        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-gray-600">Declared Amount</p>
              <p className="text-xl font-semibold text-gray-900 mt-1">{compactMoney(stats.totalAmount, sharedCurrency(loadedDeclarations))}</p>
            </div>
          </div>
        </div>
      </div>

      <div className="bg-white rounded-lg border border-gray-200 p-3 mb-3">
        <div className="flex flex-col md:flex-row gap-2">
          <div className="flex-1">
            <label className="block text-sm font-medium text-gray-700 mb-1">Financial Year</label>
            <select
              value={selectedFY}
              onChange={(e) => setSelectedFY(e.target.value)}
              className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
            >
              <option value="2025-26">FY 2025-26</option>
              <option value="2024-25">FY 2024-25</option>
              <option value="2023-24">FY 2023-24</option>
            </select>
          </div>
          <div className="flex-1">
            <label className="block text-sm font-medium text-gray-700 mb-1">Status</label>
            <select
              value={selectedStatus}
              onChange={(e) => setSelectedStatus(e.target.value)}
              className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
            >
              <option value="all">All Status</option>
              <option value="draft">Draft</option>
              <option value="submitted">Submitted</option>
              <option value="approved">Approved</option>
              <option value="rejected">Rejected</option>
            </select>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-2">
        {filteredDeclarations.map(dec => (
          <div key={dec.id} className="bg-white rounded-lg border border-gray-200 p-3">
            <div className="flex items-start justify-between mb-2">
              <div className="flex-1">
                <div className="flex items-center gap-3 mb-2">
                  <h3 className="text-sm font-semibold text-gray-900">{dec.declarationType}</h3>
                  <span className={`px-1.5 py-0.5 text-xs font-semibold rounded ${statusColors[dec.status]}`}>
                    {(dec.status ?? '').charAt(0).toUpperCase() + (dec.status ?? '').slice(1).replace('_', ' ')}
                  </span>
                  {dec.proofStatus && (
                    <span className={`px-1.5 py-0.5 text-xs font-semibold rounded ${proofStatusColors[dec.proofStatus]}`}>
                      Proof: {(dec.proofStatus ?? '').charAt(0).toUpperCase() + (dec.proofStatus ?? '').slice(1)}
                    </span>
                  )}
                </div>
                <p className="text-sm text-gray-600">FY {dec.financialYear}</p>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-2 mb-2">
              <div>
                <p className="text-xs text-gray-500 font-medium mb-1">Declared Amount</p>
                <p className="text-base font-semibold text-blue-600">{currencySign(dec.currency)}{dec.amount?.toLocaleString('en-IN')}</p>
              </div>
              <div>
                <p className="text-xs text-gray-500 font-medium mb-1">Submitted On</p>
                <p className="text-sm font-semibold text-gray-900">
                  {dateText(dec.submittedOn, 'en-IN')}
                </p>
              </div>
              {dec.approvedBy && (
                <div>
                  <p className="text-xs text-gray-500 font-medium mb-1">Approved By</p>
                  <p className="text-sm font-semibold text-gray-900">{dec.approvedBy}</p>
                  <p className="text-xs text-gray-500">{dateText(dec.approvedOn!, 'en-IN')}</p>
                </div>
              )}
            </div>

            {dec.remarks && (
              <div className="bg-gray-50 border border-gray-200 rounded p-3 mb-2">
                <p className="text-xs text-gray-500 font-medium mb-1">Remarks</p>
                <p className="text-sm text-gray-700">{dec.remarks}</p>
              </div>
            )}

            <div className="flex gap-2 pt-3 border-t border-gray-200">
              {dec.status === 'draft' && (
                <Button
                  variant="ghost"
                  onClick={() => openEdit(dec)}
                >
                  <Edit />
                  Edit & Submit
                </Button>
              )}
              {dec.status !== 'draft' && dec.status !== 'rejected' && dec.proofStatus !== 'verified' && (
                <label className="flex cursor-pointer items-center gap-2 px-4 py-2 text-green-600 hover:bg-green-50 rounded-lg font-medium text-sm">
                  {uploadingId === dec.id ? 'Uploading…' : dec.proofStatus === 'submitted' ? 'Replace Proof' : 'Upload Proof'}
                  <input
                    type="file"
                    accept=".pdf,.jpg,.jpeg,.png"
                    className="hidden"
                    disabled={uploadingId === dec.id}
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      e.target.value = '';
                      if (file) uploadProof(dec, file);
                    }}
                  />
                </label>
              )}
            </div>
          </div>
        ))}
      </div>

      {filteredDeclarations.length === 0 && (
        <div className="text-center py-6 bg-white rounded-lg border border-gray-200">
          <FileSignature className="h-5 w-5 text-gray-400 mb-2" />
          <h3 className="text-sm font-semibold text-gray-900 mb-2">No declarations found</h3>
          <p className="text-gray-600">No declarations match the selected filters</p>
        </div>
      )}

      <div className="bg-blue-50 border border-blue-200 rounded-lg p-3 mt-3">
        <h3 className="font-semibold text-blue-900 mb-2 flex items-center gap-2">
          <AlertCircle className="h-4 w-4" />
          Tax Declaration Guidelines
        </h3>
        <ul className="text-sm text-blue-800 space-y-1 ml-7">
          <li>• <strong>Section 80C</strong>: PPF, ELSS, Life Insurance, NSC - Max ₹1,50,000</li>
          <li>• <strong>Section 80D</strong>: Health Insurance Premium - Max ₹25,000 (₹50,000 for senior citizens)</li>
          <li>• <strong>Section 24(b)</strong>: Home Loan Interest - Max ₹2,00,000</li>
          <li>• <strong>Section 80CCD(1B)</strong>: NPS Additional - Max ₹50,000</li>
          <li>• <strong>HRA</strong>: House Rent Allowance as per actual rent paid</li>
          <li>• Declarations must be submitted by April 30th for the financial year</li>
          <li>• Investment proofs must be submitted before January 31st</li>
          <li>• Failure to submit proofs will result in TDS recovery in salary</li>
        </ul>
      </div>

      {editing && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-gray-950/40 p-3">
          <div className="w-full max-w-md rounded-lg bg-white p-3">
            <h2 className="mb-2 text-base font-semibold text-gray-900">Edit Declaration</h2>
            <div className="space-y-3">
              <div>
                <label className="mb-1 block text-sm font-medium text-gray-700">Declaration Type</label>
                <input
                  type="text"
                  value={editForm.declarationType}
                  onChange={(e) => setEditForm(f => ({ ...f, declarationType: e.target.value }))}
                  className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-sm font-medium text-gray-700">Financial Year</label>
                <input
                  type="text"
                  value={editForm.financialYear}
                  onChange={(e) => setEditForm(f => ({ ...f, financialYear: e.target.value }))}
                  className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-sm font-medium text-gray-700">Declared Amount</label>
                <input
                  type="number"
                  value={editForm.amount}
                  onChange={(e) => setEditForm(f => ({ ...f, amount: Number(e.target.value) }))}
                  className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                />
              </div>
            </div>
            <div className="mt-3 flex justify-end gap-2">
              <Button
                variant="outline"
                onClick={() => setEditing(null)}
                disabled={isSaving}
              >
                Cancel
              </Button>
              <Button
                onClick={saveEdit}
                disabled={isSaving}
              >
                {isSaving ? 'Saving…' : 'Save'}
              </Button>
            </div>
          </div>
        </div>
      )}

      {showAddForm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-gray-950/40 p-3">
          <div className="w-full max-w-md rounded-lg bg-white p-3">
            <h2 className="mb-2 text-base font-semibold text-gray-900">New Declaration</h2>
            <div className="space-y-3">
              <div>
                <label className="mb-1 block text-sm font-medium text-gray-700">Declaration Type</label>
                <input type="text" value={addForm.declarationType} onChange={(e) => setAddForm(f => ({ ...f, declarationType: e.target.value }))} placeholder="e.g., Section 80C" className="h-8 w-full rounded border border-gray-300 px-2 text-sm" />
              </div>
              <div>
                <label className="mb-1 block text-sm font-medium text-gray-700">Financial Year</label>
                <select value={addForm.financialYear} onChange={(e) => setAddForm(f => ({ ...f, financialYear: e.target.value }))} className="h-8 w-full rounded border border-gray-300 px-2 text-sm">
                  <option value="2025-26">FY 2025-26</option>
                  <option value="2024-25">FY 2024-25</option>
                  <option value="2023-24">FY 2023-24</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block text-sm font-medium text-gray-700">Declared Amount</label>
                <input type="number" value={addForm.amount} onChange={(e) => setAddForm(f => ({ ...f, amount: e.target.value }))} className="h-8 w-full rounded border border-gray-300 px-2 text-sm" />
              </div>
            </div>
            <div className="mt-3 flex justify-end gap-2">
              <Button variant="outline" onClick={() => { setAddForm({ ...emptyAddForm }); setShowAddForm(false); }} disabled={isCreating}>Cancel</Button>
              <Button onClick={handleCreate} disabled={isCreating || !addForm.declarationType.trim()}>{isCreating ? 'Saving…' : 'Save'}</Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
