'use client';

import { useState, useMemo, useEffect, useCallback } from 'react';
import { Award, Search, CheckCircle, AlertCircle, Clock, FileText, Download } from 'lucide-react';
import { HRComplianceService } from '@/services/hr-compliance.service';
import { HrComplianceDocsService, ComplianceLicense } from '@/services/hr-compliance-docs.service';
import { neutralizeCsvFormulas } from '@/lib/csv';
import { openUrl } from '@/lib/safe-url';
import { lookup } from '@/lib/lookup';

interface License {
  id: string;
  licenseName: string;
  licenseNumber: string;
  authority: string;
  category: 'labor' | 'factory' | 'safety' | 'environmental' | 'other';
  issueDate: string;
  expiryDate: string;
  status: 'active' | 'expiring_soon' | 'expired' | 'pending_renewal';
  location: string;
  applicableTo: string;
  renewalFrequency: 'annual' | 'biennial' | '3_years' | '5_years' | 'lifetime';
  lastRenewalDate?: string;
  contactPerson: string;
  remarks?: string;
}

export default function Page() {
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('all');
  const [selectedStatus, setSelectedStatus] = useState('all');
  const [licenses, setLicenses] = useState<License[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setLoading(true);
      const rows = await HrComplianceDocsService.getLicenses('license');
      const mapped: License[] = rows.map((r: ComplianceLicense) => ({
        id: r.id,
        licenseName: r.name || '',
        licenseNumber: r.number || '',
        authority: r.authority || '',
        category: (r.category as License['category']) || 'other',
        issueDate: r.issueDate || '',
        expiryDate: r.expiryDate || '',
        status: (r.status === 'renewal_in_progress' ? 'pending_renewal' : (r.status as License['status'])) || 'active',
        location: r.location || '',
        applicableTo: r.applicableTo || '',
        renewalFrequency: (r.renewalFrequency as License['renewalFrequency']) || 'annual',
        lastRenewalDate: r.lastRenewalDate,
        contactPerson: r.contactPerson || '',
        remarks: r.remarks,
      }));
      setLicenses(mapped);
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load licenses');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const [showAdd, setShowAdd] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState<{ name: string; number: string; authority: string; category: string; issueDate: string; expiryDate: string; status: string; location: string }>({
    name: '', number: '', authority: '', category: 'labor', issueDate: '', expiryDate: '', status: 'active', location: '',
  });

  const handleSave = async () => {
    try {
      setSaving(true);
      await HrComplianceDocsService.createLicense({
        recordType: 'license',
        name: form.name,
        number: form.number || undefined,
        authority: form.authority || undefined,
        category: form.category || undefined,
        issueDate: form.issueDate || undefined,
        expiryDate: form.expiryDate || undefined,
        status: form.status || undefined,
        location: form.location || undefined,
      });
      setShowAdd(false);
      setForm({ name: '', number: '', authority: '', category: 'labor', issueDate: '', expiryDate: '', status: 'active', location: '' });
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to add license');
    } finally {
      setSaving(false);
    }
  };

  const handleInitiateRenewal = async (id: string) => {
    try {
      setUpdatingId(id);
      await HRComplianceService.startLicenceRenewal(id, {});
      setLicenses(prev => prev.map(l => l.id === id ? { ...l, status: 'pending_renewal' as License['status'] } : l));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to initiate renewal');
    } finally {
      setUpdatingId(null);
    }
  };

  const sourceLicenses = licenses;
  const [detailLicense, setDetailLicense] = useState<License | null>(null);

  const handleDownloadLicense = (license: License) => {
    const url = (license as any).documentUrl || (license as any).fileUrl || (license as any).url;
    if (url) {
      openUrl(url, '_blank');
      return;
    }
    const escape = (v: string) => `"${(v ?? '').replace(/"/g, '""')}"`;
    const headers = ['License Name', 'License Number', 'Authority', 'Category', 'Issue Date', 'Expiry Date', 'Status', 'Location', 'Applicable To', 'Contact Person'];
    const row = [license.licenseName, license.licenseNumber, license.authority, license.category, license.issueDate, license.expiryDate, license.status, license.location, license.applicableTo, license.contactPerson];
    const csv = [headers.map(escape).join(','), row.map(escape).join(',')].join('\n');
    const blob = new Blob([neutralizeCsvFormulas(csv)], { type: 'text/csv;charset=utf-8;' });
    const blobUrl = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = blobUrl;
    a.download = `license-${license.licenseNumber || license.licenseName || license.id}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(blobUrl);
  };

  const filteredLicenses = useMemo(() => {
    return sourceLicenses.filter(license => {
      const matchesSearch = (license.licenseName ?? '').toLowerCase().includes(searchTerm.toLowerCase()) ||
                           (license.licenseNumber ?? '').toLowerCase().includes(searchTerm.toLowerCase()) ||
                           (license.authority ?? '').toLowerCase().includes(searchTerm.toLowerCase());
      const matchesCategory = selectedCategory === 'all' || license.category === selectedCategory;
      const matchesStatus = selectedStatus === 'all' || license.status === selectedStatus;
      return matchesSearch && matchesCategory && matchesStatus;
    });
  }, [searchTerm, selectedCategory, selectedStatus, sourceLicenses]);

  const stats = {
    total: sourceLicenses.length,
    active: sourceLicenses.filter(l => l.status === 'active').length,
    expiringSoon: sourceLicenses.filter(l => l.status === 'expiring_soon').length,
    expired: sourceLicenses.filter(l => l.status === 'expired').length
  };

  const statusColors = {
    active: 'bg-green-100 text-green-700 border-green-300',
    expiring_soon: 'bg-yellow-100 text-yellow-700 border-yellow-300',
    expired: 'bg-red-100 text-red-700 border-red-300',
    pending_renewal: 'bg-orange-100 text-orange-700 border-orange-300'
  };

  const statusIcons = {
    active: CheckCircle,
    expiring_soon: Clock,
    expired: AlertCircle,
    pending_renewal: Clock
  };

  const categoryColors = {
    labor: 'bg-blue-100 text-blue-700',
    factory: 'bg-purple-100 text-purple-700',
    safety: 'bg-red-100 text-red-700',
    environmental: 'bg-green-100 text-green-700',
    other: 'bg-gray-100 text-gray-700'
  };

  const getDaysUntilExpiry = (expiryDate: string) => {
    const days = Math.floor((new Date(expiryDate).getTime() - new Date().getTime()) / (1000 * 60 * 60 * 24));
    return days;
  };

  return (
    <div className="w-full h-full px-3 py-2">
      <div className="mb-3 flex items-start justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 flex items-center gap-2">
            <Award className="h-6 w-6 text-amber-600" />
            License Master
          </h1>
          <p className="text-sm text-gray-600 mt-1">Centralized repository of all compliance licenses and registrations</p>
        </div>
        <button
          onClick={() => setShowAdd(true)}
          className="px-4 py-2 bg-amber-600 text-white rounded-lg hover:bg-amber-700 text-sm font-medium"
        >
          Add License
        </button>
      </div>

      {loading && (
        <div className="mb-3 text-sm text-gray-500">Loading licenses…</div>
      )}
      {error && (
        <div className="mb-3 text-sm text-red-600 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
          {error} — showing sample data.
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-4 gap-2 mb-3">
        <div className="bg-gradient-to-br from-blue-50 to-blue-100 rounded-lg shadow-sm border border-blue-200 p-3">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs font-semibold text-blue-600 uppercase tracking-wide">Total Licenses</p>
              <p className="text-3xl font-bold text-blue-900 mt-1">{stats.total}</p>
              <p className="text-xs text-blue-700 mt-1">All categories</p>
            </div>
            <Award className="h-10 w-10 text-blue-600 opacity-60" />
          </div>
        </div>

        <div className="bg-gradient-to-br from-green-50 to-green-100 rounded-lg shadow-sm border border-green-200 p-3">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs font-semibold text-green-600 uppercase tracking-wide">Active</p>
              <p className="text-3xl font-bold text-green-900 mt-1">{stats.active}</p>
              <p className="text-xs text-green-700 mt-1">Valid licenses</p>
            </div>
            <CheckCircle className="h-10 w-10 text-green-600 opacity-60" />
          </div>
        </div>

        <div className="bg-gradient-to-br from-yellow-50 to-yellow-100 rounded-lg shadow-sm border border-yellow-200 p-3">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs font-semibold text-yellow-600 uppercase tracking-wide">Expiring Soon</p>
              <p className="text-3xl font-bold text-yellow-900 mt-1">{stats.expiringSoon}</p>
              <p className="text-xs text-yellow-700 mt-1">Within 90 days</p>
            </div>
            <Clock className="h-10 w-10 text-yellow-600 opacity-60" />
          </div>
        </div>

        <div className="bg-gradient-to-br from-red-50 to-red-100 rounded-lg shadow-sm border border-red-200 p-3">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs font-semibold text-red-600 uppercase tracking-wide">Expired</p>
              <p className="text-3xl font-bold text-red-900 mt-1">{stats.expired}</p>
              <p className="text-xs text-red-700 mt-1">Need renewal</p>
            </div>
            <AlertCircle className="h-10 w-10 text-red-600 opacity-60" />
          </div>
        </div>
      </div>

      <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-3 mb-3">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
          <div className="relative">
            <label className="block text-sm font-medium text-gray-700 mb-1">Search</label>
            <div className="relative">
              <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-gray-400" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Search licenses..."
                className="w-full pl-10 pr-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-500"
              />
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Category</label>
            <select value={selectedCategory} onChange={(e) => setSelectedCategory(e.target.value)} className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-500">
              <option value="all">All Categories</option>
              <option value="labor">Labor</option>
              <option value="factory">Factory</option>
              <option value="safety">Safety</option>
              <option value="environmental">Environmental</option>
              <option value="other">Other</option>
            </select>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Status</label>
            <select value={selectedStatus} onChange={(e) => setSelectedStatus(e.target.value)} className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-500">
              <option value="all">All Status</option>
              <option value="active">Active</option>
              <option value="expiring_soon">Expiring Soon</option>
              <option value="expired">Expired</option>
              <option value="pending_renewal">Pending Renewal</option>
            </select>
          </div>
        </div>
      </div>

      <div className="space-y-2">
        {filteredLicenses.length > 0 ? (
          filteredLicenses.map((license) => {
            const StatusIcon = lookup(statusIcons, license.status);
            const daysUntilExpiry = getDaysUntilExpiry(license.expiryDate);

            return (
              <div key={license.id} className="bg-white rounded-lg shadow-sm border border-gray-200 p-3">
                <div className="flex items-start justify-between mb-2">
                  <div className="flex-1">
                    <div className="flex items-center gap-3 mb-2">
                      <h3 className="text-lg font-bold text-gray-900">{license.licenseName}</h3>
                      <span className={`px-3 py-1 text-xs font-semibold rounded-full border-2 flex items-center gap-1 ${statusColors[license.status]}`}>
                        <StatusIcon className="h-3 w-3" />
                        {(license.status ?? '').replace('_', ' ').toUpperCase()}
                      </span>
                      <span className={`px-2 py-1 text-xs font-medium rounded ${categoryColors[license.category]}`}>
                        {(license.category ?? '').toUpperCase()}
                      </span>
                    </div>
                    <p className="text-sm text-gray-700 font-medium">License No: {license.licenseNumber}</p>
                    <p className="text-xs text-gray-600">Authority: {license.authority}</p>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-4 gap-2 mb-2">
                  <div className="bg-gray-50 rounded-lg p-3">
                    <p className="text-xs text-gray-600 uppercase font-medium mb-1">Issue Date</p>
                    <p className="text-sm font-bold text-gray-900">
                      {new Date(license.issueDate).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}
                    </p>
                  </div>
                  <div className="bg-gray-50 rounded-lg p-3">
                    <p className="text-xs text-gray-600 uppercase font-medium mb-1">Expiry Date</p>
                    <p className="text-sm font-bold text-gray-900">
                      {new Date(license.expiryDate).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}
                    </p>
                  </div>
                  <div className="bg-gray-50 rounded-lg p-3">
                    <p className="text-xs text-gray-600 uppercase font-medium mb-1">Days Until Expiry</p>
                    <p className={`text-sm font-bold ${daysUntilExpiry < 90 ? 'text-red-600' : 'text-green-600'}`}>
                      {daysUntilExpiry > 1000 ? 'Lifetime' : `${daysUntilExpiry} days`}
                    </p>
                  </div>
                  <div className="bg-gray-50 rounded-lg p-3">
                    <p className="text-xs text-gray-600 uppercase font-medium mb-1">Renewal Frequency</p>
                    <p className="text-sm font-bold text-gray-900">{(license.renewalFrequency ?? '').replace('_', ' ')}</p>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-2 mb-2">
                  <div className="bg-blue-50 rounded-lg p-3 border border-blue-200">
                    <p className="text-xs text-blue-600 uppercase font-medium mb-1">Location</p>
                    <p className="text-sm text-blue-900">{license.location}</p>
                  </div>
                  <div className="bg-purple-50 rounded-lg p-3 border border-purple-200">
                    <p className="text-xs text-purple-600 uppercase font-medium mb-1">Applicable To</p>
                    <p className="text-sm text-purple-900">{license.applicableTo}</p>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-2 mb-2">
                  <div className="bg-gray-50 rounded-lg p-3">
                    <p className="text-xs text-gray-600 uppercase font-medium mb-1">Contact Person</p>
                    <p className="text-sm text-gray-900">{license.contactPerson}</p>
                  </div>
                  {license.lastRenewalDate && (
                    <div className="bg-gray-50 rounded-lg p-3">
                      <p className="text-xs text-gray-600 uppercase font-medium mb-1">Last Renewal Date</p>
                      <p className="text-sm text-gray-900">
                        {new Date(license.lastRenewalDate).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}
                      </p>
                    </div>
                  )}
                </div>

                {license.remarks && (
                  <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-3 mb-2">
                    <p className="text-xs text-yellow-600 uppercase font-medium mb-1">Remarks</p>
                    <p className="text-sm text-yellow-900">{license.remarks}</p>
                  </div>
                )}

                <div className="flex gap-2">
                  <button onClick={() => setDetailLicense(license)} className="px-4 py-2 bg-amber-600 text-white rounded-lg hover:bg-amber-700 text-sm font-medium flex items-center gap-2">
                    <FileText className="h-4 w-4" />
                    View Details
                  </button>
                  <button onClick={() => handleDownloadLicense(license)} className="px-4 py-2 border border-gray-300 rounded-lg hover:bg-gray-50 text-sm font-medium text-gray-700 flex items-center gap-2">
                    <Download className="h-4 w-4" />
                    Download License
                  </button>
                  {(license.status === 'expiring_soon' || license.status === 'expired') && (
                    <button
                      onClick={() => handleInitiateRenewal(license.id)}
                      disabled={updatingId === license.id}
                      className="px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 text-sm font-medium disabled:opacity-50"
                    >
                      {updatingId === license.id ? 'Initiating...' : 'Initiate Renewal'}
                    </button>
                  )}
                </div>
              </div>
            );
          })
        ) : (
          <div className="text-center py-12 bg-white rounded-lg shadow-sm border border-gray-200">
            <Award className="h-12 w-12 text-gray-400 mb-2" />
            <h3 className="text-lg font-semibold text-gray-900 mb-2">No licenses found</h3>
            <p className="text-gray-600">No licenses match the selected filters</p>
          </div>
        )}
      </div>

      {detailLicense && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-lg shadow-lg w-full max-w-lg max-h-[90vh] overflow-y-auto p-5">
            <div className="flex items-center justify-between mb-3">
              <h2 className="text-lg font-bold text-gray-900">License Details — {detailLicense.licenseNumber}</h2>
              <button onClick={() => setDetailLicense(null)} className="text-gray-500 hover:text-gray-700 text-xl font-bold">&times;</button>
            </div>
            <div className="grid grid-cols-2 gap-3 text-sm mb-3">
              <div className="col-span-2"><span className="text-gray-500">License Name:</span> <span className="font-medium text-gray-900">{detailLicense.licenseName}</span></div>
              <div><span className="text-gray-500">Authority:</span> <span className="font-medium text-gray-900">{detailLicense.authority}</span></div>
              <div><span className="text-gray-500">Category:</span> <span className="font-medium text-gray-900">{detailLicense.category}</span></div>
              <div><span className="text-gray-500">Issue Date:</span> <span className="font-medium text-gray-900">{detailLicense.issueDate}</span></div>
              <div><span className="text-gray-500">Expiry Date:</span> <span className="font-medium text-gray-900">{detailLicense.expiryDate}</span></div>
              <div><span className="text-gray-500">Status:</span> <span className="font-medium text-gray-900">{detailLicense.status}</span></div>
              <div><span className="text-gray-500">Location:</span> <span className="font-medium text-gray-900">{detailLicense.location}</span></div>
              <div><span className="text-gray-500">Applicable To:</span> <span className="font-medium text-gray-900">{detailLicense.applicableTo}</span></div>
              <div><span className="text-gray-500">Renewal Frequency:</span> <span className="font-medium text-gray-900">{detailLicense.renewalFrequency}</span></div>
              <div><span className="text-gray-500">Contact Person:</span> <span className="font-medium text-gray-900">{detailLicense.contactPerson}</span></div>
              {detailLicense.lastRenewalDate && <div><span className="text-gray-500">Last Renewed:</span> <span className="font-medium text-gray-900">{detailLicense.lastRenewalDate}</span></div>}
            </div>
            {detailLicense.remarks && (
              <div className="bg-yellow-50 rounded-lg p-3 border border-yellow-200 mb-3">
                <p className="text-xs text-yellow-600 uppercase font-medium mb-1">Remarks</p>
                <p className="text-sm text-yellow-900">{detailLicense.remarks}</p>
              </div>
            )}
            <div className="flex justify-end mt-4">
              <button onClick={() => setDetailLicense(null)} className="px-4 py-2 bg-gray-600 text-white rounded-lg hover:bg-gray-700 text-sm font-medium">Close</button>
            </div>
          </div>
        </div>
      )}

      {showAdd && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-lg shadow-lg w-full max-w-lg max-h-[90vh] overflow-y-auto p-5">
            <h2 className="text-lg font-bold text-gray-900 mb-3">Add License</h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Name</label>
                <input type="text" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-500" />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">License Number</label>
                <input type="text" value={form.number} onChange={(e) => setForm({ ...form, number: e.target.value })} className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-500" />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Authority</label>
                <input type="text" value={form.authority} onChange={(e) => setForm({ ...form, authority: e.target.value })} className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-500" />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Category</label>
                <select value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-500">
                  <option value="labor">Labor</option>
                  <option value="factory">Factory</option>
                  <option value="safety">Safety</option>
                  <option value="environmental">Environmental</option>
                  <option value="other">Other</option>
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Issue Date</label>
                <input type="date" value={form.issueDate} onChange={(e) => setForm({ ...form, issueDate: e.target.value })} className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-500" />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Expiry Date</label>
                <input type="date" value={form.expiryDate} onChange={(e) => setForm({ ...form, expiryDate: e.target.value })} className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-500" />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Status</label>
                <select value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })} className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-500">
                  <option value="active">Active</option>
                  <option value="expired">Expired</option>
                  <option value="pending_renewal">Renewal in progress</option>
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Location</label>
                <input type="text" value={form.location} onChange={(e) => setForm({ ...form, location: e.target.value })} className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-500" />
              </div>
            </div>
            <div className="flex justify-end gap-2 mt-4">
              <button onClick={() => setShowAdd(false)} className="px-4 py-2 border border-gray-300 rounded-lg hover:bg-gray-50 text-sm font-medium text-gray-700">Cancel</button>
              <button onClick={handleSave} disabled={saving} className="px-4 py-2 bg-amber-600 text-white rounded-lg hover:bg-amber-700 text-sm font-medium disabled:opacity-50">{saving ? 'Saving...' : 'Save'}</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
