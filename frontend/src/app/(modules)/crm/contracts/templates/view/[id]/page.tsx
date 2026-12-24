'use client';

import { Button } from '@/components/ui/button';
import { dateText } from '@/lib/date-text';
import { useState, useEffect } from 'react';
import { useRouter, useParams } from 'next/navigation';
import {
  ArrowLeft,
  Edit,
  Copy,
  Calendar,
  Banknote,
  Clock,
  CheckCircle,
  RefreshCw,
  TrendingUp,
  Star,
} from 'lucide-react';
import { crmService } from '@/services/crm.service';
import { compactMoney, currencySign } from '@/lib/currency';

interface ContractTemplate {
  currency?: string;
  id: string;
  name: string;
  description: string;
  category: 'service' | 'subscription' | 'license' | 'support' | 'maintenance' | 'custom';
  defaultDuration: number;
  defaultValue: number;
  billingCycle: 'monthly' | 'quarterly' | 'annually' | 'one-time';
  autoRenew: boolean;
  renewalNoticeDays: number;
  paymentTerms: string;
  clauses: string[];
  usageCount: number;
  lastUsed?: string;
  createdDate: string;
  isFavorite: boolean;
  tags: string[];
  includesSLA: boolean;
  includesTermination: boolean;
  includesIPRights: boolean;
  includesConfidentiality: boolean;
}

