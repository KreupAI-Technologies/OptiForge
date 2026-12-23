'use client';

import { DataGrid } from '@/components/data-grid';
import { Button } from '@/components/ui/button';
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
    <div className="w-full h-full flex flex-col">
      <div className="flex-1 px-3 py-2 overflow-auto">
        <button
          onClick={() => router.push('/crm/advanced-features')}
          className="flex items-center gap-2 text-gray-600 hover:text-gray-900 mb-2"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Advanced Features
        </button>

        {isLoading && (
          <div className="mb-2 flex items-center gap-2 rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-sm text-blue-700">
            <div className="h-4 w-4 animate-spin rounded-full border-2 border-blue-300 border-t-blue-600" />
            Loading…
          </div>
        )}
        {loadError && (
          <div className="mb-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{loadError}</div>
        )}
        {notice && (
          <div className="mb-2 rounded-lg border border-green-200 bg-green-50 px-3 py-2 text-sm text-green-800">{notice}</div>
        )}

        <div className="space-y-2">
          <div className="bg-white rounded-lg border border-gray-200 p-3">
            <div className="flex items-start justify-between gap-3 mb-2">
              <div>
                <h2 className="text-base font-semibold text-gray-900">Lead Scoring</h2>
                <p className="text-gray-600">
                  Each lead is scored by the scoring rules below. The conversion outlook is the share of closed leads in the same score band that were won.
                </p>
              </div>
              <Button
                variant="outline"
                onClick={() => act(() => crmService.leadScoring.recalculate().then((r) => setNotice(`${r.updated} lead score(s) updated.`)))}
                disabled={busy}
              >
                <RefreshCw />
                Recalculate & save scores
              </Button>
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
              !isLoading && <div className="py-6 text-center text-sm text-gray-500">No open leads to score yet.</div>
            )}
          </div>

          <div className="bg-white rounded-lg border border-gray-200 p-3">
            <div className="flex items-center justify-between mb-2">
              <div>
                <h3 className="text-sm font-semibold text-gray-900">Scoring rules</h3>
                {usingDefaults && (
                  <p className="text-sm text-amber-700">Using the built-in default rules. Save them as this company&apos;s rules to change them.</p>
                )}
              </div>
              {usingDefaults ? (
                <Button
                  onClick={() => act(() => crmService.leadScoring.adoptDefaults(), 'Default rules saved for this company.')}
                  disabled={busy}
                >
                  Customize rules
                </Button>
              ) : (
                <Button onClick={() => setEditing('new')}>
                  <Plus /> Add rule
                </Button>
              )}
            </div>
            <DataGrid emptyText={null}>
              <thead>
                <tr className="text-gray-500">
                  <th>Rule</th>
                  <th>Category</th>
                  <th>Condition</th>
                  <th className="text-right">Points</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {rules.map((r, i) => (
                  <tr key={r.id ?? i} className={`border-b ${r.isActive === false ? 'text-gray-400' : ''}`}>
                    <td>{r.name}</td>
                    <td>{r.category}</td>
                    <td className="font-mono">
                      {r.field} {r.operator} {r.value ?? ''}
                    </td>
                    <td className="text-right">{r.points > 0 ? `+${r.points}` : r.points}</td>
                    <td className="text-right">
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
            </DataGrid>
          </div>

          {compactLeads.length > 0 && (
            <div className="bg-white rounded-lg border border-gray-200 p-3">
              <h3 className="text-sm font-semibold text-gray-900 mb-2">Other open leads, highest score first</h3>
              <div className="space-y-2">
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
