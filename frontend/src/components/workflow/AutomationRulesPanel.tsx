'use client';

import { dateTimeText } from '@/lib/date-text';
import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { Bell, Mail, MessageSquare, Pause, Pencil, Play, Plus, Send, Trash2, Zap } from 'lucide-react';
import { AutomationRuleForm, ruleToForm } from './AutomationRuleForm';
import {
  automationError,
  inAutomationScope,
  reportSummary,
  workflowAutomationService,
  type AUTOMATION_SCOPES,
  type AutomationCatalogueDTO,
  type AutomationRuleDTO,
} from '@/services/workflow-automation.service';

const ICON = { notify: Bell, email: Mail, sms: MessageSquare } as const;

/**
 * The event rules that concern one screen (finance, procurement, or all on
 * IT admin), edited in place. They are Workflow > Automation rules: one list,
 * one engine, so an event is never announced twice by two rule lists.
 */
export function AutomationRulesPanel({
  scope,
  category,
  title = 'Alert rules',
  onRules,
}: {
  scope?: keyof typeof AUTOMATION_SCOPES;
  category?: string;
  title?: string;
  /** Called with the rules shown, after every load (for a page's own counters). */
  onRules?: (rules: AutomationRuleDTO[]) => void;
}) {
  const [rules, setRules] = useState<AutomationRuleDTO[]>([]);
  const [catalogue, setCatalogue] = useState<AutomationCatalogueDTO | null>(null);
  const [editing, setEditing] = useState<AutomationRuleDTO | 'new' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [results, setResults] = useState<Record<string, string>>({});

  const load = useCallback(async () => {
    try {
      const all = await workflowAutomationService.findAll('');
      const shown = all.filter((r) => r.trigger === 'event' && inAutomationScope(r.triggerDetails, scope));
      setRules(shown);
      onRules?.(shown);
    } catch (e) {
      setError(automationError(e));
    }
  }, [scope, onRules]);

  useEffect(() => {
    void load();
    workflowAutomationService.catalogue().then(setCatalogue).catch(() => setCatalogue(null));
  }, [load]);

  const label = (type?: string) => catalogue?.events.find((e) => e.type === type)?.label ?? type ?? '';

  const act = async (rule: AutomationRuleDTO, fn: () => Promise<string | void>) => {
    setError(null);
    try {
      const msg = await fn();
      if (msg) setResults((r) => ({ ...r, [rule.id]: msg }));
      await load();
    } catch (e) {
      setResults((r) => ({ ...r, [rule.id]: automationError(e) }));
    }
  };

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-lg font-semibold text-gray-900">{title}</h2>
          <p className="text-xs text-gray-500">
            When a business event happens, tell people by in-app notification, email or SMS. All rules are also listed under{' '}
            <Link href="/workflow/automation" className="text-blue-600 hover:underline">
              Workflow &gt; Automation
            </Link>
            .
          </p>
        </div>
        <button
          onClick={() => setEditing('new')}
          className="inline-flex items-center gap-1 px-3 py-2 text-sm bg-blue-600 text-white rounded-lg hover:bg-blue-700"
        >
          <Plus className="w-4 h-4" /> New rule
        </button>
      </div>

      {error && <div className="p-3 rounded-lg border border-red-200 bg-red-50 text-sm text-red-700">{error}</div>}

      {editing && (
        <AutomationRuleForm
          key={editing === 'new' ? 'new' : editing.id}
          scope={scope}
          initial={editing === 'new' ? ruleToForm(undefined, { category }) : ruleToForm(editing)}
          submitLabel={editing === 'new' ? 'Create rule' : 'Save rule'}
          onCancel={() => setEditing(null)}
          onSubmit={async (value) => {
            if (editing === 'new') await workflowAutomationService.create('', value);
            else await workflowAutomationService.update('', editing.id, value);
            setEditing(null);
            await load();
          }}
        />
      )}

      {rules.length === 0 && !editing && <p className="text-sm text-gray-500">No rules yet.</p>}

      {rules.map((rule) => (
        <div key={rule.id} className="bg-white border border-gray-200 rounded-lg p-4">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <Zap className="w-4 h-4 text-gray-500" />
                <Link href={`/workflow/automation/view/${rule.id}`} className="font-medium text-gray-900 hover:underline">
                  {rule.name}
                </Link>
                <span
                  className={`text-xs px-2 py-0.5 rounded border ${
                    rule.status === 'active' ? 'bg-green-50 text-green-700 border-green-200' : 'bg-gray-50 text-gray-600 border-gray-200'
                  }`}
                >
                  {rule.status === 'active' ? 'Active' : 'Paused'}
                </span>
              </div>
              <div className="text-sm text-gray-600 mt-1">When: {label(rule.triggerDetails)}</div>
              <div className="flex flex-wrap gap-3 mt-1 text-sm text-gray-700">
                {(rule.actions ?? []).map((a, i) => {
                  const I = ICON[a.type] ?? Bell;
                  const who = [...(a.roles ?? []), ...(a.users ?? []), ...(a.to ?? [])].join(', ');
                  return (
                    <span key={i} className="inline-flex items-center gap-1">
                      <I className="w-4 h-4" /> {who || 'nobody'}
                    </span>
                  );
                })}
              </div>
              <div className="text-xs text-gray-500 mt-1">
                Ran {rule.executionCount ?? 0} time{rule.executionCount === 1 ? '' : 's'}
                {rule.lastRun ? `, last ${dateTimeText(rule.lastRun)}` : ''}
              </div>
              {results[rule.id] && <div className="text-xs text-gray-700 mt-2">{results[rule.id]}</div>}
            </div>
            <div className="flex gap-1 shrink-0">
              <button
                title="Send it now, without an event"
                onClick={() =>
                  void act(rule, async () => {
                    const { report } = await workflowAutomationService.run('', rule.id);
                    return reportSummary(report);
                  })
                }
                className="p-2 hover:bg-gray-100 rounded"
                aria-label="Run now"
              >
                <Send className="w-4 h-4" />
              </button>
              <button
                title={rule.status === 'active' ? 'Pause' : 'Switch on'}
                onClick={() =>
                  void act(rule, async () => {
                    await workflowAutomationService.update('', rule.id, { status: rule.status === 'active' ? 'paused' : 'active' });
                  })
                }
                className="p-2 hover:bg-gray-100 rounded"
                aria-label={rule.status === 'active' ? 'Pause' : 'Switch on'}
              >
                {rule.status === 'active' ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4 text-green-600" />}
              </button>
              <button title="Edit" onClick={() => setEditing(rule)} className="p-2 hover:bg-gray-100 rounded" aria-label="Edit">
                <Pencil className="w-4 h-4" />
              </button>
              <button
                title="Delete"
                onClick={() =>
                  void act(rule, async () => {
                    await workflowAutomationService.delete('', rule.id);
                  })
                }
                className="p-2 hover:bg-red-50 text-red-600 rounded"
                aria-label="Delete"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}
