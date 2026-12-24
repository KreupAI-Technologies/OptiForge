'use client';

import { Button } from '@/components/ui/button';
import { dateText } from '@/lib/date-text';
import { useState, useEffect } from 'react';
import { Book, Download, Eye, FileText, CheckCircle, AlertCircle, Send } from 'lucide-react';
import { DocumentManagementService, PolicyCategory } from '@/services/document-management.service';
import { openUrl } from '@/lib/safe-url';

interface HandbookSection {
  id: string;
  title: string;
  description: string;
  lastUpdated: string;
  fileUrl?: string;
  status: string;
  version?: string;
}

export default function EmployeeHandbookPage() {
  const [handbookSections, setHandbookSections] = useState<HandbookSection[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const load = async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const { data } = await DocumentManagementService.getHRPolicies({ policyCategory: PolicyCategory.EMPLOYEE_HANDBOOK });
      const mapped: HandbookSection[] = data.map((policy) => ({
        id: policy.id,
        title: policy.policyName ?? '',
        description: policy.summary ?? policy.content ?? '',
        lastUpdated: policy.publishedAt ?? policy.effectiveFrom ?? '',
        fileUrl: policy.fileUrl,
        status: policy.status,
        version: policy.version ? String(policy.version) : undefined,
      }));
      setHandbookSections(mapped);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Failed to load handbook sections');
      setHandbookSections([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const handleDownload = (fileUrl?: string) => {
    if (fileUrl) {
      openUrl(fileUrl, '_blank');
    } else {
      window.alert('File not available');
    }
  };

  const handlePublish = async (id: string) => {
    if (!window.confirm('Publish this policy?')) return;
    try {
      await DocumentManagementService.publishPolicy(id, 'HR Admin');
      await load();
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Failed to publish policy');
    }
  };

  const primaryPolicy = handbookSections[0];
  const latestUpdate = handbookSections.map((s) => s.lastUpdated).filter(Boolean).sort().pop();

  return (
    <div className="p-3">
      <div className="mb-2">
        <h1 className="text-xl font-semibold text-gray-900">Employee Handbook</h1>
        <p className="text-sm text-gray-600 mt-1">Complete guide to company policies and procedures</p>
      </div>

      {loading && (
        <div className="mb-2 flex items-center gap-2 rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-sm text-blue-700">
          <div className="h-4 w-4 animate-spin rounded-full border-2 border-blue-300 border-t-blue-600" />
          Loading handbook sections…
        </div>
      )}
      {loadError && !loading && (
        <div className="mb-2 flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
          <AlertCircle className="h-4 w-4" />
          {loadError}
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-3 gap-2 mb-2">
        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-gray-600">Current Version</p>
              <p className="text-xl font-semibold text-gray-900 mt-1">{primaryPolicy?.version ? `v${primaryPolicy.version}` : '-'}</p>
            </div>
            <Book className="h-4 w-4 text-gray-400" />
          </div>
        </div>

        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-gray-600">Sections</p>
              <p className="text-xl font-semibold text-gray-900 mt-1">{handbookSections.length}</p>
            </div>
            <FileText className="h-4 w-4 text-gray-400" />
          </div>
        </div>

        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-gray-600">Last Updated</p>
              <p className="text-xl font-semibold text-gray-900 mt-1">{latestUpdate ? dateText(latestUpdate) : '-'}</p>
            </div>
            <CheckCircle className="h-4 w-4 text-gray-400" />
          </div>
        </div>
      </div>

      <div className="bg-white rounded-lg border border-gray-200 p-3 mb-2">
        <div className="flex items-center justify-between mb-2">
          <h2 className="text-base font-semibold text-gray-900">Download Full Handbook</h2>
          <Button
            onClick={() => handleDownload(primaryPolicy?.fileUrl)}
            disabled={!primaryPolicy}
          >
            <Download />
            Download PDF
          </Button>
        </div>
        <p className="text-sm text-gray-600">
          {primaryPolicy ? `Employee handbook${primaryPolicy.version ? ` v${primaryPolicy.version}` : ''}` : 'No handbook has been added yet'}
        </p>
      </div>

      <div className="bg-white rounded-lg border border-gray-200 p-3">
        <h2 className="text-base font-semibold text-gray-900 mb-2">Handbook Sections</h2>
        <div className="space-y-2">
          {handbookSections.map((section) => (
            <div key={section.id} className="flex items-center justify-between p-3 bg-gray-50 rounded-lg border border-gray-200 hover:border-blue-300 hover:bg-blue-50 transition-colors">
              <div className="flex-1">
                <h3 className="font-semibold text-gray-900">{section.title}</h3>
                <p className="text-sm text-gray-600 mt-1">
                  {section.description}
                  {section.lastUpdated && ` • Last updated: ${dateText(section.lastUpdated, 'en-IN')}`}
                </p>
              </div>
              <div className="flex gap-2 ml-4">
                <Button
                  variant="ghost"
                  onClick={() => handleDownload(section.fileUrl)}
                >
                  <Eye />
                  View
                </Button>
                {section.status === 'draft' && (
                  <Button
                    onClick={() => handlePublish(section.id)}
                  >
                    <Send />
                    Publish
                  </Button>
                )}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
