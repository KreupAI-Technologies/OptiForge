'use client';

import { Button } from '@/components/ui/button';
import { dateText } from '@/lib/date-text';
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
    <div className="p-3">
      <div className="mb-2 flex items-start justify-between">
        <div>
          <h1 className="text-xl font-semibold text-gray-900 flex items-center gap-2">
            License Master
          </h1>
          <p className="text-sm text-gray-600 mt-1">Centralized repository of all compliance licenses and registrations</p>
        </div>
        <Button
          onClick={() => setShowAdd(true)}
        >
          Add License
        </Button>
      </div>

      {loading && (
        <div className="mb-2 text-sm text-gray-500">Loading licenses…</div>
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
              <p className="text-xs font-semibold text-gray-600">Total Licenses</p>
              <p className="text-xl font-semibold text-gray-900 mt-1">{stats.total}</p>
              <p className="text-xs text-gray-600 mt-1">All categories</p>
            </div>
            <Award className="h-4 w-4 text-gray-400" />
          </div>
        </div>

        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs font-semibold text-gray-600">Active</p>
              <p className="text-xl font-semibold text-gray-900 mt-1">{stats.active}</p>
              <p className="text-xs text-gray-600 mt-1">Valid licenses</p>
            </div>
            <CheckCircle className="h-4 w-4 text-gray-400" />
          </div>
        </div>

        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs font-semibold text-gray-600">Expiring Soon</p>
              <p className="text-xl font-semibold text-gray-900 mt-1">{stats.expiringSoon}</p>
              <p className="text-xs text-gray-600 mt-1">Within 90 days</p>
            </div>
            <Clock className="h-4 w-4 text-gray-400" />
          </div>
        </div>

        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs font-semibold text-gray-600">Expired</p>
              <p className="text-xl font-semibold text-gray-900 mt-1">{stats.expired}</p>
              <p className="text-xs text-gray-600 mt-1">Need renewal</p>
            </div>
            <AlertCircle className="h-4 w-4 text-gray-400" />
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
                placeholder="Search licenses..."
                className="h-8 w-full pl-8 rounded border border-gray-300 px-2 text-sm"
              />
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Category</label>
            <select value={selectedCategory} onChange={(e) => setSelectedCategory(e.target.value)} className="h-8 w-full rounded border border-gray-300 px-2 text-sm">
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
            <select value={selectedStatus} onChange={(e) => setSelectedStatus(e.target.value)} className="h-8 w-full rounded border border-gray-300 px-2 text-sm">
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
              <div key={license.id} className="bg-white rounded-lg border border-gray-200 p-3">
                <div className="flex items-start justify-between mb-2">
                  <div className="flex-1">
                    <div className="flex items-center gap-3 mb-2">
                      <h3 className="text-sm font-semibold text-gray-900">{license.licenseName}</h3>
                      <span className={`px-1.5 py-0.5 text-xs font-semibold rounded border-2 flex items-center gap-1 ${statusColors[license.status]}`}>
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
                    <p className="text-xs text-gray-600 font-medium mb-1">Issue Date</p>
                    <p className="text-sm font-semibold text-gray-900">
                      {dateText(license.issueDate, 'en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}
                    </p>
                  </div>
                  <div className="bg-gray-50 rounded-lg p-3">
                    <p className="text-xs text-gray-600 font-medium mb-1">Expiry Date</p>
                    <p className="text-sm font-semibold text-gray-900">
                      {dateText(license.expiryDate, 'en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}
                    </p>
                  </div>
                  <div className="bg-gray-50 rounded-lg p-3">
                    <p className="text-xs text-gray-600 font-medium mb-1">Days Until Expiry</p>
                    <p className={`text-sm font-semibold ${daysUntilExpiry < 90 ? 'text-red-600' : 'text-green-600'}`}>
                      {!(daysUntilExpiry <= 1000) ? 'Lifetime' : `${daysUntilExpiry} days`}
                    </p>
                  </div>
                  <div className="bg-gray-50 rounded-lg p-3">
                    <p className="text-xs text-gray-600 font-medium mb-1">Renewal Frequency</p>
                    <p className="text-sm font-semibold text-gray-900">{(license.renewalFrequency ?? '').replace('_', ' ')}</p>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-2 mb-2">
                  <div className="bg-blue-50 rounded-lg p-3 border border-blue-200">
                    <p className="text-xs text-blue-600 font-medium mb-1">Location</p>
                    <p className="text-sm text-blue-900">{license.location}</p>
                  </div>
                  <div className="bg-purple-50 rounded-lg p-3 border border-purple-200">
                    <p className="text-xs text-purple-600 font-medium mb-1">Applicable To</p>
                    <p className="text-sm text-purple-900">{license.applicableTo}</p>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-2 mb-2">
                  <div className="bg-gray-50 rounded-lg p-3">
                    <p className="text-xs text-gray-600 font-medium mb-1">Contact Person</p>
                    <p className="text-sm text-gray-900">{license.contactPerson}</p>
                  </div>
                  {license.lastRenewalDate && (
                    <div className="bg-gray-50 rounded-lg p-3">
                      <p className="text-xs text-gray-600 font-medium mb-1">Last Renewal Date</p>
                      <p className="text-sm text-gray-900">
                        {dateText(license.lastRenewalDate, 'en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}
                      </p>
                    </div>
                  )}
                </div>

                {license.remarks && (
                  <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-3 mb-2">
                    <p className="text-xs text-yellow-600 font-medium mb-1">Remarks</p>
                    <p className="text-sm text-yellow-900">{license.remarks}</p>
                  </div>
                )}

                <div className="flex gap-2">
                  <Button onClick={() => setDetailLicense(license)}>
                    <FileText />
                    View Details
                  </Button>
                  <Button variant="outline" onClick={() => handleDownloadLicense(license)}>
                    <Download />
                    Download License
                  </Button>
                  {(license.status === 'expiring_soon' || license.status === 'expired') && (
                    <Button
                      onClick={() => handleInitiateRenewal(license.id)}
                      disabled={updatingId === license.id}
                    >
                      {updatingId === license.id ? 'Initiating...' : 'Initiate Renewal'}
                    </Button>
                  )}
                </div>
              </div>
            );
          })
        ) : (
          <div className="text-center py-6 bg-white rounded-lg border border-gray-200">
            <Award className="h-5 w-5 text-gray-400 mb-2" />
            <h3 className="text-sm font-semibold text-gray-900 mb-2">No licenses found</h3>
            <p className="text-gray-600">No licenses match the selected filters</p>
          </div>
        )}
      </div>

      {detailLicense && (
        <div className="fixed inset-0 bg-gray-950/40 flex items-center justify-center z-50 p-3">
          <div className="bg-white rounded-lg w-full max-w-lg max-h-[90vh] overflow-y-auto p-3">
            <div className="flex items-center justify-between mb-2">
              <h2 className="text-base font-semibold text-gray-900">License Details — {detailLicense.licenseNumber}</h2>
              <button onClick={() => setDetailLicense(null)} className="text-gray-500 hover:text-gray-700 text-xl font-semibold">&times;</button>
            </div>
            <div className="grid grid-cols-2 gap-2 text-sm mb-2">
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
              <div className="bg-yellow-50 rounded-lg p-3 border border-yellow-200 mb-2">
                <p className="text-xs text-yellow-600 font-medium mb-1">Remarks</p>
                <p className="text-sm text-yellow-900">{detailLicense.remarks}</p>
              </div>
            )}
            <div className="flex justify-end mt-3">
              <Button variant="outline" onClick={() => setDetailLicense(null)}>Close</Button>
            </div>
          </div>
        </div>
      )}

      {showAdd && (
        <div className="fixed inset-0 bg-gray-950/40 flex items-center justify-center z-50 p-3">
          <div className="bg-white rounded-lg w-full max-w-lg max-h-[90vh] overflow-y-auto p-3">
            <h2 className="text-base font-semibold text-gray-900 mb-2">Add License</h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Name</label>
                <input type="text" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className="h-8 w-full rounded border border-gray-300 px-2 text-sm" />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">License Number</label>
                <input type="text" value={form.number} onChange={(e) => setForm({ ...form, number: e.target.value })} className="h-8 w-full rounded border border-gray-300 px-2 text-sm" />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Authority</label>
                <input type="text" value={form.authority} onChange={(e) => setForm({ ...form, authority: e.target.value })} className="h-8 w-full rounded border border-gray-300 px-2 text-sm" />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Category</label>
                <select value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} className="h-8 w-full rounded border border-gray-300 px-2 text-sm">
                  <option value="labor">Labor</option>
                  <option value="factory">Factory</option>
                  <option value="safety">Safety</option>
                  <option value="environmental">Environmental</option>
                  <option value="other">Other</option>
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Issue Date</label>
                <input type="date" value={form.issueDate} onChange={(e) => setForm({ ...form, issueDate: e.target.value })} className="h-8 w-full rounded border border-gray-300 px-2 text-sm" />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Expiry Date</label>
                <input type="date" value={form.expiryDate} onChange={(e) => setForm({ ...form, expiryDate: e.target.value })} className="h-8 w-full rounded border border-gray-300 px-2 text-sm" />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Status</label>
                <select value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })} className="h-8 w-full rounded border border-gray-300 px-2 text-sm">
                  <option value="active">Active</option>
                  <option value="expired">Expired</option>
                  <option value="pending_renewal">Renewal in progress</option>
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Location</label>
                <input type="text" value={form.location} onChange={(e) => setForm({ ...form, location: e.target.value })} className="h-8 w-full rounded border border-gray-300 px-2 text-sm" />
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
