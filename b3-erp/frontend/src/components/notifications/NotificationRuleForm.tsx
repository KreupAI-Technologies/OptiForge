'use client';

import { useEffect, useState } from 'react';
import { ItAdminService, type NotificationEventType, type NotificationRuleDto } from '@/services/it-admin.service';
import {
  RULE_SCOPES, conditionInput, conditionsFrom, eventLabel, groupEventTypes, splitRecipients,
} from './notification-rules';

const inputCls = 'w-full px-3 py-2 border border-gray-300 rounded-lg text-sm';

/**
 * Create / edit an event-driven notification rule. Rules are sent by the
 * backend dispatcher when the chosen event happens in this company.
 */
export function NotificationRuleForm({
  rule,
  scope,
  onSaved,
  onCancel,
}: {
  rule?: NotificationRuleDto | null;
  scope?: keyof typeof RULE_SCOPES;
  onSaved: () => void;
  onCancel: () => void;
}) {
  const [types, setTypes] = useState<NotificationEventType[]>([]);
  const [name, setName] = useState(rule?.name ?? '');
  const [description, setDescription] = useState(rule?.description ?? '');
  const [eventType, setEventType] = useState(rule?.eventType ?? '');
  const [channel, setChannel] = useState(rule?.channel ?? 'email');
  const [recipients, setRecipients] = useState((rule?.recipients ?? []).join('\n'));
  const [condition, setCondition] = useState(conditionInput(rule?.conditions));
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    ItAdminService.getNotificationEventTypes()
      .then((t) => setTypes(Array.isArray(t) ? t : []))
      .catch(() => setTypes([]));
  }, []);

  // Fall back to every event when none in this screen's area is raised yet.
  const scoped = groupEventTypes(types, scope);
  const groups = scoped.length ? scoped : groupEventTypes(types);
  const known = types.some((t) => t.value === eventType);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    const list = splitRecipients(recipients);
    if (!name.trim() || !eventType) {
      setError('Name and event are required.');
      return;
    }
    if (!list.length) {
      setError('Add at least one recipient.');
      return;
    }
    setSaving(true);
    setError(null);
    const body = {
      name: name.trim(),
      description: description.trim() || undefined,
      eventType,
      channel,
      recipients: list,
      conditions: conditionsFrom(condition),
    };
    try {
      if (rule) await ItAdminService.updateNotificationRule(rule.id, body);
      else await ItAdminService.createNotificationRule({ ...body, isActive: true });
      onSaved();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save the rule');
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={save} className="space-y-3 border border-gray-200 rounded-lg p-3 bg-white">
      {error && <p className="text-sm text-red-700 bg-red-50 border border-red-200 rounded p-2">{error}</p>}
      <label className="block text-xs font-medium text-gray-600">
        Name *
        <input className={inputCls} value={name} onChange={(e) => setName(e.target.value)} />
      </label>
      <label className="block text-xs font-medium text-gray-600">
        Description (shown in the message)
        <input className={inputCls} value={description} onChange={(e) => setDescription(e.target.value)} />
      </label>
      <label className="block text-xs font-medium text-gray-600">
        When this happens *
        <select className={inputCls} value={eventType} onChange={(e) => setEventType(e.target.value)}>
          <option value="">Select an event</option>
          {eventType && !known && <option value={eventType}>{eventType} (not a system event)</option>}
          {groups.map((g) => (
            <optgroup key={g.group} label={g.group}>
              {g.items.map((t) => <option key={t.value} value={t.value}>{eventLabel(t.value)}</option>)}
            </optgroup>
          ))}
        </select>
      </label>
      <div className="grid grid-cols-3 gap-2">
        <label className="block text-xs font-medium text-gray-600">
          Only if field
          <input className={inputCls} placeholder="e.g. totalAmount" value={condition.field} onChange={(e) => setCondition({ ...condition, field: e.target.value })} />
        </label>
        <label className="block text-xs font-medium text-gray-600">
          is
          <select className={inputCls} value={condition.operator} onChange={(e) => setCondition({ ...condition, operator: e.target.value })}>
            <option value="eq">equal to</option>
            <option value="neq">not equal to</option>
            <option value="gt">greater than</option>
            <option value="gte">at least</option>
            <option value="lt">less than</option>
            <option value="lte">at most</option>
            <option value="contains">containing</option>
          </select>
        </label>
        <label className="block text-xs font-medium text-gray-600">
          value
          <input className={inputCls} value={condition.value} onChange={(e) => setCondition({ ...condition, value: e.target.value })} />
        </label>
      </div>
      <label className="block text-xs font-medium text-gray-600">
        Send by
        <select className={inputCls} value={channel} onChange={(e) => setChannel(e.target.value)}>
          <option value="email">Email</option>
          <option value="in-app">In-app notification</option>
          <option value="sms">SMS</option>
        </select>
      </label>
      <label className="block text-xs font-medium text-gray-600">
        Recipients * (one per line: email, phone, username or role code such as FINANCE_MANAGER)
        <textarea rows={3} className={inputCls} value={recipients} onChange={(e) => setRecipients(e.target.value)} />
      </label>
      <div className="flex justify-end gap-2">
        <button type="button" onClick={onCancel} className="px-3 py-1.5 border rounded-lg text-sm hover:bg-gray-50">Cancel</button>
        <button type="submit" disabled={saving} className="px-3 py-1.5 bg-blue-600 text-white rounded-lg text-sm hover:bg-blue-700 disabled:opacity-50">
          {saving ? 'Saving…' : rule ? 'Save rule' : 'Add rule'}
        </button>
      </div>
    </form>
  );
}
