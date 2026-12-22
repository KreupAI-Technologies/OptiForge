'use client';

import { useState, useEffect, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { AILeadScoreCard } from '@/components/crm';
import type { AILeadScore } from '@/components/crm';
import { ArrowLeft, Plus, RefreshCw, Trash2, Edit } from 'lucide-react';
import { crmService } from '@/services/crm.service';
import { RecordFormDialog, type FieldDef } from '@/components/crm/RecordFormDialog';

interface ScoredLead {
  leadId: string;
  leadName: string;
  leadCompany: string;
  score: AILeadScore;
  matchedRules: Array<{ name: string; points: number }>;
}

interface ScoringRule {
  id?: string;
  name: string;
  category: string;
  field: string;
  operator: string;
  value: string | null;
  points: number;
  isActive?: boolean;
}

const RULE_FIELDS: FieldDef[] = [
  { key: 'name', label: 'Rule name', required: true, wide: true },
  { key: 'category', label: 'Category', type: 'select', required: true, options: ['demographic', 'firmographic', 'engagement', 'behavior', 'source'] },
  {
    key: 'field',
    label: 'Lead field',
    type: 'select',
    required: true,
    options: [
      'email', 'phone', 'website', 'title', 'industry', 'employeeCount', 'annualRevenue', 'country', 'state', 'city',
      'leadSource', 'campaign', 'rating', 'status', 'estimatedValue', 'probability', 'productInterest', 'tags',
      'emailOptIn', 'activity.calls', 'activity.emails', 'activity.meetings', 'activity.total', 'activity.daysSinceLastActivity',
    ],
  },
  {
    key: 'operator',
    label: 'Operator',
    type: 'select',
    required: true,
    options: ['equals', 'not_equals', 'contains', 'not_contains', 'in', 'greater_than', 'greater_or_equal', 'less_than', 'less_or_equal', 'is_empty', 'is_not_empty'],
  },
  { key: 'value', label: 'Value (for "in": comma separated)' },
  { key: 'points', label: 'Points (-100 to 100)', type: 'number', required: true },
  { key: 'isActive', label: 'Active', type: 'checkbox' },
];

function toScoredLead(raw: any): ScoredLead {
  const s = raw?.score ?? {};
  return {
    leadId: String(raw?.leadId ?? ''),
    leadName: raw?.leadName || 'Unnamed lead',
    leadCompany: raw?.leadCompany ?? '',
    matchedRules: Array.isArray(s.matchedRules) ? s.matchedRules : [],
    score: {
      currentScore: Number(s.currentScore ?? 0),
      previousScore: Number(s.previousScore ?? 0),
      rating: s.rating ?? 'cold',
      trend: s.trend ?? 'stable',
      factors: s.factors ?? {},
      prediction: {
        conversionProbability: Number(s.prediction?.conversionProbability ?? 0),
        timeToConvert: Number(s.prediction?.timeToConvert ?? 0),
        recommendedActions: Array.isArray(s.prediction?.recommendedActions) ? s.prediction.recommendedActions : [],
        confidence: Number(s.prediction?.confidence ?? 0),
      },
    },
  };
}

export default function LeadScoringPage() {
  const router = useRouter();
  const [leads, setLeads] = useState<ScoredLead[]>([]);
  const [rules, setRules] = useState<ScoringRule[]>([]);
  const [usingDefaults, setUsingDefaults] = useState(true);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [editing, setEditing] = useState<ScoringRule | 'new' | null>(null);
  // Recommendations dismissed in this session, per lead.
  const [dismissed, setDismissed] = useState<Record<string, string[]>>({});

  const load = useCallback(async () => {
    setIsLoading(true);
    setLoadError(null);
    try {
      const [scored, ruleSet] = await Promise.all([
        crmService.leadScoring.getScoredLeads(50),
        crmService.leadScoring.getRules(),
      ]);
      setLeads((scored?.leads ?? []).map(toScoredLead));
      setRules(ruleSet?.rules ?? []);
      setUsingDefaults(Boolean(ruleSet?.usingDefaults));
    } catch (err: any) {
      setLoadError(err?.message ?? 'Failed to load lead scoring.');
      setLeads([]);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const act = async (fn: () => Promise<unknown>, done?: string) => {
    setBusy(true);
    setLoadError(null);
    setNotice(null);
    try {
      await fn();
      if (done) setNotice(done);
      await load();
    } catch (e: any) {
      setLoadError(e?.message ?? 'The change could not be saved');
    } finally {
      setBusy(false);
    }
  };

  // Accepting a recommendation puts it on the lead as a task.
  const handleAcceptRecommendation = (lead: ScoredLead) => async (action: string) => {
    await act(
      () =>
        crmService.activityRecords.create({
          type: 'task',
          subject: action,
          status: 'todo',
          priority: lead.score.rating === 'hot' ? 'high' : 'medium',
          relatedType: 'lead',
          relatedId: lead.leadId,
          relatedTo: lead.leadName,
          description: `From the lead score recommendations (score ${lead.score.currentScore}).`,
        }),
      `Task "${action}" added to ${lead.leadName}.`,
    );
    setDismissed((d) => ({ ...d, [lead.leadId]: [...(d[lead.leadId] ?? []), action] }));
  };

  const handleRejectRecommendation = (lead: ScoredLead) => (action: string) => {
    setDismissed((d) => ({ ...d, [lead.leadId]: [...(d[lead.leadId] ?? []), action] }));
  };

  const withoutDismissed = (lead: ScoredLead): AILeadScore => ({
    ...lead.score,
    prediction: {
      ...lead.score.prediction,
      recommendedActions: (lead.score.prediction.recommendedActions ?? []).filter((a) => !(dismissed[lead.leadId] ?? []).includes(a)),
    },
  });

  const saveRule = async (values: Record<string, any>) => {
    const payload = { ...values, value: values.value ?? null, points: Number(values.points) };
    if (editing && editing !== 'new' && editing.id) await crmService.leadScoring.updateRule(editing.id, payload);
    else await crmService.leadScoring.createRule(payload);
    setEditing(null);
    await load();
  };

  const featured = leads[0];
  const compactLeads = leads.slice(1);

  return (
    <div className="w-full h-full flex flex-col bg-gray-50">
      <div className="flex-1 px-3 py-2 overflow-auto">
        <button
          onClick={() => router.push('/crm/advanced-features')}
          className="flex items-center gap-2 text-gray-600 hover:text-gray-900 mb-2"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Advanced Features
        </button>

        {isLoading && (
          <div className="mb-3 flex items-center gap-2 rounded-lg border border-blue-200 bg-blue-50 px-4 py-3 text-sm text-blue-700">
            <div className="h-4 w-4 animate-spin rounded-full border-2 border-blue-300 border-t-blue-600" />
            Loading…
          </div>
        )}
        {loadError && (
          <div className="mb-3 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{loadError}</div>
        )}
        {notice && (
          <div className="mb-3 rounded-lg border border-green-200 bg-green-50 px-4 py-3 text-sm text-green-800">{notice}</div>
        )}

        <div className="space-y-3">
          <div className="bg-white rounded-lg border border-gray-200 p-3">
            <div className="flex items-start justify-between gap-3 mb-2">
              <div>
                <h2 className="text-xl font-bold text-gray-900">Lead Scoring</h2>
                <p className="text-gray-600">
                  Each lead is scored by the scoring rules below. The conversion outlook is the share of closed leads in the same score band that were won.
                </p>
              </div>
              <button
                onClick={() => act(() => crmService.leadScoring.recalculate().then((r) => setNotice(`${r.updated} lead score(s) updated.`)))}
                disabled={busy}
                className="inline-flex items-center gap-2 px-3 py-2 border border-gray-300 rounded-lg hover:bg-gray-50 text-sm disabled:opacity-50"
              >
                <RefreshCw className="h-4 w-4" />
                Recalculate & save scores
              </button>
            </div>
            {featured ? (
              <AILeadScoreCard
                leadName={featured.leadName}
                leadCompany={featured.leadCompany}
                score={withoutDismissed(featured)}
                onAcceptRecommendation={handleAcceptRecommendation(featured)}
                onRejectRecommendation={handleRejectRecommendation(featured)}
                showPredictions={true}
              />
            ) : (
              !isLoading && <div className="py-8 text-center text-sm text-gray-500">No open leads to score yet.</div>
            )}
          </div>

          <div className="bg-white rounded-lg border border-gray-200 p-3">
            <div className="flex items-center justify-between mb-2">
              <div>
                <h3 className="text-lg font-bold text-gray-900">Scoring rules</h3>
                {usingDefaults && (
                  <p className="text-sm text-amber-700">Using the built-in default rules. Save them as this company&apos;s rules to change them.</p>
                )}
              </div>
              {usingDefaults ? (
                <button
                  onClick={() => act(() => crmService.leadScoring.adoptDefaults(), 'Default rules saved for this company.')}
                  disabled={busy}
                  className="px-3 py-2 bg-blue-600 text-white rounded-lg text-sm disabled:opacity-50"
                >
                  Customize rules
                </button>
              ) : (
                <button onClick={() => setEditing('new')} className="inline-flex items-center gap-1 px-3 py-2 bg-blue-600 text-white rounded-lg text-sm">
                  <Plus className="h-4 w-4" /> Add rule
                </button>
              )}
            </div>
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-gray-500 border-b">
                  <th className="py-2">Rule</th>
                  <th className="py-2">Category</th>
                  <th className="py-2">Condition</th>
                  <th className="py-2 text-right">Points</th>
                  <th className="py-2" />
                </tr>
              </thead>
              <tbody>
                {rules.map((r, i) => (
                  <tr key={r.id ?? i} className={`border-b ${r.isActive === false ? 'text-gray-400' : ''}`}>
                    <td className="py-2">{r.name}</td>
                    <td className="py-2">{r.category}</td>
                    <td className="py-2 font-mono text-xs">
                      {r.field} {r.operator} {r.value ?? ''}
                    </td>
                    <td className="py-2 text-right">{r.points > 0 ? `+${r.points}` : r.points}</td>
                    <td className="py-2 text-right whitespace-nowrap">
                      {!usingDefaults && r.id && (
                        <>
                          <button onClick={() => setEditing(r)} aria-label="Edit rule" className="p-1 text-blue-600">
                            <Edit className="h-4 w-4" />
                          </button>
                          <button
                            onClick={() => window.confirm(`Delete rule "${r.name}"?`) && act(() => crmService.leadScoring.deleteRule(r.id!))}
                            aria-label="Delete rule"
                            className="p-1 text-red-600"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {compactLeads.length > 0 && (
            <div className="bg-white rounded-lg border border-gray-200 p-3">
              <h3 className="text-lg font-bold text-gray-900 mb-2">Other open leads, highest score first</h3>
              <div className="space-y-3">
                {compactLeads.map((lead) => (
                  <AILeadScoreCard
                    key={lead.leadId}
                    leadName={lead.leadName}
                    leadCompany={lead.leadCompany}
                    score={withoutDismissed(lead)}
                    compact={true}
                  />
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      {editing && (
        <RecordFormDialog
          title={editing === 'new' ? 'Add scoring rule' : `Edit ${editing.name}`}
          fields={RULE_FIELDS}
          initial={editing === 'new' ? { category: 'engagement', operator: 'equals', points: 10, isActive: true } : editing}
          wide
          onClose={() => setEditing(null)}
          onSave={saveRule}
        />
      )}
    </div>
  );
}
