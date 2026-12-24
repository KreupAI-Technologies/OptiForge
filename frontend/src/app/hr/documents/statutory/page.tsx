'use client';

import { Button } from '@/components/ui/button';
import { dateText } from '@/lib/date-text';
import { useState, useMemo, useEffect } from 'react';
import { FileCheck, Upload, Download, Eye, CheckCircle, XCircle, Clock, AlertCircle } from 'lucide-react';
import { HrComplianceDocsService } from '@/services/hr-compliance-docs.service';
import { DocumentManagementService } from '@/services/document-management.service';
import { openUrl } from '@/lib/safe-url';
import { lookup } from '@/lib/lookup';

interface StatutoryDocument {
  id: string;
  documentType: string;
  formNumber: string;
  documentName: string;
  uanNumber?: string;
  esicNumber?: string;
  uploadedOn: string;
  status: 'verified' | 'pending' | 'rejected';
  fileSize: string;
  fileName: string;
  fileUrl?: string;
  verifiedBy?: string;
  verifiedOn?: string;
  remarks?: string;
}

export default function StatutoryDocumentsPage() {
  const [selectedType, setSelectedType] = useState('all');
  const [selectedStatus, setSelectedStatus] = useState('all');
  const [loadedDocuments, setLoadedDocuments] = useState<StatutoryDocument[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [showUploadForm, setShowUploadForm] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const emptyForm = {
    documentType: '',
    formNumber: '',
    documentName: '',
    uanNumber: '',
    esicNumber: '',
  };
  const [form, setForm] = useState({ ...emptyForm });
  const [file, setFile] = useState<File | null>(null);

  const load = async () => {
    setIsLoading(true);
    setLoadError(null);
    try {
      const rows = await HrComplianceDocsService.getDocuments('statutory');
      const mapped: StatutoryDocument[] = rows.map((row) => {
        const meta = (row.meta || {}) as any;
        return {
          id: String(row.id),
          documentType: row.documentType ?? '',
          formNumber: row.documentNumber ?? '',
          documentName: row.title ?? '',
          uanNumber: meta.uanNumber ?? '',
          esicNumber: meta.esicNumber ?? '',
          uploadedOn: row.uploadedOn ?? '',
          status: (row.status ?? 'pending') as StatutoryDocument['status'],
          fileSize: row.fileSize ?? '',
          fileName: row.fileName ?? '',
          fileUrl: row.fileUrl,
          verifiedBy: row.verifiedBy ?? '',
          verifiedOn: row.verifiedOn ?? '',
          remarks: row.remarks ?? '',
        };
      });
      setLoadedDocuments(mapped);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Failed to load statutory documents');
      setLoadedDocuments([]);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const handleCreate = async () => {
    if (!file) return;
    setIsSaving(true);
    setLoadError(null);
    try {
      await HrComplianceDocsService.uploadDocumentFile(file, {
        docCategory: 'statutory',
        documentType: form.documentType,
        documentNumber: form.formNumber,
        title: form.documentName,
        status: 'pending',
        meta: {
          uanNumber: form.uanNumber,
          esicNumber: form.esicNumber,
        },
      });
      await load();
      setForm({ ...emptyForm });
      setFile(null);
      setShowUploadForm(false);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Failed to create document');
    } finally {
      setIsSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    if (!window.confirm('Delete this document?')) return;
    try {
      await DocumentManagementService.deleteEmployeeDocument(id);
      setLoadedDocuments(prev => prev.filter(d => d.id !== id));
    } catch (e) {
      setLoadError(e instanceof Error ? e.message : 'Failed to delete document');
    }
  };

  const filteredDocuments = useMemo(() => {
    return loadedDocuments.filter(doc => {
      const matchesType = selectedType === 'all' || doc.documentType === selectedType;
      const matchesStatus = selectedStatus === 'all' || doc.status === selectedStatus;
      return matchesType && matchesStatus;
    });
  }, [selectedType, selectedStatus, loadedDocuments]);

  const documentTypes = ['all', ...Array.from(new Set(loadedDocuments.map(d => d.documentType)))];

  const stats = {
    total: loadedDocuments.length,
    verified: loadedDocuments.filter(d => d.status === 'verified').length,
    pending: loadedDocuments.filter(d => d.status === 'pending').length,
    rejected: loadedDocuments.filter(d => d.status === 'rejected').length
  };

  const statusColors = {
    verified: 'bg-green-100 text-green-700',
    pending: 'bg-yellow-100 text-yellow-700',
    rejected: 'bg-red-100 text-red-700'
  };

  const statusIcons = {
    verified: CheckCircle,
    pending: Clock,
    rejected: XCircle
  };

  return (
    <div className="p-3">
      <div className="mb-2">
        <h1 className="text-xl font-semibold text-gray-900">Statutory Documents</h1>
        <p className="text-sm text-gray-600 mt-1">Manage PF, ESI, and other statutory compliance documents</p>
      </div>

      {isLoading && (
        <div className="mb-2 flex items-center gap-2 rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-sm text-blue-700">
          <div className="h-4 w-4 animate-spin rounded-full border-2 border-blue-300 border-t-blue-600" />
          Loading statutory documents…
        </div>
      )}
      {loadError && !isLoading && (
        <div className="mb-2 flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
          <AlertCircle className="h-4 w-4" />
          {loadError}
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-4 gap-2 mb-2">
        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-gray-600">Total Documents</p>
              <p className="text-xl font-semibold text-gray-900 mt-1">{stats.total}</p>
            </div>
            <FileCheck className="h-4 w-4 text-gray-400" />
          </div>
        </div>

        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-gray-600">Verified</p>
              <p className="text-xl font-semibold text-gray-900 mt-1">{stats.verified}</p>
            </div>
            <CheckCircle className="h-4 w-4 text-gray-400" />
          </div>
        </div>

        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-gray-600">Pending</p>
              <p className="text-xl font-semibold text-gray-900 mt-1">{stats.pending}</p>
            </div>
            <Clock className="h-4 w-4 text-gray-400" />
          </div>
        </div>

        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-gray-600">Rejected</p>
              <p className="text-xl font-semibold text-gray-900 mt-1">{stats.rejected}</p>
            </div>
            <XCircle className="h-4 w-4 text-gray-400" />
          </div>
        </div>
      </div>

      <div className="bg-white rounded-lg border border-gray-200 p-3 mb-3">
        <div className="flex flex-col md:flex-row gap-2">
          <div className="flex-1">
            <label className="block text-sm font-medium text-gray-700 mb-1">Document Type</label>
            <select
              value={selectedType}
              onChange={(e) => setSelectedType(e.target.value)}
              className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
            >
              {documentTypes.map(type => (
                <option key={type} value={type}>
                  {type === 'all' ? 'All Document Types' : type}
                </option>
              ))}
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
              <option value="verified">Verified</option>
              <option value="pending">Pending</option>
              <option value="rejected">Rejected</option>
            </select>
          </div>
          <div className="flex items-end">
            <Button
              onClick={() => setShowUploadForm(true)}
              className="w-full md:w-auto"
            >
              <Upload />
              Upload New
            </Button>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-2">
        {filteredDocuments.map(doc => {
          const StatusIcon = lookup(statusIcons, doc.status);

          return (
            <div key={doc.id} className="bg-white rounded-lg border border-gray-200 p-3">
              <div className="flex items-start justify-between mb-2">
                <div className="flex-1">
                  <div className="flex items-center gap-3 mb-2">
                    <h3 className="text-sm font-semibold text-gray-900">{doc.documentType}</h3>
                    <span className={`px-1.5 py-0.5 text-xs font-semibold rounded flex items-center gap-1 ${statusColors[doc.status]}`}>
                      <StatusIcon className="h-3 w-3" />
                      {(doc.status ?? '').charAt(0).toUpperCase() + (doc.status ?? '').slice(1)}
                    </span>
                  </div>
                  <p className="text-md font-semibold text-gray-800">{doc.documentName}</p>
                  <p className="text-sm text-gray-600 mt-1">{doc.fileName} • {doc.fileSize}</p>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-2 mb-2">
                <div>
                  <p className="text-xs text-gray-500 font-medium mb-1">Form Number</p>
                  <p className="text-sm font-semibold text-gray-900">{doc.formNumber}</p>
                </div>
                {doc.uanNumber && (
                  <div>
                    <p className="text-xs text-gray-500 font-medium mb-1">UAN Number</p>
                    <p className="text-sm font-semibold text-teal-600">{doc.uanNumber}</p>
                  </div>
                )}
                {doc.esicNumber && (
                  <div>
                    <p className="text-xs text-gray-500 font-medium mb-1">ESIC Number</p>
                    <p className="text-sm font-semibold text-teal-600">{doc.esicNumber}</p>
                  </div>
                )}
                <div>
                  <p className="text-xs text-gray-500 font-medium mb-1">Uploaded On</p>
                  <p className="text-sm font-semibold text-gray-900">
                    {dateText(doc.uploadedOn, 'en-IN')}
                  </p>
                </div>
              </div>

              {doc.status === 'verified' && doc.verifiedBy && (
                <div className="bg-green-50 border border-green-200 rounded p-3 mb-2">
                  <div className="flex items-center gap-2 text-green-800 text-sm">
                    <CheckCircle className="h-4 w-4" />
                    <span>Verified by <strong>{doc.verifiedBy}</strong> on {dateText(doc.verifiedOn!, 'en-IN')}</span>
                  </div>
                </div>
              )}

              {doc.remarks && (
                <div className="bg-gray-50 border border-gray-200 rounded p-3 mb-2">
                  <p className="text-xs text-gray-500 font-medium mb-1">Remarks</p>
                  <p className="text-sm text-gray-700">{doc.remarks}</p>
                </div>
              )}

              <div className="flex gap-2 pt-3 border-t border-gray-200">
                <Button variant="ghost" onClick={() => doc.fileUrl && openUrl(doc.fileUrl, '_blank')} disabled={!doc.fileUrl} title={doc.fileUrl ? 'View document' : 'No file attached'}>
                  <Eye />
                  View
                </Button>
                <a href={doc.fileUrl || undefined} target="_blank" rel="noopener noreferrer" download={doc.fileName || undefined} aria-disabled={!doc.fileUrl} title={doc.fileUrl ? 'Download document' : 'No file attached'} className={`flex items-center gap-2 px-4 py-2 rounded-lg font-medium text-sm ${doc.fileUrl ? 'text-blue-600 hover:bg-blue-50' : 'text-gray-400 pointer-events-none opacity-40'}`}>
                  <Download className="h-4 w-4" />
                  Download
                </a>
                {doc.status === 'pending' && (
                  <Button
                    variant="ghost"
                    onClick={() => handleDelete(doc.id)}
                    className="text-red-700 ml-auto"
                  >
                    Delete
                  </Button>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {filteredDocuments.length === 0 && (
        <div className="text-center py-6 bg-white rounded-lg border border-gray-200">
          <FileCheck className="h-5 w-5 text-gray-400 mb-2" />
          <h3 className="text-sm font-semibold text-gray-900 mb-2">No documents found</h3>
          <p className="text-gray-600">No documents match the selected filters</p>
        </div>
      )}

      <div className="bg-teal-50 border border-teal-200 rounded-lg p-3 mt-3">
        <h3 className="font-semibold text-teal-900 mb-2 flex items-center gap-2">
          <AlertCircle className="h-4 w-4" />
          Statutory Document Requirements
        </h3>
        <ul className="text-sm text-teal-800 space-y-1 ml-7">
          <li>• <strong>PF Form 11</strong>: EPF member declaration form (mandatory for all employees)</li>
          <li>• <strong>PF Form 2</strong>: EPF & EPS nomination form</li>
          <li>• <strong>ESIC Form</strong>: ESI registration and nomination (for employees earning below ₹21,000/month)</li>
          <li>• <strong>Bank Details</strong>: Cancelled cheque or bank passbook first page</li>
          <li>• <strong>Professional Tax</strong>: PT enrollment certificate (state-specific)</li>
          <li>• All forms must be signed by employee with date</li>
          <li>• UAN and ESIC numbers must be accurate and verified</li>
          <li>• Upload documents in PDF format (Max size: 2MB per file)</li>
        </ul>
      </div>

      {showUploadForm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-gray-950/40 p-3">
          <div className="w-full max-w-lg rounded-lg bg-white p-3 max-h-[90vh] overflow-y-auto">
            <h2 className="mb-2 text-base font-semibold text-gray-900">Add Statutory Document</h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block text-sm font-medium text-gray-700">Document Type</label>
                <input type="text" value={form.documentType} onChange={(e) => setForm(f => ({ ...f, documentType: e.target.value }))} placeholder="e.g., PF Form 11" className="h-8 w-full rounded border border-gray-300 px-2 text-sm" />
              </div>
              <div>
                <label className="mb-1 block text-sm font-medium text-gray-700">Form Number</label>
                <input type="text" value={form.formNumber} onChange={(e) => setForm(f => ({ ...f, formNumber: e.target.value }))} className="h-8 w-full rounded border border-gray-300 px-2 text-sm" />
              </div>
              <div className="md:col-span-2">
                <label className="mb-1 block text-sm font-medium text-gray-700">Document Name</label>
                <input type="text" value={form.documentName} onChange={(e) => setForm(f => ({ ...f, documentName: e.target.value }))} className="h-8 w-full rounded border border-gray-300 px-2 text-sm" />
              </div>
              <div>
                <label className="mb-1 block text-sm font-medium text-gray-700">UAN Number (optional)</label>
                <input type="text" value={form.uanNumber} onChange={(e) => setForm(f => ({ ...f, uanNumber: e.target.value }))} className="h-8 w-full rounded border border-gray-300 px-2 text-sm" />
              </div>
              <div>
                <label className="mb-1 block text-sm font-medium text-gray-700">ESIC Number (optional)</label>
                <input type="text" value={form.esicNumber} onChange={(e) => setForm(f => ({ ...f, esicNumber: e.target.value }))} className="h-8 w-full rounded border border-gray-300 px-2 text-sm" />
              </div>
              <div className="md:col-span-2">
                <label className="mb-1 block text-sm font-medium text-gray-700">File</label>
                <input type="file" accept=".pdf,.jpg,.jpeg,.png" onChange={(e) => setFile(e.target.files?.[0] ?? null)} className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm" />
                {file && <p className="mt-1 text-xs text-gray-500">{file.name}</p>}
              </div>
            </div>
            <div className="mt-3 flex justify-end gap-2">
              <Button variant="outline" onClick={() => { setForm({ ...emptyForm }); setFile(null); setShowUploadForm(false); }} disabled={isSaving}>Cancel</Button>
              <Button onClick={handleCreate} disabled={isSaving || !form.documentType.trim() || !file}>{isSaving ? 'Saving…' : 'Save'}</Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
