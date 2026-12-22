'use client';

import React, { useEffect, useState } from 'react';
import { ModalWrapper } from '@/components/ui/ModalWrapper';
import { procurementRiskAssessmentService } from '@/services/procurement-risk-assessment.service';

const CATEGORIES = ['supply-chain', 'financial', 'compliance', 'operational', 'strategic', 'geopolitical'];
const STATUSES = ['identified', 'assessed', 'mitigating', 'monitoring', 'closed'];
const LEVELS = ['low', 'medium', 'high', 'critical'];

/** Records a risk assessment for one supplier (procurement/risk-assessments). */
export function SupplierRiskUpdateModal({
  supplier,
  onClose,
  onSaved,
}: {
  supplier: { id: string; name: string; category?: string } | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [form, setForm] = useState({
    category: 'supply-chain',
    riskLevel: 'medium',
    likelihood: '3',
    impact: '3',
    status: 'assessed',
    mitigationPlan: '',
    reviewDate: '',
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!supplier) return;
    setError(null);
    setForm((f) => ({
      ...f,
      category: supplier.category && CATEGORIES.includes(supplier.category) ? supplier.category : f.category,
      mitigationPlan: '',
    }));
  }, [supplier]);

  const set =
    (k: keyof typeof form) =>
    (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) =>
      setForm({ ...form, [k]: e.target.value });

  const save = async () => {
    if (!supplier) return;
    const likelihood = Number(form.likelihood);
    const impact = Number(form.impact);
    if (![likelihood, impact].every((n) => Number.isInteger(n) && n >= 1 && n <= 5)) {
      setError('Likelihood and impact are whole numbers from 1 to 5.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await procurementRiskAssessmentService.createAssessment({
        supplierId: supplier.id,
        category: form.category,
        riskLevel: form.riskLevel,
        likelihood,
        impact,
        status: form.status,
        mitigationPlan: (form.mitigationPlan ?? '').trim() || undefined,
        reviewDate: form.reviewDate || undefined,
      });
      onSaved();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save the assessment');
    } finally {
      setBusy(false);
    }
  };

  const input = 'mt-1 w-full border rounded-lg px-3 py-2';
  return (
    <ModalWrapper
      isOpen={!!supplier}
      onClose={onClose}
      title={`Update risk: ${supplier?.name ?? ''}`}
      description="Saves a new risk assessment for this supplier."
      size="md"
      footer={
        <div className="flex justify-end gap-2">
          <button onClick={onClose} className="px-4 py-2 border rounded-lg">Cancel</button>
          <button onClick={save} disabled={busy} className="px-4 py-2 bg-blue-600 text-white rounded-lg disabled:opacity-50">
            {busy ? 'Saving…' : 'Save assessment'}
          </button>
        </div>
      }
    >
      {error && <div className="mb-2 rounded bg-red-50 px-3 py-2 text-sm text-red-700">{error}</div>}
      <div className="grid grid-cols-2 gap-3 text-sm">
        <label>
          Category
          <select className={input} value={form.category} onChange={set('category')}>
            {CATEGORIES.map((c) => <option key={c} value={c}>{c.replace(/-/g, ' ')}</option>)}
          </select>
        </label>
        <label>
          Risk level
          <select className={input} value={form.riskLevel} onChange={set('riskLevel')}>
            {LEVELS.map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
        </label>
        <label>Likelihood (1-5)<input type="number" min={1} max={5} className={input} value={form.likelihood} onChange={set('likelihood')} /></label>
        <label>Impact (1-5)<input type="number" min={1} max={5} className={input} value={form.impact} onChange={set('impact')} /></label>
        <label>
          Status
          <select className={input} value={form.status} onChange={set('status')}>
            {STATUSES.map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
        </label>
        <label>Next review<input type="date" className={input} value={form.reviewDate} onChange={set('reviewDate')} /></label>
        <label className="col-span-2">
          Mitigation plan
          <textarea rows={3} className={input} value={form.mitigationPlan} onChange={set('mitigationPlan')} />
        </label>
      </div>
    </ModalWrapper>
  );
}
