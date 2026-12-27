'use client';

import React, { useState } from 'react';
import { Button } from '@/components/ui/button';
import ViewDialog from '@/components/sales/ViewDialog';
import { EstimateTemplate, estimationTemplateService } from '@/services/estimation-template.service';

export type TemplateDialogMode = 'view' | 'edit' | 'copy' | 'new';

const TITLE: Record<TemplateDialogMode, string> = {
  view: 'Estimate template',
  edit: 'Edit estimate template',
  copy: 'Copy estimate template',
  new: 'New estimate template',
};

/** Markups are stored either as rows or as { costType: percent }. */
function markups(t?: EstimateTemplate | null): Array<[string, number]> {
  const m: unknown = t?.defaultMarkups;
  if (Array.isArray(m)) return m.map((x: any) => [x.name || x.costType || 'Markup', Number(x.markupPercentage) || 0]);
  return m && typeof m === 'object' ? Object.entries(m).map(([k, v]) => [k, Number(v) || 0]) : [];
}

/** Shows, edits, copies or creates an estimate template (not a BOQ template: those have their own pages). */
export default function EstimateTemplateDialog({
  mode,
  template,
  onClose,
  onSaved,
}: {
  mode: TemplateDialogMode;
  template?: EstimateTemplate | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [name, setName] = useState(mode === 'copy' ? `${template?.name ?? ''} (copy)` : (template?.name ?? ''));
  const [category, setCategory] = useState(template?.category ?? '');
  const [description, setDescription] = useState(template?.description ?? '');
  const [contingency, setContingency] = useState(String(Number(template?.defaultContingencyPercentage) || 0));
  const [validity, setValidity] = useState(String(template?.defaultValidityDays ?? 30));
  const [active, setActive] = useState(template?.isActive !== false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const save = async () => {
    if (!name.trim()) return setError('Give the template a name');
    const values = {
      name: name.trim(),
      category: category.trim(),
      description: description.trim(),
      defaultContingencyPercentage: Number(contingency) || 0,
      defaultValidityDays: Number(validity) || 30,
      isActive: active,
    };
    setSaving(true);
    setError(null);
    try {
      if (mode === 'edit' && template) {
        await estimationTemplateService.updateTemplate(template.id, values);
      } else {
        await estimationTemplateService.createTemplate({
          templateType: template?.templateType ?? 'Cost Estimate',
          defaultCurrency: template?.defaultCurrency,
          sections: template?.sections ?? [],
          defaultMarkups: template?.defaultMarkups,
          defaultOverheads: template?.defaultOverheads,
          defaultPaymentTerms: template?.defaultPaymentTerms,
          ...values,
          isDefault: false,
        });
      }
      onSaved();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save the template');
      setSaving(false);
    }
  };

  const input = 'w-full rounded border border-gray-300 px-2 py-1.5 text-sm';
  const sections = (template?.sections ?? []) as Array<{ name?: string; costType?: string }>;

  return (
    <ViewDialog
      title={mode === 'view' ? (template?.name ?? TITLE.view) : TITLE[mode]}
      subtitle={mode === 'view' ? template?.category : undefined}
      onClose={onClose}
      actions={
        mode === 'view' ? undefined : (
          <Button type="button" onClick={save} disabled={saving}>
            {saving ? 'Saving…' : 'Save'}
          </Button>
        )
      }
    >
      {error && <p className="mb-2 text-red-600">{error}</p>}
      {mode === 'view' ? (
        <div className="space-y-3">
          {template?.description && <p className="text-gray-700">{template.description}</p>}
          <dl className="grid grid-cols-2 gap-x-3 gap-y-1">
            <dt className="text-gray-500">Contingency</dt>
            <dd>{Number(template?.defaultContingencyPercentage) || 0}%</dd>
            <dt className="text-gray-500">Valid for</dt>
            <dd>{template?.defaultValidityDays ?? 30} days</dd>
          </dl>
          <div>
            <h3 className="font-semibold text-gray-900">Sections</h3>
            {sections.length === 0 ? (
              <p className="text-gray-500">None</p>
            ) : (
              <ul className="mt-1 divide-y divide-gray-100">
                {sections.map((s) => (
                  <li key={`${s.name}-${s.costType}`} className="flex justify-between py-1">
                    <span>{s.name ?? 'Section'}</span>
                    <span className="text-gray-500">{s.costType ?? ''}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
          <div>
            <h3 className="font-semibold text-gray-900">Markups</h3>
            {markups(template).length === 0 ? (
              <p className="text-gray-500">None</p>
            ) : (
              <ul className="mt-1 divide-y divide-gray-100">
                {markups(template).map(([label, percent]) => (
                  <li key={label} className="flex justify-between py-1">
                    <span>{label}</span>
                    <span className="tabular-nums">{percent}%</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-2">
          <label className="col-span-2">
            <span className="text-xs text-gray-600">Name</span>
            <input className={input} value={name} onChange={(e) => setName(e.target.value)} />
          </label>
          <label className="col-span-2">
            <span className="text-xs text-gray-600">Category</span>
            <input className={input} value={category} onChange={(e) => setCategory(e.target.value)} />
          </label>
          <label className="col-span-2">
            <span className="text-xs text-gray-600">Description</span>
            <textarea rows={3} className={input} value={description} onChange={(e) => setDescription(e.target.value)} />
          </label>
          <label>
            <span className="text-xs text-gray-600">Contingency %</span>
            <input type="number" min={0} className={input} value={contingency} onChange={(e) => setContingency(e.target.value)} />
          </label>
          <label>
            <span className="text-xs text-gray-600">Valid for (days)</span>
            <input type="number" min={1} className={input} value={validity} onChange={(e) => setValidity(e.target.value)} />
          </label>
          <label className="col-span-2 flex items-center gap-2">
            <input type="checkbox" checked={active} onChange={(e) => setActive(e.target.checked)} />
            <span>Active</span>
          </label>
        </div>
      )}
    </ViewDialog>
  );
}
