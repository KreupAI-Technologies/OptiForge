'use client';

import { Button } from '@/components/ui/button';
import { dateText } from '@/lib/date-text';
import { useState, useMemo, useEffect, useCallback } from 'react';
import { FileCheck, Search, CheckCircle, Download, Eye, Upload } from 'lucide-react';
import { HrComplianceDocsService, ComplianceLicense } from '@/services/hr-compliance-docs.service';
import { openUrl } from '@/lib/safe-url';

interface Certificate {
  id: string;
  certificateName: string;
  certificateNumber: string;
  issuingAuthority: string;
  category: 'compliance' | 'training' | 'inspection' | 'audit' | 'other';
  issueDate: string;
  validUntil?: string;
  status: 'valid' | 'expired' | 'pending_verification';
  location: string;
  relatedLicense?: string;
  documentUrl?: string;
  verifiedBy?: string;
  verificationDate?: string;
  remarks?: string;
}

export default function Page() {
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('all');
  const [selectedStatus, setSelectedStatus] = useState('all');
  const [certificates, setCertificates] = useState<Certificate[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setLoading(true);
      const rows = await HrComplianceDocsService.getLicenses('certificate');
      const mapped: Certificate[] = rows.map((r: ComplianceLicense) => ({
        id: r.id,
        certificateName: r.name || '',
        certificateNumber: r.number || '',
        issuingAuthority: r.authority || '',
        category: (r.category as Certificate['category']) || 'other',
        issueDate: r.issueDate || '',
        validUntil: r.validUntil,
        status: (r.status as Certificate['status']) || 'valid',
        location: r.location || '',
        relatedLicense: r.relatedLicense,
        documentUrl: r.documentUrl,
        verifiedBy: r.verifiedBy,
        verificationDate: r.verificationDate,
        remarks: r.remarks,
      }));
      setCertificates(mapped);
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load certificates');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const [showAdd, setShowAdd] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState<{ name: string; number: string; authority: string; issueDate: string; validUntil: string; status: string; documentUrl: string; verifiedBy: string }>({
    name: '', number: '', authority: '', issueDate: '', validUntil: '', status: 'valid', documentUrl: '', verifiedBy: '',
  });

  const handleSave = async () => {
    try {
      setSaving(true);
      await HrComplianceDocsService.createLicense({
        recordType: 'certificate',
        name: form.name,
        number: form.number || undefined,
        authority: form.authority || undefined,
        issueDate: form.issueDate || undefined,
        validUntil: form.validUntil || undefined,
        status: form.status || undefined,
        documentUrl: form.documentUrl || undefined,
        verifiedBy: form.verifiedBy || undefined,
      });
      setShowAdd(false);
      setForm({ name: '', number: '', authority: '', issueDate: '', validUntil: '', status: 'valid', documentUrl: '', verifiedBy: '' });
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to add certificate');
    } finally {
      setSaving(false);
    }
  };

  const sourceCertificates = certificates;

  const filteredCertificates = useMemo(() => {
    return sourceCertificates.filter(cert => {
      const matchesSearch = (cert.certificateName ?? '').toLowerCase().includes(searchTerm.toLowerCase()) ||
                           (cert.certificateNumber ?? '').toLowerCase().includes(searchTerm.toLowerCase()) ||
                           (cert.issuingAuthority ?? '').toLowerCase().includes(searchTerm.toLowerCase());
      const matchesCategory = selectedCategory === 'all' || cert.category === selectedCategory;
      const matchesStatus = selectedStatus === 'all' || cert.status === selectedStatus;
      return matchesSearch && matchesCategory && matchesStatus;
    });
  }, [searchTerm, selectedCategory, selectedStatus, sourceCertificates]);

  const stats = {
    total: sourceCertificates.length,
    valid: sourceCertificates.filter(c => c.status === 'valid').length,
    expired: sourceCertificates.filter(c => c.status === 'expired').length,
    pending: sourceCertificates.filter(c => c.status === 'pending_verification').length
  };

  const statusColors = {
    valid: 'bg-green-100 text-green-700 border-green-300',
    expired: 'bg-red-100 text-red-700 border-red-300',
    pending_verification: 'bg-yellow-100 text-yellow-700 border-yellow-300'
  };

  const categoryColors = {
    compliance: 'bg-blue-100 text-blue-700',
    training: 'bg-purple-100 text-purple-700',
    inspection: 'bg-orange-100 text-orange-700',
    audit: 'bg-teal-100 text-teal-700',
    other: 'bg-gray-100 text-gray-700'
  };

  return (
    <div className="p-3">
      <div className="mb-2 flex items-start justify-between">
        <div>
          <h1 className="text-xl font-semibold text-gray-900 flex items-center gap-2">
            <FileCheck className="h-4 w-4 text-green-600" />
            Compliance Certificates
          </h1>
          <p className="text-sm text-gray-600 mt-1">Repository of compliance, inspection, and certification documents</p>
        </div>
        <Button
          onClick={() => setShowAdd(true)}
        >
          Add Certificate
        </Button>
      </div>

      {loading && (
        <div className="mb-2 text-sm text-gray-500">Loading certificates…</div>
      )}
      {error && (
        <div className="mb-2 text-sm text-red-600 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
          {error} — showing sample data.
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-4 gap-2 mb-2">
        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs font-semibold text-gray-600">Total Certificates</p>
              <p className="text-xl font-semibold text-gray-900 mt-1">{stats.total}</p>
              <p className="text-xs text-gray-600 mt-1">All categories</p>
            </div>
            <FileCheck className="h-4 w-4 text-gray-400" />
          </div>
        </div>

        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs font-semibold text-gray-600">Valid</p>
              <p className="text-xl font-semibold text-gray-900 mt-1">{stats.valid}</p>
              <p className="text-xs text-gray-600 mt-1">Currently valid</p>
            </div>
            <CheckCircle className="h-4 w-4 text-gray-400" />
          </div>
        </div>

        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs font-semibold text-gray-600">Expired</p>
              <p className="text-xl font-semibold text-gray-900 mt-1">{stats.expired}</p>
              <p className="text-xs text-gray-600 mt-1">Need renewal</p>
            </div>
            <FileCheck className="h-4 w-4 text-gray-400" />
          </div>
        </div>

        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs font-semibold text-gray-600">Pending</p>
              <p className="text-xl font-semibold text-gray-900 mt-1">{stats.pending}</p>
              <p className="text-xs text-gray-600 mt-1">Verification</p>
            </div>
            <Upload className="h-4 w-4 text-gray-400" />
          </div>
        </div>
      </div>

      <div className="bg-white rounded-lg border border-gray-200 p-3 mb-3">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
          <div className="relative">
            <label className="block text-sm font-medium text-gray-700 mb-1">Search</label>
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Search certificates..."
                className="h-8 w-full pl-8 rounded border border-gray-300 px-2 text-sm"
              />
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Category</label>
            <select value={selectedCategory} onChange={(e) => setSelectedCategory(e.target.value)} className="h-8 w-full rounded border border-gray-300 px-2 text-sm">
              <option value="all">All Categories</option>
              <option value="compliance">Compliance</option>
              <option value="training">Training</option>
              <option value="inspection">Inspection</option>
              <option value="audit">Audit</option>
              <option value="other">Other</option>
            </select>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Status</label>
            <select value={selectedStatus} onChange={(e) => setSelectedStatus(e.target.value)} className="h-8 w-full rounded border border-gray-300 px-2 text-sm">
              <option value="all">All Status</option>
              <option value="valid">Valid</option>
              <option value="expired">Expired</option>
              <option value="pending_verification">Pending Verification</option>
            </select>
          </div>
        </div>
      </div>

      <div className="space-y-2">
        {filteredCertificates.length > 0 ? (
          filteredCertificates.map((certificate) => (
            <div key={certificate.id} className="bg-white rounded-lg border border-gray-200 p-3">
              <div className="flex items-start justify-between mb-2">
                <div className="flex-1">
                  <div className="flex items-center gap-3 mb-2">
                    <h3 className="text-sm font-semibold text-gray-900">{certificate.certificateName}</h3>
                    <span className={`px-1.5 py-0.5 text-xs font-semibold rounded border-2 flex items-center gap-1 ${statusColors[certificate.status]}`}>
                      <CheckCircle className="h-3 w-3" />
                      {(certificate.status ?? '').replace('_', ' ').toUpperCase()}
                    </span>
                    <span className={`px-2 py-1 text-xs font-medium rounded ${categoryColors[certificate.category]}`}>
                      {(certificate.category ?? '').toUpperCase()}
                    </span>
                  </div>
                  <p className="text-sm text-gray-700 font-medium">Certificate No: {certificate.certificateNumber}</p>
                  <p className="text-xs text-gray-600">Issuing Authority: {certificate.issuingAuthority}</p>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-4 gap-2 mb-2">
                <div className="bg-gray-50 rounded-lg p-3">
                  <p className="text-xs text-gray-600 font-medium mb-1">Issue Date</p>
                  <p className="text-sm font-semibold text-gray-900">
                    {dateText(certificate.issueDate, 'en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}
                  </p>
                </div>
                {certificate.validUntil && (
                  <div className="bg-gray-50 rounded-lg p-3">
                    <p className="text-xs text-gray-600 font-medium mb-1">Valid Until</p>
                    <p className="text-sm font-semibold text-gray-900">
                      {dateText(certificate.validUntil, 'en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}
                    </p>
                  </div>
                )}
                <div className="bg-gray-50 rounded-lg p-3">
                  <p className="text-xs text-gray-600 font-medium mb-1">Location</p>
                  <p className="text-sm font-semibold text-gray-900">{certificate.location}</p>
                </div>
                {certificate.verifiedBy && (
                  <div className="bg-gray-50 rounded-lg p-3">
                    <p className="text-xs text-gray-600 font-medium mb-1">Verified By</p>
                    <p className="text-sm font-semibold text-gray-900">{certificate.verifiedBy}</p>
                  </div>
                )}
              </div>

              {certificate.relatedLicense && (
                <div className="bg-blue-50 rounded-lg p-3 border border-blue-200 mb-2">
                  <p className="text-xs text-blue-600 font-medium mb-1">Related License</p>
                  <p className="text-sm text-blue-900">{certificate.relatedLicense}</p>
                </div>
              )}

              {certificate.remarks && (
                <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-3 mb-2">
                  <p className="text-xs text-yellow-600 font-medium mb-1">Remarks</p>
                  <p className="text-sm text-yellow-900">{certificate.remarks}</p>
                </div>
              )}

              <div className="flex gap-2">
                <Button
                  onClick={() => certificate.documentUrl && openUrl(certificate.documentUrl, '_blank', 'noopener,noreferrer')}
                  disabled={!certificate.documentUrl}
                >
                  <Eye />
                  View Certificate
                </Button>
                <Button
                  variant="outline"
                  onClick={() => certificate.documentUrl && openUrl(certificate.documentUrl, '_blank', 'noopener,noreferrer')}
                  disabled={!certificate.documentUrl}
                >
                  <Download />
                  Download
                </Button>
              </div>
            </div>
          ))
        ) : (
          <div className="text-center py-6 bg-white rounded-lg border border-gray-200">
            <FileCheck className="h-5 w-5 text-gray-400 mb-2" />
            <h3 className="text-sm font-semibold text-gray-900 mb-2">No certificates found</h3>
            <p className="text-gray-600">No certificates match the selected filters</p>
          </div>
        )}
      </div>

      {showAdd && (
        <div className="fixed inset-0 bg-gray-950/40 flex items-center justify-center z-50 p-3">
          <div className="bg-white rounded-lg w-full max-w-lg max-h-[90vh] overflow-y-auto p-3">
            <h2 className="text-base font-semibold text-gray-900 mb-2">Add Certificate</h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Name</label>
                <input type="text" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className="h-8 w-full rounded border border-gray-300 px-2 text-sm" />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Certificate Number</label>
                <input type="text" value={form.number} onChange={(e) => setForm({ ...form, number: e.target.value })} className="h-8 w-full rounded border border-gray-300 px-2 text-sm" />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Authority</label>
                <input type="text" value={form.authority} onChange={(e) => setForm({ ...form, authority: e.target.value })} className="h-8 w-full rounded border border-gray-300 px-2 text-sm" />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Verified By</label>
                <input type="text" value={form.verifiedBy} onChange={(e) => setForm({ ...form, verifiedBy: e.target.value })} className="h-8 w-full rounded border border-gray-300 px-2 text-sm" />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Issue Date</label>
                <input type="date" value={form.issueDate} onChange={(e) => setForm({ ...form, issueDate: e.target.value })} className="h-8 w-full rounded border border-gray-300 px-2 text-sm" />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Valid Until</label>
                <input type="date" value={form.validUntil} onChange={(e) => setForm({ ...form, validUntil: e.target.value })} className="h-8 w-full rounded border border-gray-300 px-2 text-sm" />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Status</label>
                <select value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })} className="h-8 w-full rounded border border-gray-300 px-2 text-sm">
                  <option value="valid">Valid</option>
                  <option value="expired">Expired</option>
                  <option value="pending_verification">Pending Verification</option>
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Document URL</label>
                <input type="text" value={form.documentUrl} onChange={(e) => setForm({ ...form, documentUrl: e.target.value })} className="h-8 w-full rounded border border-gray-300 px-2 text-sm" />
              </div>
            </div>
            <div className="flex justify-end gap-2 mt-3">
              <Button variant="outline" onClick={() => setShowAdd(false)}>Cancel</Button>
              <Button onClick={handleSave} disabled={saving}>{saving ? 'Saving...' : 'Save'}</Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
