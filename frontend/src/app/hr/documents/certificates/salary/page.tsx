'use client';

import { Button } from '@/components/ui/button';
import { dateText } from '@/lib/date-text';
import { useState, useEffect } from 'react';
import { DollarSign, Plus, Calendar, FileText, AlertCircle } from 'lucide-react';
import { openCertificateLetter } from '@/lib/hr-certificate-letter';
import { HrComplianceDocsService } from '@/services/hr-compliance-docs.service';
import { DocumentManagementService } from '@/services/document-management.service';

interface SalaryCertificateRequest {
  id: string;
  requestDate: string;
  purpose: string;
  period: string;
  includeBreakup: boolean;
  deliveryMode: 'email' | 'physical' | 'both';
  copies?: number | null;
  status: 'pending' | 'approved' | 'generated' | 'delivered';
  requestedBy: string;
  approvedBy?: string;
  approvedOn?: string;
  generatedOn?: string;
  deliveredOn?: string;
  remarks?: string;
}

export default function SalaryCertificatePage() {
  const [showRequestForm, setShowRequestForm] = useState(false);
  const [mockRequests, setMockRequests] = useState<SalaryCertificateRequest[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [purpose, setPurpose] = useState('Home Loan Application');
  const [period, setPeriod] = useState('Current Month');
  const [deliveryMode, setDeliveryMode] = useState<'email' | 'physical' | 'both'>('email');
  const [includeBreakup, setIncludeBreakup] = useState(false);
  const [copies, setCopies] = useState('1');
  const [remarks, setRemarks] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const load = async () => {
    setIsLoading(true);
    setLoadError(null);
    try {
      const rows = await HrComplianceDocsService.getCertificateRequests('salary');
      const mapped: SalaryCertificateRequest[] = rows.map((row) => ({
        id: String(row.id),
        requestDate: row.requestDate ?? '',
        purpose: row.purpose ?? '',
        period: row.period ?? '',
        includeBreakup: Boolean(row.includeBreakup),
        copies: row.copies,
        deliveryMode: (row.deliveryMode ?? 'email') as SalaryCertificateRequest['deliveryMode'],
        status: (row.status ?? 'pending') as SalaryCertificateRequest['status'],
        requestedBy: row.requestedBy ?? '',
        approvedBy: row.approvedBy ?? '',
        approvedOn: row.approvedOn ?? '',
        generatedOn: row.generatedOn ?? '',
        deliveredOn: row.deliveredOn ?? '',
        remarks: row.remarks ?? '',
      }));
      setMockRequests(mapped);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Failed to load certificate requests');
      setMockRequests([]);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const resetForm = () => {
    setPurpose('Home Loan Application');
    setPeriod('Current Month');
    setDeliveryMode('email');
    setIncludeBreakup(false);
    setCopies('1');
    setRemarks('');
  };

  const handleSubmit = async () => {
    setIsSubmitting(true);
    setLoadError(null);
    try {
      await HrComplianceDocsService.createCertificateRequest({
        recordType: 'salary',
        requestDate: new Date().toISOString().slice(0, 10),
        purpose,
        period,
        includeBreakup,
        deliveryMode,
        copies: deliveryMode === 'email' ? null : Math.min(3, Math.max(1, Number(copies) || 1)),
        remarks,
        status: 'pending',
      });
      await load();
      resetForm();
      setShowRequestForm(false);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Failed to submit request');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleCancel = async (id: string) => {
    if (!window.confirm('Cancel this certificate request?')) return;
    try {
      await DocumentManagementService.cancelCertificateRequest(id);
      setMockRequests(prev => prev.filter(r => r.id !== id));
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Failed to cancel request');
    }
  };

  const stats = {
    total: mockRequests.length,
    pending: mockRequests.filter(r => r.status === 'pending').length,
    approved: mockRequests.filter(r => r.status === 'approved').length,
    delivered: mockRequests.filter(r => r.status === 'delivered').length
  };

  const statusColors = {
    pending: 'bg-yellow-100 text-yellow-700',
    approved: 'bg-blue-100 text-blue-700',
    generated: 'bg-green-100 text-green-700',
    delivered: 'bg-purple-100 text-purple-700'
  };

  return (
    <div className="p-3">
      <div className="flex items-center justify-between mb-2">
        <div>
          <h1 className="text-xl font-semibold text-gray-900">Salary Certificate</h1>
          <p className="text-sm text-gray-600 mt-1">Request salary certificate for loan/visa applications</p>
        </div>
        <Button
          onClick={() => setShowRequestForm(!showRequestForm)}
        >
          <Plus />
          New Request
        </Button>
      </div>

      {isLoading && (
        <div className="mb-2 flex items-center gap-2 rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-sm text-blue-700">
          <div className="h-4 w-4 animate-spin rounded-full border-2 border-blue-300 border-t-blue-600" />
          Loading certificate requests…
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
              <p className="text-sm font-medium text-gray-600">Total Requests</p>
              <p className="text-xl font-semibold text-gray-900 mt-1">{stats.total}</p>
            </div>
            <DollarSign className="h-4 w-4 text-gray-400" />
          </div>
        </div>

        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-gray-600">Pending</p>
              <p className="text-xl font-semibold text-gray-900 mt-1">{stats.pending}</p>
            </div>
            <Calendar className="h-4 w-4 text-gray-400" />
          </div>
        </div>

        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-gray-600">Approved</p>
              <p className="text-xl font-semibold text-gray-900 mt-1">{stats.approved}</p>
            </div>
            <FileText className="h-4 w-4 text-gray-400" />
          </div>
        </div>

        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-gray-600">Delivered</p>
              <p className="text-xl font-semibold text-gray-900 mt-1">{stats.delivered}</p>
            </div>
          </div>
        </div>
      </div>

      {showRequestForm && (
        <div className="bg-white rounded-lg border border-gray-200 p-3 mb-3">
          <h2 className="text-base font-semibold text-gray-900 mb-2">New Salary Certificate Request</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Purpose</label>
              <select
                value={purpose}
                onChange={(e) => setPurpose(e.target.value)}
                className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
              >
                <option>Home Loan Application</option>
                <option>Car Loan Application</option>
                <option>Credit Card Application</option>
                <option>Visa Application</option>
                <option>Other</option>
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Salary Period</label>
              <select
                value={period}
                onChange={(e) => setPeriod(e.target.value)}
                className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
              >
                <option>Current Month</option>
                <option>Last 3 Months</option>
                <option>Last 6 Months</option>
                <option>Last 12 Months</option>
                <option>Financial Year</option>
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Delivery Mode</label>
              <select
                value={deliveryMode}
                onChange={(e) => setDeliveryMode(e.target.value as 'email' | 'physical' | 'both')}
                className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
              >
                <option value="email">Email Only</option>
                <option value="physical">Physical Copy Only</option>
                <option value="both">Both Email & Physical</option>
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Quantity (if physical)</label>
              <input
                type="number"
                min="1"
                max="3"
                value={copies}
                disabled={deliveryMode === 'email'}
                onChange={(e) => setCopies(e.target.value)}
                className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
              />
            </div>
          </div>
          <div className="mt-3">
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                className="rounded border-gray-300"
                checked={includeBreakup}
                onChange={(e) => setIncludeBreakup(e.target.checked)}
              />
              <span className="text-sm text-gray-700">Include detailed salary breakup (Basic, HRA, Allowances, Deductions)</span>
            </label>
          </div>
          <div className="mt-3">
            <label className="block text-sm font-medium text-gray-700 mb-1">Additional Details (Optional)</label>
            <textarea
              rows={3}
              value={remarks}
              onChange={(e) => setRemarks(e.target.value)}
              placeholder="Any specific requirements..."
              className="py-1.5 w-full rounded border border-gray-300 px-2 text-sm"
            />
          </div>
          <div className="flex gap-2 mt-3">
            <Button
              onClick={handleSubmit}
              disabled={isSubmitting || !purpose.trim()}
            >
              {isSubmitting ? 'Submitting…' : 'Submit Request'}
            </Button>
            <Button
              variant="outline"
              onClick={() => { resetForm(); setShowRequestForm(false); }}
            >
              Cancel
            </Button>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 gap-2">
        {mockRequests.map(request => (
          <div key={request.id} className="bg-white rounded-lg border border-gray-200 p-3">
            <div className="flex items-start justify-between mb-2">
              <div className="flex-1">
                <div className="flex items-center gap-3 mb-2">
                  <h3 className="text-sm font-semibold text-gray-900">{request.purpose}</h3>
                  <span className={`px-1.5 py-0.5 text-xs font-semibold rounded ${statusColors[request.status]}`}>
                    {(request.status ?? '').charAt(0).toUpperCase() + (request.status ?? '').slice(1)}
                  </span>
                </div>
                <p className="text-sm text-gray-600">Requested on {dateText(request.requestDate)}</p>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-4 gap-2 mb-2">
              <div>
                <p className="text-xs text-gray-500 font-medium mb-1">Request Date</p>
                <p className="text-sm font-semibold text-gray-900">
                  {dateText(request.requestDate, 'en-IN')}
                </p>
              </div>
              <div>
                <p className="text-xs text-gray-500 font-medium mb-1">Salary Period</p>
                <p className="text-sm font-semibold text-gray-900">{request.period}</p>
              </div>
              <div>
                <p className="text-xs text-gray-500 font-medium mb-1">Include Breakup</p>
                <p className="text-sm font-semibold text-gray-900">{request.includeBreakup ? 'Yes' : 'No'}</p>
              </div>
              <div>
                <p className="text-xs text-gray-500 font-medium mb-1">Delivery Mode</p>
                <p className="text-sm font-semibold text-gray-900 capitalize">{request.deliveryMode}{request.copies ? ` (${request.copies} ${request.copies === 1 ? 'copy' : 'copies'})` : ''}</p>
              </div>
            </div>

            {request.approvedBy && (
              <div className="grid grid-cols-1 md:grid-cols-3 gap-2 mb-2">
                <div>
                  <p className="text-xs text-gray-500 font-medium mb-1">Approved By</p>
                  <p className="text-sm font-semibold text-gray-900">{request.approvedBy}</p>
                  <p className="text-xs text-gray-500">{dateText(request.approvedOn!, 'en-IN')}</p>
                </div>
                {request.generatedOn && (
                  <div>
                    <p className="text-xs text-gray-500 font-medium mb-1">Generated On</p>
                    <p className="text-sm font-semibold text-gray-900">
                      {dateText(request.generatedOn, 'en-IN')}
                    </p>
                  </div>
                )}
                {request.deliveredOn && (
                  <div>
                    <p className="text-xs text-gray-500 font-medium mb-1">Delivered On</p>
                    <p className="text-sm font-semibold text-gray-900">
                      {dateText(request.deliveredOn, 'en-IN')}
                    </p>
                  </div>
                )}
              </div>
            )}

            {request.remarks && (
              <div className="bg-gray-50 border border-gray-200 rounded p-3 mb-2">
                <p className="text-xs text-gray-500 font-medium mb-1">Remarks</p>
                <p className="text-sm text-gray-700">{request.remarks}</p>
              </div>
            )}

            <div className="flex gap-2 pt-3 border-t border-gray-200">
              {(request.status === 'delivered' || request.status === 'generated') && (
                <Button
                  variant="ghost"
                  onClick={() => openCertificateLetter('salary', request).catch((e) => setLoadError(e instanceof Error ? e.message : 'Failed to produce the certificate'))}
                >
                  Download Certificate
                </Button>
              )}
              {request.status === 'pending' && (
                <Button
                  variant="ghost"
                  onClick={() => handleCancel(request.id)}
                  className="text-red-700"
                >
                  Cancel Request
                </Button>
              )}
            </div>
          </div>
        ))}
      </div>

      <div className="bg-blue-50 border border-blue-200 rounded-lg p-3 mt-3">
        <h3 className="font-semibold text-blue-900 mb-2 flex items-center gap-2">
          <AlertCircle className="h-4 w-4" />
          Salary Certificate Guidelines
        </h3>
        <ul className="text-sm text-blue-800 space-y-1 ml-7">
          <li>• Salary certificates are processed within 2-3 working days</li>
          <li>• Certificates include CTC, gross salary, and net take-home pay</li>
          <li>• Detailed breakup includes Basic, HRA, Special Allowance, and all deductions</li>
          <li>• Certificates are issued on company letterhead with authorized signature</li>
          <li>• For physical copies, collect from HR department during office hours</li>
          <li>• Email copies are digitally signed and sent to registered email</li>
          <li>• Maximum 3 requests per month allowed</li>
          <li>• Salary details are current as per payroll records</li>
        </ul>
      </div>
    </div>
  );
}
