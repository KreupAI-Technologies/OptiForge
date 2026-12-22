'use client';

import { useEffect, useMemo, useState } from 'react';
import { AlertCircle, Bell, Mail, MessageSquare, Plus, Save, Trash2 } from 'lucide-react';
import {
  automationError,
  workflowAutomationService,
  type AutomationActionDTO,
  type AutomationCatalogueDTO,
  type AutomationConditionDTO,
  type AutomationRuleDTO,
  AUTOMATION_SCOPES,
  inAutomationScope,
} from '@/services/workflow-automation.service';
import { ItAdminService, type RoleDto } from '@/services/it-admin.service';

const OPERATOR_LABEL: Record<AutomationConditionDTO['operator'], string> = {
  equals: 'equals',
  not_equals: 'does not equal',
  greater_than: 'is more than',
  at_least: 'is at least',
  less_than: 'is less than',
  at_most: 'is at most',
  contains: 'contains',
  is_set: 'has a value',
};

function splitList(text: string): string[] {
  return [...new Set(text.split(/[\n,;]+/).map((x) => x.trim()).filter(Boolean))];
}

const CATEGORIES = ['procurement', 'production', 'finance', 'hr', 'inventory', 'sales', 'quality', 'logistics'];
const PRIORITIES = ['low', 'medium', 'high', 'critical'];

export interface RuleFormValue {
  name: string;
  description: string;
  trigger: 'event' | 'manual';
  triggerDetails: string;
  category: string;
  priority: string;
  status: 'active' | 'paused';
  conditions: AutomationConditionDTO[];
  actions: AutomationActionDTO[];
}

export function ruleToForm(r?: Partial<AutomationRuleDTO>, defaults?: Partial<RuleFormValue>): RuleFormValue {
  return {
    name: r?.name ?? '',
    description: r?.description ?? '',
    trigger: r?.trigger === 'manual' ? 'manual' : 'event',
    triggerDetails: r?.triggerDetails ?? '',
    category: r?.category ?? defaults?.category ?? 'sales',
    priority: r?.priority ?? 'medium',
    status: r?.status === 'paused' ? 'paused' : 'active',
    conditions: Array.isArray(r?.conditions) ? r!.conditions! : [],
    actions:
      Array.isArray(r?.actions) && r!.actions!.length
        ? r!.actions!
        : [{ type: 'notify', roles: [], title: '', message: '' }],
  };
}

/**
 * The one form for creating and editing a Workflow > Automation rule. What it
 * offers comes from the server's catalogue, so every choice is one the
 * runner understands; the server re-checks on save.
 */