export default function ViewTemplatePage() {
  const router = useRouter();
  const params = useParams();
  const templateId = params.id as string;

  const [template, setTemplate] = useState<ContractTemplate>({
    id: templateId,
    name: '',
    description: '',
    category: 'license',
    defaultDuration: 0,
    defaultValue: 0,
    billingCycle: 'annually',
    autoRenew: false,
    renewalNoticeDays: 0,
    paymentTerms: '',
    clauses: [],
    usageCount: 0,
    lastUsed: undefined,
    createdDate: '',
    isFavorite: false,
    tags: [],
    includesSLA: false,
    includesTermination: false,
    includesIPRights: false,
    includesConfidentiality: false,
  });
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!templateId) return;
    let active = true;
    (async () => {
      try {
        const t: any = await crmService.contractTemplates.getById(templateId);
        if (!active || !t) return;
        setTemplate({
          id: t.id ?? templateId,
          name: t.name ?? '',
          description: t.description ?? '',
          category: t.category ?? 'license',
          defaultDuration: Number(t.defaultDuration ?? 0),
          defaultValue: Number(t.defaultValue ?? 0),
          billingCycle: t.billingCycle ?? 'annually',
          autoRenew: Boolean(t.autoRenew),
          renewalNoticeDays: Number(t.renewalNoticeDays ?? 0),
          paymentTerms: t.paymentTerms ?? '',
          clauses: Array.isArray(t.clauses) ? t.clauses : [],
          usageCount: Number(t.usageCount ?? 0),
          lastUsed: t.lastUsed ?? undefined,
          createdDate: t.createdDate ?? '',
          isFavorite: Boolean(t.isFavorite),
          tags: Array.isArray(t.tags) ? t.tags : [],
          includesSLA: Boolean(t.includesSLA),
          includesTermination: Boolean(t.includesTermination),
          includesIPRights: Boolean(t.includesIPRights),
          includesConfidentiality: Boolean(t.includesConfidentiality), currency: t.currency,
        });
      } catch (err) {
        console.error('Failed to load template', err);
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [templateId]);

  const handleBack = () => {
    router.push('/crm/contracts/templates');
  };

  const handleEdit = () => {
    router.push(`/crm/contracts/templates/edit/${templateId}`);
  };

  const handleUseTemplate = () => {
    router.push(`/crm/contracts/create?templateId=${templateId}`);
  };

  const getCategoryColor = (category: string) => {
    switch (category) {
      case 'service': return 'bg-blue-100 text-blue-700';
      case 'subscription': return 'bg-purple-100 text-purple-700';
      case 'license': return 'bg-green-100 text-green-700';
      case 'support': return 'bg-orange-100 text-orange-700';
      case 'maintenance': return 'bg-teal-100 text-teal-700';
      case 'custom': return 'bg-pink-100 text-pink-700';
      default: return 'bg-gray-100 text-gray-700';
    }
  };

  const getBillingCycleColor = (cycle: string) => {
    switch (cycle) {
      case 'monthly': return 'bg-blue-50 text-blue-700';
      case 'quarterly': return 'bg-purple-50 text-purple-700';
      case 'annually': return 'bg-green-50 text-green-700';
      case 'one-time': return 'bg-gray-50 text-gray-700';
      default: return 'bg-gray-50 text-gray-700';
    }
  };

  return (
    <div className="p-3">
      <div className="w-full space-y-2">
        {/* Header */}
        <div className="flex items-center justify-between">
          <div>
            <button
              onClick={handleBack}
              className="flex items-center gap-2 text-gray-600 hover:text-gray-900 mb-2 transition-colors"
            >
              <ArrowLeft className="w-4 h-4" />
              Back to Templates
            </button>
            <div className="flex items-center gap-2">
              <div>
                <div className="flex items-center gap-3 mb-2">
                  <h1 className="text-xl font-semibold text-gray-900">{template.name}</h1>
                  {template.isFavorite && (
                    <Star className="w-4 h-4 fill-yellow-500 text-yellow-500" />
                  )}
                </div>
                <div className="flex items-center gap-2">
                  <span className={`px-3 py-1 text-sm font-medium rounded ${getCategoryColor(template.category)}`}>
                    {(template.category ?? '').toUpperCase()}
                  </span>
                  <span className={`px-3 py-1 text-sm font-medium rounded capitalize ${getBillingCycleColor(template.billingCycle)}`}>
                    {(template.billingCycle ?? '').replace('-', ' ')}
                  </span>
                </div>
              </div>
            </div>
          </div>
          <div className="flex gap-3">
            <Button
              onClick={handleUseTemplate}
            >
              <Copy />
              Use Template
            </Button>
            <Button
              variant="outline"
              onClick={handleEdit}
            >
              <Edit />
              Edit
            </Button>
          </div>
        </div>

        {/* Description */}
        <div className="bg-white rounded-lg border border-gray-200 p-3">
          <p className="text-gray-700">{template.description}</p>
        </div>

        {/* Stats Cards */}
        <div className="grid grid-cols-1 md:grid-cols-4 gap-2">
          <div className="rounded-lg p-3 border border-gray-200 bg-white">
            <Banknote className="w-5 h-5 mb-2" />
            <div className="text-xl font-semibold mb-1">
              {compactMoney(Number(template.defaultValue) || 0, template.currency)}
            </div>
            <div className="text-gray-600">Default Value</div>
          </div>

          <div className="rounded-lg p-3 border border-gray-200 bg-white">
            <Calendar className="w-5 h-5 mb-2" />
            <div className="text-xl font-semibold mb-1">{template.defaultDuration}</div>
            <div className="text-gray-600">Months Duration</div>
          </div>

          <div className="rounded-lg p-3 border border-gray-200 bg-white">
            <TrendingUp className="w-5 h-5 mb-2" />
            <div className="text-xl font-semibold mb-1">{template.usageCount}</div>
            <div className="text-gray-600">Times Used</div>
          </div>

          <div className="rounded-lg p-3 border border-gray-200 bg-white">
            <Clock className="w-5 h-5 mb-2" />
            <div className="text-xl font-semibold mb-1">{template.renewalNoticeDays}</div>
            <div className="text-gray-600">Notice Days</div>
          </div>
        </div>

        {/* Main Content Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-2">
          {/* Left Column */}
          <div className="lg:col-span-2 space-y-2">
            {/* Contract Terms */}
            <div className="bg-white rounded-lg border border-gray-200 p-3">
              <h2 className="text-base font-semibold text-gray-900 mb-2">Default Contract Terms</h2>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <p className="text-sm text-gray-500 mb-1">Duration</p>
                  <p className="text-base font-semibold text-gray-900">
                    {template.defaultDuration} months
                  </p>
                </div>
                <div>
                  <p className="text-sm text-gray-500 mb-1">Default Value</p>
                  <p className="text-base font-semibold text-gray-900">
                    {currencySign(template.currency)}{(template.defaultValue ?? 0).toLocaleString()}
                  </p>
                </div>
                <div>
                  <p className="text-sm text-gray-500 mb-1">Billing Cycle</p>
                  <span className={`inline-flex px-3 py-1 text-sm font-medium rounded capitalize ${getBillingCycleColor(template.billingCycle)}`}>
                    {(template.billingCycle ?? '').replace('-', ' ')}
                  </span>
                </div>
                <div>
                  <p className="text-sm text-gray-500 mb-1">Payment Terms</p>
                  <p className="text-base font-semibold text-gray-900">{template.paymentTerms}</p>
                </div>
                <div>
                  <p className="text-sm text-gray-500 mb-1">Auto-Renewal</p>
                  <div className={`inline-flex items-center gap-2 px-3 py-1 rounded ${
                    template.autoRenew ? 'bg-green-100 text-green-700' : 'bg-gray-100 text-gray-700'
                  }`}>
                    {template.autoRenew ? (
                      <>
                        <RefreshCw className="w-4 h-4" />
                        <span className="font-medium">Yes</span>
                      </>
                    ) : (
                      <span className="font-medium">No</span>
                    )}
                  </div>
                </div>
                <div>
                  <p className="text-sm text-gray-500 mb-1">Renewal Notice</p>
                  <p className="text-base font-semibold text-gray-900">
                    {template.renewalNoticeDays} days
                  </p>
                </div>
              </div>
            </div>

            {/* Included Clauses */}
            <div className="bg-white rounded-lg border border-gray-200 p-3">
              <h2 className="text-base font-semibold text-gray-900 mb-2">
                Included Clauses ({(template.clauses ?? []).length})
              </h2>
              <div className="grid grid-cols-2 gap-2">
                {(template.clauses ?? []).map((clause, index) => (
                  <div key={index} className="flex items-center gap-2 text-sm">
                    <CheckCircle className="w-4 h-4 text-green-600 flex-shrink-0" />
                    <span className="text-gray-700">{clause}</span>
                  </div>
                ))}
              </div>
            </div>

            {/* Legal Protections */}
            <div className="bg-white rounded-lg border border-gray-200 p-3">
              <h2 className="text-base font-semibold text-gray-900 mb-2">Legal Protections</h2>
              <div className="grid grid-cols-2 gap-2">
                <div className={`flex items-center gap-3 p-3 rounded-lg ${
                  template.includesSLA ? 'bg-green-50' : 'bg-gray-50'
                }`}>
                  <CheckCircle className={`w-6 h-6 ${
                    template.includesSLA ? 'text-green-600' : 'text-gray-400'
                  }`} />
                  <div>
                    <p className="font-semibold text-gray-900">Service Level Agreement</p>
                    <p className="text-xs text-gray-600">
                      {template.includesSLA ? 'Included' : 'Not included'}
                    </p>
                  </div>
                </div>
                <div className={`flex items-center gap-3 p-3 rounded-lg ${
                  template.includesTermination ? 'bg-green-50' : 'bg-gray-50'
                }`}>
                  <CheckCircle className={`w-6 h-6 ${
                    template.includesTermination ? 'text-green-600' : 'text-gray-400'
                  }`} />
                  <div>
                    <p className="font-semibold text-gray-900">Termination Clauses</p>
                    <p className="text-xs text-gray-600">
                      {template.includesTermination ? 'Included' : 'Not included'}
                    </p>
                  </div>
                </div>
                <div className={`flex items-center gap-3 p-3 rounded-lg ${
                  template.includesIPRights ? 'bg-green-50' : 'bg-gray-50'
                }`}>
                  <CheckCircle className={`w-6 h-6 ${
                    template.includesIPRights ? 'text-green-600' : 'text-gray-400'
                  }`} />
                  <div>
                    <p className="font-semibold text-gray-900">IP Rights</p>
                    <p className="text-xs text-gray-600">
                      {template.includesIPRights ? 'Included' : 'Not included'}
                    </p>
                  </div>
                </div>
                <div className={`flex items-center gap-3 p-3 rounded-lg ${
                  template.includesConfidentiality ? 'bg-green-50' : 'bg-gray-50'
                }`}>
                  <CheckCircle className={`w-6 h-6 ${
                    template.includesConfidentiality ? 'text-green-600' : 'text-gray-400'
                  }`} />
                  <div>
                    <p className="font-semibold text-gray-900">Confidentiality (NDA)</p>
                    <p className="text-xs text-gray-600">
                      {template.includesConfidentiality ? 'Included' : 'Not included'}
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Right Column */}
          <div className="space-y-2">
            {/* Usage Statistics */}
            <div className="bg-white rounded-lg border border-gray-200 p-3">
              <h2 className="text-base font-semibold text-gray-900 mb-2">Usage Statistics</h2>
              <div className="space-y-2">
                <div>
                  <p className="text-sm text-gray-500 mb-1">Times Used</p>
                  <p className="text-xl font-semibold text-gray-900">{template.usageCount}</p>
                </div>
                <div>
                  <p className="text-sm text-gray-500 mb-1">Last Used</p>
                  <p className="text-base font-medium text-gray-900">
                    {template.lastUsed
                      ? dateText(template.lastUsed, 'en-GB', {
                          month: 'long',
                          day: 'numeric',
                          year: 'numeric'
                        })
                      : 'Never'}
                  </p>
                </div>
                <div className="pt-3 border-t border-gray-200">
                  <p className="text-sm text-gray-500 mb-1">Created</p>
                  <p className="text-base font-medium text-gray-900">
                    {dateText(template.createdDate, 'en-GB', {
                      month: 'long',
                      day: 'numeric',
                      year: 'numeric'
                    })}
                  </p>
                </div>
              </div>
            </div>

            {/* Tags */}
            <div className="bg-white rounded-lg border border-gray-200 p-3">
              <h2 className="text-base font-semibold text-gray-900 mb-2">Tags</h2>
              <div className="flex flex-wrap gap-2">
                {(template.tags ?? []).map((tag, index) => (
                  <span
                    key={index}
                    className="px-1.5 py-0.5 bg-blue-50 text-blue-700 rounded text-xs font-medium"
                  >
                    {tag}
                  </span>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
