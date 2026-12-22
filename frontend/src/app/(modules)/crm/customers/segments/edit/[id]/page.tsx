'use client';

import { useState, useEffect } from 'react';
import { useRouter, useParams } from 'next/navigation';
import {
  ArrowLeft,
  Save,
  X,
  Plus,
  Trash2,
  Users,
  Target,
  Info,
  AlertCircle,
} from 'lucide-react';
import { useToast } from '@/components/ui';
import { crmService, type CrmSegmentStats } from '@/services/crm.service';

interface CriteriaRule {
  id: string;
  field: string;
  operator: string;
  value: string;
}

interface SegmentFormData {
  name: string;
  description: string;
  status: 'active' | 'inactive';
  criteria: CriteriaRule[];
  /** Free-text criteria from older segments; they can't be evaluated and are dropped on save. */
  legacy: string[];
}

const OPERATOR_OPTIONS = [
  { value: 'greater_than', label: 'Greater Than (>)' },
  { value: 'less_than', label: 'Less Than (<)' },
  { value: 'equals', label: 'Equals (=)' },
  { value: 'not_equals', label: 'Not Equals (≠)' },
  { value: 'contains', label: 'Contains' },
  { value: 'starts_with', label: 'Starts With' },
  { value: 'in_list', label: 'In List (comma separated)' },
];

const emptySegmentData: SegmentFormData = {
  name: '',
  description: '',
  status: 'active',
  criteria: [],
  legacy: [],
};

let ruleSeq = 0;
const nextRuleId = () => `rule-${++ruleSeq}`;