export function AutomationRuleForm({
  initial,
  submitLabel,
  onSubmit,
  onCancel,
  scope,
}: {
  initial: RuleFormValue;
  submitLabel: string;
  onSubmit: (value: RuleFormValue) => Promise<void>;
  onCancel?: () => void;
  /** Offer only this screen's events (finance, procurement). */
  scope?: keyof typeof AUTOMATION_SCOPES;
}) {
  const [form, setForm] = useState<RuleFormValue>(initial);
  const [catalogue, setCatalogue] = useState<AutomationCatalogueDTO | null>(null);
  const [roles, setRoles] = useState<RoleDto[]>([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    workflowAutomationService.catalogue().then(setCatalogue).catch((e) => setError(automationError(e)));
    ItAdminService.getRoles({ status: 'Active' })
      .then((r) => setRoles(Array.isArray(r) ? r : []))
      .catch(() => setRoles([]));
  }, []);

  const areas = useMemo(() => {
    const m = new Map<string, Array<{ type: string; label: string }>>();
    for (const e of (catalogue?.events ?? []).filter((x) => inAutomationScope(x.type, scope) || x.type === form.triggerDetails)) {
      const list = m.get(e.area) ?? [];
      list.push(e);
      m.set(e.area, list);
    }
    return [...m.entries()];
  }, [catalogue, scope, form.triggerDetails]);

  const set = <K extends keyof RuleFormValue>(k: K, v: RuleFormValue[K]) => setForm((f) => ({ ...f, [k]: v }));
  const setCondition = (i: number, patch: Partial<AutomationConditionDTO>) =>
    set('conditions', (form.conditions ?? []).map((c, j) => (j === i ? { ...c, ...patch } : c)));
  const setAction = (i: number, patch: Partial<AutomationActionDTO>) =>
    set('actions', (form.actions ?? []).map((a, j) => (j === i ? { ...a, ...patch } : a)));
  const roleKey = (r: RoleDto) => r.code || (r.name ?? '').replace(/\s+/g, '_');

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      await onSubmit(form);
    } catch (err) {
      setError(automationError(err));
    } finally {
      setSaving(false);
    }
  };

  const input = 'w-full px-3 py-2 border border-gray-300 rounded-lg text-sm';

  return (
    <form onSubmit={submit} className="space-y-4">
      {error && (
        <div className="p-3 rounded-lg border border-red-200 bg-red-50 text-sm text-red-700 flex items-start gap-2">
          <AlertCircle className="w-4 h-4 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      <section className="bg-white border border-gray-200 rounded-lg p-4 space-y-3">
        <h2 className="font-semibold text-gray-900">Rule</h2>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <label className="text-sm text-gray-700">
            Name
            <input className={input} value={form.name} onChange={(e) => set('name', e.target.value)} required />
          </label>
          <label className="text-sm text-gray-700">
            Status
            <select className={input} value={form.status} onChange={(e) => set('status', e.target.value as RuleFormValue['status'])}>
              <option value="active">Active: runs when its event happens</option>
              <option value="paused">Paused: does nothing until switched back on</option>
            </select>
          </label>
          <label className="text-sm text-gray-700">
            Area
            <select className={input} value={form.category} onChange={(e) => set('category', e.target.value)}>
              {CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c[0].toUpperCase() + c.slice(1)}
                </option>
              ))}
            </select>
          </label>
          <label className="text-sm text-gray-700">
            Priority (sets the notification priority)
            <select className={input} value={form.priority} onChange={(e) => set('priority', e.target.value)}>
              {PRIORITIES.map((p) => (
                <option key={p} value={p}>
                  {p[0].toUpperCase() + p.slice(1)}
                </option>
              ))}
            </select>
          </label>
        </div>
        <label className="text-sm text-gray-700 block">
          Description
          <textarea className={input} rows={2} value={form.description} onChange={(e) => set('description', e.target.value)} />
        </label>
      </section>

      <section className="bg-white border border-gray-200 rounded-lg p-4 space-y-3">
        <h2 className="font-semibold text-gray-900">When</h2>
        <div className="flex gap-4 text-sm">
          <label className="flex items-center gap-2">
            <input type="radio" checked={form.trigger === 'event'} onChange={() => set('trigger', 'event')} />
            When something happens
          </label>
          <label className="flex items-center gap-2">
            <input type="radio" checked={form.trigger === 'manual'} onChange={() => set('trigger', 'manual')} />
            Only when someone presses Run
          </label>
        </div>
        {form.trigger === 'event' && (
          <>
            <select className={input} value={form.triggerDetails} onChange={(e) => set('triggerDetails', e.target.value)} required>
              <option value="">Choose an event…</option>
              {areas.map(([area, events]) => (
                <optgroup key={area} label={area}>
                  {events.map((ev) => (
                    <option key={ev.type} value={ev.type}>
                      {ev.label}
                    </option>
                  ))}
                </optgroup>
              ))}
            </select>
            <div className="space-y-2">
              <div className="text-sm text-gray-700">Only if (all must hold; field names come from the event, such as orderNumber or customer.name)</div>
              {(form.conditions ?? []).map((c, i) => (
                <div key={i} className="flex gap-2">
                  <input className={input} placeholder="Field" value={c.field} onChange={(e) => setCondition(i, { field: e.target.value })} />
                  <select
                    className={input}
                    value={c.operator}
                    onChange={(e) => setCondition(i, { operator: e.target.value as AutomationConditionDTO['operator'] })}
                  >
                    {(catalogue?.operators ?? (Object.keys(OPERATOR_LABEL) as AutomationConditionDTO['operator'][])).map((o) => (
                      <option key={o} value={o}>
                        {OPERATOR_LABEL[o]}
                      </option>
                    ))}
                  </select>
                  <input className={input} placeholder="Value" value={c.value} onChange={(e) => setCondition(i, { value: e.target.value })} />
                  <button
                    type="button"
                    aria-label="Remove condition"
                    onClick={() => set('conditions', (form.conditions ?? []).filter((_, j) => j !== i))}
                    className="p-2 text-red-600 hover:bg-red-50 rounded"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))}
              <button
                type="button"
                onClick={() => set('conditions', [...form.conditions, { field: '', operator: 'equals', value: '' }])}
                className="inline-flex items-center gap-1 text-sm text-blue-700 hover:underline"
              >
                <Plus className="w-4 h-4" /> Add condition
              </button>
            </div>
          </>
        )}
      </section>

      <section className="bg-white border border-gray-200 rounded-lg p-4 space-y-3">
        <h2 className="font-semibold text-gray-900">Then</h2>
        <p className="text-xs text-gray-500">
          Use {'{{field}}'} in the title and message to put in a value from the event, such as {'{{orderNumber}}'}.
        </p>
        {(form.actions ?? []).map((a, i) => (
          <div key={i} className="border border-gray-200 rounded-lg p-3 space-y-2">
            <div className="flex items-center gap-3">
              <label className="flex items-center gap-1 text-sm">
                <input type="radio" checked={a.type === 'notify'} onChange={() => setAction(i, { type: 'notify' })} />
                <Bell className="w-4 h-4" /> In-app notification
              </label>
              <label className="flex items-center gap-1 text-sm">
                <input type="radio" checked={a.type === 'email'} onChange={() => setAction(i, { type: 'email' })} />
                <Mail className="w-4 h-4" /> Email
              </label>
              <label className="flex items-center gap-1 text-sm">
                <input type="radio" checked={a.type === 'sms'} onChange={() => setAction(i, { type: 'sms' })} />
                <MessageSquare className="w-4 h-4" /> SMS
              </label>
              {(form.actions ?? []).length > 1 && (
                <button
                  type="button"
                  aria-label="Remove action"
                  onClick={() => set('actions', (form.actions ?? []).filter((_, j) => j !== i))}
                  className="ml-auto p-1 text-red-600 hover:bg-red-50 rounded"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              )}
            </div>
            <div className="text-sm text-gray-700">To everyone holding:</div>
            <div className="flex flex-wrap gap-2">
              {roles.length === 0 && <span className="text-xs text-gray-500">No roles to choose from.</span>}
              {roles.map((r) => {
                const key = roleKey(r);
                const on = (a.roles ?? []).includes(key);
                return (
                  <label
                    key={r.id}
                    className={`text-xs px-2 py-1 rounded border cursor-pointer ${on ? 'bg-blue-50 border-blue-400 text-blue-800' : 'border-gray-300 text-gray-700'}`}
                  >
                    <input
                      type="checkbox"
                      className="mr-1"
                      checked={on}
                      onChange={(e) =>
                        setAction(i, {
                          roles: e.target.checked ? [...(a.roles ?? []), key] : (a.roles ?? []).filter((x) => x !== key),
                        })
                      }
                    />
                    {r.name}
                  </label>
                );
              })}
            </div>
            <label className="text-sm text-gray-700 block">
              Users (usernames, comma separated)
              <input
                className={input}
                defaultValue={(a.users ?? []).join(', ')}
                onBlur={(e) => setAction(i, { users: splitList(e.target.value) })}
              />
            </label>
            {a.type !== 'notify' && (
              <label className="text-sm text-gray-700 block">
                {a.type === 'email' ? 'Other email addresses' : 'Other phone numbers (international format)'}
                <input
                  className={input}
                  defaultValue={(a.to ?? []).join(', ')}
                  onBlur={(e) => setAction(i, { to: splitList(e.target.value) })}
                />
              </label>
            )}
            <input
              className={input}
              placeholder={a.type === 'email' ? 'Subject' : 'Title'}
              value={a.title}
              onChange={(e) => setAction(i, { title: e.target.value })}
            />
            <textarea className={input} rows={3} placeholder="Message" value={a.message} onChange={(e) => setAction(i, { message: e.target.value })} />
            <label className="flex items-center gap-2 text-sm text-gray-700">
              <input type="checkbox" checked={!!a.includeDetails} onChange={(e) => setAction(i, { includeDetails: e.target.checked })} />
              Add the event's details (number, amount, status…) under the message
            </label>
          </div>
        ))}
        <button
          type="button"
          onClick={() => set('actions', [...form.actions, { type: 'notify', roles: [], title: '', message: '' }])}
          className="inline-flex items-center gap-1 text-sm text-blue-700 hover:underline"
        >
          <Plus className="w-4 h-4" /> Add action
        </button>
      </section>

      <div className="flex justify-end gap-2">
        {onCancel && (
          <button type="button" onClick={onCancel} className="px-4 py-2 border border-gray-300 rounded-lg hover:bg-gray-50">
            Cancel
          </button>
        )}
        <button
          type="submit"
          disabled={saving}
          className="inline-flex items-center gap-2 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-50"
        >
          <Save className="w-4 h-4" />
          {submitLabel}
        </button>
      </div>
    </form>
  );
}