/** Create (id "new") or edit a customer segment; the preview counts matching customers on the server. */
export default function EditSegmentPage() {
  const router = useRouter();
  const params = useParams();
  const { addToast } = useToast();
  const segmentId = params.id as string;
  const isNew = segmentId === 'new';

  const [formData, setFormData] = useState<SegmentFormData>(emptySegmentData);
  const [fieldOptions, setFieldOptions] = useState<Array<{ value: string; label: string }>>([]);
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false);
  const [isLoading, setIsLoading] = useState(!isNew);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [estimate, setEstimate] = useState<CrmSegmentStats | null>(null);
  const [estimateError, setEstimateError] = useState<string | null>(null);

  useEffect(() => {
    crmService.customerSegments.fields()
      .then((r) => setFieldOptions(r.fields))
      .catch(() => setFieldOptions([]));
  }, []);

  useEffect(() => {
    if (!segmentId || isNew) return;
    let cancelled = false;
    (async () => {
      setIsLoading(true);
      setLoadError(null);
      try {
        const data = await crmService.customerSegments.getById(segmentId);
        if (cancelled) return;
        const criteria: CriteriaRule[] = [];
        const legacy: string[] = [];
        for (const c of data.criteria ?? []) {
          if (typeof c === 'string') legacy.push(c);
          else criteria.push({ id: nextRuleId(), field: c.field, operator: c.operator, value: String(c.value ?? '') });
        }
        setFormData({
          name: data.name ?? '',
          description: data.description ?? '',
          status: data.status === 'inactive' ? 'inactive' : 'active',
          criteria,
          legacy,
        });
        setHasUnsavedChanges(false);
      } catch (e) {
        if (!cancelled) setLoadError(e instanceof Error ? e.message : 'Failed to load');
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [segmentId, isNew]);

  // Server-side count of customers matching the current rules (debounced).
  const rulesKey = JSON.stringify((formData.criteria ?? []).map(({ field, operator, value }) => ({ field, operator, value })));
  useEffect(() => {
    if (isLoading) return;
    let cancelled = false;
    const timer = setTimeout(() => {
      crmService.customerSegments.preview(JSON.parse(rulesKey))
        .then((r) => { if (!cancelled) { setEstimate(r); setEstimateError(null); } })
        .catch((e) => { if (!cancelled) { setEstimate(null); setEstimateError(e instanceof Error ? e.message : 'Preview failed'); } });
    }, 400);
    return () => { cancelled = true; clearTimeout(timer); };
  }, [rulesKey, isLoading]);

  const handleFieldChange = (field: keyof SegmentFormData, value: any) => {
    setFormData(prev => ({ ...prev, [field]: value }));
    setHasUnsavedChanges(true);
  };

  const handleCriteriaChange = (id: string, field: keyof CriteriaRule, value: string) => {
    setFormData(prev => ({
      ...prev,
      criteria: (prev.criteria ?? []).map(rule =>
        rule.id === id ? { ...rule, [field]: value } : rule
      ),
    }));
    setHasUnsavedChanges(true);
  };

  const handleAddCriteria = () => {
    const newRule: CriteriaRule = {
      id: nextRuleId(),
      field: fieldOptions[0]?.value ?? 'industry',
      operator: 'equals',
      value: '',
    };
    setFormData(prev => ({
      ...prev,
      criteria: [...prev.criteria, newRule],
    }));
    setHasUnsavedChanges(true);
  };

  const handleRemoveCriteria = (id: string) => {
    setFormData(prev => ({
      ...prev,
      criteria: (prev.criteria ?? []).filter(rule => rule.id !== id),
    }));
    setHasUnsavedChanges(true);
  };

  const handleSave = async () => {
    if (!formData.name.trim()) {
      addToast({ title: 'Name Required', message: 'Give the segment a name.', variant: 'error' });
      return;
    }
    setSaving(true);
    try {
      const body = {
        name: (formData.name ?? '').trim(),
        description: formData.description,
        status: formData.status,
        criteria: formData.criteria
          .filter((r) => (r.value ?? '').trim() !== '')
          .map(({ field, operator, value }) => ({ field, operator, value: value.trim() })),
      };
      const saved = isNew
        ? await crmService.customerSegments.create(body)
        : await crmService.customerSegments.update(segmentId, body);
      addToast({
        title: isNew ? 'Segment Created' : 'Segment Updated',
        message: `"${saved.name}" has been saved`,
        variant: 'success'
      });
      setHasUnsavedChanges(false);
      router.push(`/crm/customers/segments/${saved.id}`);
    } catch (err) {
      addToast({
        title: 'Error',
        message: err instanceof Error ? err.message : 'Failed to save segment.',
        variant: 'error'
      });
    } finally {
      setSaving(false);
    }
  };

  const handleCancel = () => {
    if (hasUnsavedChanges) {
      if (confirm('You have unsaved changes. Are you sure you want to leave?')) {
        router.back();
      }
    } else {
      router.back();
    }
  };

  const getFieldLabel = (value: string) => {
    return fieldOptions.find(opt => opt.value === value)?.label || value;
  };

  const getOperatorLabel = (value: string) => {
    return OPERATOR_OPTIONS.find(opt => opt.value === value)?.label || value;
  };

  return (
    <div className="w-full h-full px-3 py-2 ">
      {/* Header */}
      <div className="mb-3">
        <button
          onClick={handleCancel}
          className="flex items-center text-gray-600 hover:text-gray-900 mb-2"
        >
          <ArrowLeft className="h-5 w-5 mr-2" />
          Back to Segment
        </button>

        {isLoading && (
          <div className="mb-3 flex items-center gap-2 rounded-lg border border-blue-200 bg-blue-50 px-4 py-3 text-sm text-blue-700">
            <div className="h-4 w-4 animate-spin rounded-full border-2 border-blue-300 border-t-blue-600" />
            Loading…
          </div>
        )}
        {loadError && !isLoading && (
          <div className="mb-3 flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
            {loadError}
          </div>
        )}

        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-3xl font-bold text-gray-900">{isNew ? 'New Segment' : 'Edit Segment'}</h1>
            <p className="text-gray-600 mt-1">{isNew ? 'Define who belongs to the segment' : 'Modify segment criteria and settings'}</p>
          </div>
          <div className="flex gap-3">
            <button
              onClick={handleCancel}
              className="flex items-center gap-2 px-4 py-2 border border-gray-300 rounded-lg hover:bg-gray-50"
            >
              <X className="h-4 w-4" />
              <span>Cancel</span>
            </button>
            <button
              onClick={handleSave}
              disabled={saving || isLoading}
              className="flex items-center gap-2 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-50"
            >
              <Save className="h-4 w-4" />
              <span>{saving ? 'Saving…' : isNew ? 'Create Segment' : 'Save Changes'}</span>
            </button>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-3">
        {/* Main Form */}
        <div className="lg:col-span-2 space-y-3">
          {/* Basic Information */}
          <div className="bg-white rounded-lg border border-gray-200 p-3">
            <h2 className="text-lg font-semibold text-gray-900 mb-2">Basic Information</h2>

            <div className="space-y-2">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Segment Name *
                </label>
                <input
                  type="text"
                  value={formData.name}
                  onChange={(e) => handleFieldChange('name', e.target.value)}
                  className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                  placeholder="Enter segment name"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Description
                </label>
                <textarea
                  value={formData.description}
                  onChange={(e) => handleFieldChange('description', e.target.value)}
                  rows={3}
                  className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                  placeholder="Enter segment description"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Status
                </label>
                <select
                  value={formData.status}
                  onChange={(e) => handleFieldChange('status', e.target.value)}
                  className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                >
                  <option value="active">Active</option>
                  <option value="inactive">Inactive</option>
                </select>
              </div>
            </div>
          </div>

          {/* Criteria Builder */}
          <div className="bg-white rounded-lg border border-gray-200 p-3">
            <div className="flex items-center justify-between mb-2">
              <h2 className="text-lg font-semibold text-gray-900">Segment Criteria</h2>
              <button
                onClick={handleAddCriteria}
                className="flex items-center gap-2 px-3 py-1.5 bg-blue-600 text-white rounded-lg hover:bg-blue-700 text-sm"
              >
                <Plus className="h-4 w-4" />
                <span>Add Rule</span>
              </button>
            </div>

            <div className="space-y-3">
              {(formData.criteria ?? []).map((rule, index) => (
                <div key={rule.id} className="flex items-start gap-3 p-3 bg-gray-50 rounded-lg">
                  {index > 0 && (
                    <div className="flex items-center justify-center w-16 pt-2">
                      <span className="text-sm font-medium text-gray-500">AND</span>
                    </div>
                  )}

                  <div className="flex-1 grid grid-cols-1 md:grid-cols-3 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-gray-700 mb-1">
                        Field
                      </label>
                      <select
                        value={rule.field}
                        onChange={(e) => handleCriteriaChange(rule.id, 'field', e.target.value)}
                        className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 text-sm"
                      >
                        {!fieldOptions.some((o) => o.value === rule.field) && (
                          <option value={rule.field}>{rule.field} (not recorded)</option>
                        )}
                        {fieldOptions.map(option => (
                          <option key={option.value} value={option.value}>
                            {option.label}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-gray-700 mb-1">
                        Operator
                      </label>
                      <select
                        value={rule.operator}
                        onChange={(e) => handleCriteriaChange(rule.id, 'operator', e.target.value)}
                        className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 text-sm"
                      >
                        {OPERATOR_OPTIONS.map(option => (
                          <option key={option.value} value={option.value}>
                            {option.label}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-gray-700 mb-1">
                        Value
                      </label>
                      <input
                        type="text"
                        value={rule.value}
                        onChange={(e) => handleCriteriaChange(rule.id, 'value', e.target.value)}
                        className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 text-sm"
                        placeholder="Enter value"
                      />
                    </div>
                  </div>

                  <button
                    onClick={() => handleRemoveCriteria(rule.id)}
                    className="mt-6 p-2 text-red-600 hover:bg-red-50 rounded-lg transition-colors"
                    title="Remove rule"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              ))}

              {(formData.legacy ?? []).length > 0 && (
                <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800">
                  <p className="font-medium">Free-text criteria from an older version</p>
                  <p className="mt-1 text-xs">These can&apos;t be evaluated and are removed when you save. Rebuild them as rules: {(formData.legacy ?? []).join('; ')}</p>
                </div>
              )}

              {(formData.criteria ?? []).length === 0 && (
                <div className="text-center py-8 text-gray-500">
                  <AlertCircle className="h-12 w-12 mb-3 text-gray-400" />
                  <p className="text-sm">No criteria defined yet</p>
                  <p className="text-xs mt-1">Click "Add Rule" to start building your segment</p>
                </div>
              )}
            </div>

            <div className="mt-4 p-3 bg-blue-50 rounded-lg">
              <div className="flex items-start gap-2">
                <Info className="h-5 w-5 text-blue-600 mt-0.5 flex-shrink-0" />
                <div className="text-sm text-blue-800">
                  <p className="font-medium">Criteria Logic</p>
                  <p className="mt-1">All criteria rules are combined with AND logic. Customers must match ALL rules to be included in this segment.</p>
                </div>
              </div>
            </div>
          </div>

          {/* Criteria Summary */}
          <div className="bg-white rounded-lg border border-gray-200 p-3">
            <h2 className="text-lg font-semibold text-gray-900 mb-2">Criteria Summary</h2>
            <div className="space-y-2">
              {(formData.criteria ?? []).map((rule, index) => (
                <div key={rule.id} className="flex items-center gap-2 text-sm">
                  {index > 0 && <span className="text-gray-500 font-medium">AND</span>}
                  <span className="px-2 py-1 bg-blue-100 text-blue-700 rounded font-medium">
                    {getFieldLabel(rule.field)}
                  </span>
                  <span className="text-gray-600">
                    {getOperatorLabel(rule.operator)}
                  </span>
                  <span className="px-2 py-1 bg-gray-100 text-gray-700 rounded font-mono">
                    {rule.value || '(empty)'}
                  </span>
                </div>
              ))}
              {(formData.criteria ?? []).length === 0 && (
                <p className="text-sm text-gray-500 italic">No criteria defined</p>
              )}
            </div>
          </div>
        </div>

        {/* Sidebar - Preview */}
        <div className="lg:col-span-1">
          <div className="bg-white rounded-lg border border-gray-200 p-3 sticky top-6">
            <h2 className="text-lg font-semibold text-gray-900 mb-2">Preview</h2>

            {/* Estimated Count */}
            <div className="mb-3">
              <div className="flex items-center justify-between mb-2">
                <span className="text-sm font-medium text-gray-600">Estimated Customers</span>
                <Target className="h-5 w-5 text-blue-600" />
              </div>
              <div className="text-3xl font-bold text-gray-900 mb-1">
                {estimate?.customerCount != null ? (estimate.customerCount ?? 0).toLocaleString() : '—'}
              </div>
              <div className="flex items-center gap-1 text-sm text-gray-500">
                <Users className="h-4 w-4" />
                <span>
                  {estimateError
                    ? estimateError
                    : !estimate
                      ? 'counting…'
                      : (estimate.unmeasurable ?? []).length
                        ? `can't evaluate: ${(estimate.unmeasurable ?? []).join(', ')}`
                        : 'matching all criteria'}
                </span>
              </div>
              {estimate?.totalRevenue != null && (
                <p className="mt-2 text-xs text-gray-500">
                  Sales orders: {(estimate.totalRevenue ?? 0).toLocaleString()} total, {(estimate.avgLifetimeValue ?? 0).toLocaleString()} per customer
                </p>
              )}
            </div>

            {/* Status Preview */}
            <div className="mb-3 p-3 rounded-lg bg-gray-50">
              <div className="flex items-center justify-between mb-2">
                <span className="text-sm font-medium text-gray-700">Segment Status</span>
                <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${
                  formData.status === 'active'
                    ? 'bg-green-100 text-green-800'
                    : 'bg-gray-100 text-gray-800'
                }`}>
                  {formData.status}
                </span>
              </div>
              <p className="text-xs text-gray-600">
                {formData.status === 'active'
                  ? 'Membership is recalculated from customer records every time the segment is opened'
                  : 'Inactive segments are kept but hidden from active counts'}
              </p>
            </div>

            {/* Unsaved Changes Warning */}
            {hasUnsavedChanges && (
              <div className="p-3 bg-yellow-50 border border-yellow-200 rounded-lg">
                <div className="flex items-start gap-2">
                  <AlertCircle className="h-5 w-5 text-yellow-600 mt-0.5 flex-shrink-0" />
                  <div className="text-sm text-yellow-800">
                    <p className="font-medium">Unsaved Changes</p>
                    <p className="mt-1 text-xs">Don't forget to save your changes before leaving this page.</p>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
