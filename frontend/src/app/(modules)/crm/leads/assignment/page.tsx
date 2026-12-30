'use client';

import { Button } from '@/components/ui/button';
import { percentText } from '@/lib/date-text';
import { useState, useEffect, FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { userManagementService, UserStatus } from '@/services/user-management.service';
import { leadService } from '@/services/lead.service';
import { crmService, asArray } from '@/services/crm.service';
import { Shell } from '@/components/sales/DialogShell';
import {
  Users,
  UserPlus,
  TrendingUp,
  Target,
  Play,
  Pause,
  Eye,
  Edit,
  Trash2,
  CheckCircle,
  Mail,
  Phone,
} from 'lucide-react';

interface SalesRep {
  id: string;
  name: string;
  email: string;
  phone: string;
  avatar: string;
  team: string;
  assignedLeads: number;
  activeLeads: number;
  closedDeals: number;
  conversionRate: number;
  status: 'active' | 'away' | 'busy';
}

interface AssignmentRule {
  id: string;
  name: string;
  enabled: boolean;
  priority: number;
  criteria: string;
  assignTo: string;
  description: string;
}

const SIGN: Record<string, string> = { gte: 'at least', gt: 'above', lte: 'at most', lt: 'below', eq: '' };
const words = (key: string) => key.replace(/([A-Z])/g, ' $1').replace(/^./, (c) => c.toUpperCase());

/** "Region West, Estimated value at least 150000" from the rule's stored conditions. */
const criteriaText = (criteria: unknown): string =>
  criteria && typeof criteria === 'object'
    ? Object.entries(criteria)
        .map(([field, want]) =>
          want && typeof want === 'object' && !Array.isArray(want)
            ? `${words(field)} ${Object.entries(want).map(([op, v]) => `${SIGN[op] ?? op} ${v}`.trim()).join(' and ')}`
            : `${words(field)} ${Array.isArray(want) ? want.join(' or ') : want}`
        )
        .join(', ')
    : String(criteria ?? '');

const mapRule = (r: any): AssignmentRule => ({
  id: String(r.id ?? ''),
  name: r.name ?? '',
  enabled: Boolean(r.active),
  priority: Number(r.priority ?? 0),
  criteria: criteriaText(r.criteria) || 'Any lead',
  assignTo: (Array.isArray(r.assignees) ? r.assignees : [])
    .map((a: any) => (typeof a === 'string' ? a : a?.name ?? ''))
    .filter(Boolean)
    .join(', ') || 'Nobody yet',
  description: r.description ?? '',
});

export default function LeadAssignmentPage() {
  const router = useRouter();
  const [salesReps, setSalesReps] = useState<SalesRep[]>([]);
  const [leads, setLeads] = useState<any[]>([]);
  const [assigningTo, setAssigningTo] = useState<SalesRep | null>(null);
  const [assignPicked, setAssignPicked] = useState<Set<string>>(new Set());
  const [assignBusy, setAssignBusy] = useState(false);
  const [assignError, setAssignError] = useState<string | null>(null);

  const unassignedLeads = leads.filter((l) => !l.assignedTo && l.status !== 'won' && l.status !== 'lost');

  const assignLeads = async () => {
    if (!assigningTo) return;
    if (!assignPicked.size) return setAssignError('Pick at least one lead.');
    setAssignBusy(true);
    setAssignError(null);
    const owner = assigningTo.email || assigningTo.name;
    try {
      for (const id of Array.from(assignPicked)) {
        await leadService.updateLead(id, { assignedTo: owner });
      }
      const count = assignPicked.size;
      setLeads((prev) => prev.map((l) => (assignPicked.has(String(l.id)) ? { ...l, assignedTo: owner } : l)));
      setSalesReps((prev) =>
        prev.map((r) =>
          r.id === assigningTo.id ? { ...r, assignedLeads: r.assignedLeads + count, activeLeads: r.activeLeads + count } : r,
        ),
      );
      setAssigningTo(null);
      setAssignPicked(new Set());
    } catch (e) {
      setAssignError(e instanceof Error ? e.message : 'Assignment failed');
    } finally {
      setAssignBusy(false);
    }
  };
  const [loading, setLoading] = useState(true);
  const [assignmentRules, setAssignmentRules] = useState<AssignmentRule[]>([]);
  const [showSettings, setShowSettings] = useState(false);

  // Rule-name modal (replaces the previous window.prompt flow).
  // mode: 'create' → add a new rule; 'edit' → rename an existing rule.
  const [ruleModal, setRuleModal] = useState<{ mode: 'create' } | { mode: 'edit'; id: string } | null>(null);
  const [ruleNameValue, setRuleNameValue] = useState('');
  const [ruleSaving, setRuleSaving] = useState(false);
  const [ruleError, setRuleError] = useState<string | null>(null);

  const openCreateRuleModal = () => {
    setRuleModal({ mode: 'create' });
    setRuleNameValue('');
    setRuleError(null);
  };

  const openEditRuleModal = (rule: AssignmentRule) => {
    setRuleModal({ mode: 'edit', id: rule.id });
    setRuleNameValue(rule.name);
    setRuleError(null);
  };

  const closeRuleModal = () => {
    if (ruleSaving) return;
    setRuleModal(null);
    setRuleError(null);
  };

  const handleRuleModalSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!ruleModal) return;
    const name = ruleNameValue.trim();
    if (!name) {
      setRuleError('Rule name is required.');
      return;
    }
    setRuleSaving(true);
    setRuleError(null);
    try {
      if (ruleModal.mode === 'create') {
        await createRule({
          name,
          active: true,
          type: 'criteria',
          priority: assignmentRules.length + 1,
        });
      } else {
        await updateRule(ruleModal.id, { name });
      }
      setRuleModal(null);
    } catch (err) {
      setRuleError(err instanceof Error ? err.message : 'Failed to save rule.');
    } finally {
      setRuleSaving(false);
    }
  };

  useEffect(() => {
    const fetchReps = async () => {
      try {
        const [users, leadsRaw] = await Promise.all([
          userManagementService.getAllUsers({ department: 'Sales' }),
          leadService.getAllLeads({ page: 1, limit: 1000 }).catch(() => [] as unknown),
        ]);
        const leadRows: any[] = Array.isArray(leadsRaw) ? leadsRaw : ((leadsRaw as any)?.data ?? []);
        setLeads(leadRows);
        const mappedReps: SalesRep[] = users.map(u => {
          const keys = new Set([u.id, u.email, u.displayName].filter(Boolean).map((k) => String(k).toLowerCase()));
          const mine = leadRows.filter((l) => l.assignedTo && keys.has(String(l.assignedTo).toLowerCase()));
          const won = mine.filter((l) => l.status === 'won').length;
          return {
            id: u.id,
            name: u.displayName,
            email: u.email,
            phone: u.phone || '',
            avatar: (u.firstName?.[0] ?? '') + (u.lastName?.[0] ?? ''),
            team: u.department,
            assignedLeads: mine.length,
            activeLeads: mine.filter((l) => l.status !== 'won' && l.status !== 'lost').length,
            closedDeals: won,
            conversionRate: mine.length ? parseFloat(percentText(won, mine.length, 1)) : 0,
            status: u.status === UserStatus.ACTIVE ? 'active' : 'busy',
          };
        });
        setSalesReps(mappedReps);
      } catch (error) {
        console.error('Failed to fetch sales reps:', error);
      } finally {
        setLoading(false);
      }
    };
    fetchReps();
  }, []);

  // Load assignment rules from backend
  useEffect(() => {
    const fetchRules = async () => {
      try {
        const res = await crmService.assignmentRules.getAll();
        setAssignmentRules(asArray(res).map(mapRule));
      } catch (error) {
        console.error('Failed to fetch assignment rules:', error);
        setAssignmentRules([]);
      }
    };
    fetchRules();
  }, []);

  const createRule = async (data: Record<string, unknown>) => {
    const created = await crmService.assignmentRules.create(data);
    setAssignmentRules((prev) => [...prev, mapRule(created)]);
  };

  const updateRule = async (id: string, data: Record<string, unknown>) => {
    const updated = await crmService.assignmentRules.update(id, data);
    setAssignmentRules((prev) => prev.map((r) => (r.id === id ? mapRule(updated) : r)));
  };

  const deleteRule = async (id: string) => {
    try {
      await crmService.assignmentRules.delete(id);
      setAssignmentRules((prev) => prev.filter((r) => r.id !== id));
    } catch (error) {
      console.error('Failed to delete assignment rule:', error);
    }
  };

  const stats = {
    totalReps: salesReps.length,
    activeReps: salesReps.filter((r) => r.status === 'active').length,
    totalAssigned: salesReps.reduce((sum, r) => sum + (Number(r.assignedLeads) || 0), 0),
    avgConversion: salesReps.length > 0 ? (salesReps.reduce((sum, r) => sum + (Number(r.conversionRate) || 0), 0) / (salesReps.length || 1)).toFixed(1) : '0.0',
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'active':
        return 'bg-green-100 text-green-700 border-green-200';
      case 'away':
        return 'bg-yellow-100 text-yellow-700 border-yellow-200';
      case 'busy':
        return 'bg-red-100 text-red-700 border-red-200';
      default:
        return 'bg-gray-100 text-gray-700 border-gray-200';
    }
  };

  const toggleRule = (ruleId: string) => {
    const rule = assignmentRules.find((r) => r.id === ruleId);
    if (!rule) return;
    // Optimistic update, then persist
    setAssignmentRules(
      assignmentRules.map((r) =>
        r.id === ruleId ? { ...r, enabled: !r.enabled } : r
      )
    );
    updateRule(ruleId, { active: !rule.enabled }).catch((e) => {
      setAssignmentRules((prev) => prev.map((r) => (r.id === ruleId ? { ...r, enabled: rule.enabled } : r)));
      setRuleError(e instanceof Error ? e.message : 'Failed to save the rule.');
    });
  };

  return (
    <div className="p-3">
      {/* Stats */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-2 mb-2">
        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-gray-600">Total Sales Reps</p>
              <p className="text-xl font-semibold text-gray-900 mt-1">{stats.totalReps}</p>
            </div>
            <Users className="h-4 w-4 text-gray-400" />
          </div>
        </div>

        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-gray-600">Active Now</p>
              <p className="text-xl font-semibold text-gray-900 mt-1">{stats.activeReps}</p>
            </div>
            <CheckCircle className="h-4 w-4 text-gray-400" />
          </div>
        </div>

        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-gray-600">Total Assigned</p>
              <p className="text-xl font-semibold text-gray-900 mt-1">{stats.totalAssigned}</p>
            </div>
            <Target className="h-4 w-4 text-gray-400" />
          </div>
        </div>

        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-gray-600">Avg Conversion</p>
              <p className="text-xl font-semibold text-gray-900 mt-1">{stats.avgConversion}%</p>
            </div>
            <TrendingUp className="h-4 w-4 text-gray-400" />
          </div>
        </div>
      </div>

      {/* Assignment Rules Section */}
      {showSettings && (
        <div className="bg-white rounded-lg border border-gray-200 p-3 mb-2">
          <div className="flex items-center justify-between mb-2">
            <h2 className="text-base font-semibold text-gray-900">Assignment Rules</h2>
            <Button
              size="sm"
              onClick={openCreateRuleModal}
            >
              <Play />
              <span>Add New Rule</span>
            </Button>
          </div>

          <div className="space-y-2">
            {assignmentRules.map((rule) => (
              <div
                key={rule.id}
                className={`p-3 rounded-lg border-2 ${rule.enabled ? 'border-green-200 bg-green-50' : 'border-gray-200 bg-gray-50'
                  }`}
              >
                <div className="flex items-center justify-between">
                  <div className="flex-1">
                    <div className="flex items-center space-x-3 mb-2">
                      <span className="text-xs font-semibold text-gray-500">Priority {rule.priority}</span>
                      <h3 className="text-sm font-semibold text-gray-900">{rule.name}</h3>
                      {rule.enabled ? (
                        <span className="px-1.5 py-0.5 text-xs font-semibold rounded bg-green-100 text-green-700">
                          Active
                        </span>
                      ) : (
                        <span className="px-1.5 py-0.5 text-xs font-semibold rounded bg-gray-200 text-gray-600">
                          Inactive
                        </span>
                      )}
                    </div>
                    <p className="text-sm text-gray-600 mb-2">{rule.description}</p>
                    <div className="flex items-center space-x-3 text-xs">
                      <span className="text-gray-500">
                        <span className="font-semibold">Criteria:</span> {rule.criteria}
                      </span>
                      <span className="text-gray-500">
                        <span className="font-semibold">Assign To:</span> {rule.assignTo}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center space-x-2">
                    <button
                      onClick={() => toggleRule(rule.id)}
                      className={`p-2 rounded-lg transition-colors ${rule.enabled
                          ? 'bg-green-100 text-green-600 hover:bg-green-200'
                          : 'bg-gray-200 text-gray-600 hover:bg-gray-300'
                        }`}
                    >
                      {rule.enabled ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
                    </button>
                    <Button
                      variant="ghost"
                      size="icon"
                      onClick={() => openEditRuleModal(rule)}
                    >
                      <Edit />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      onClick={() => {
                        if (typeof window === 'undefined' || window.confirm(`Delete rule "${rule.name}"?`)) {
                          deleteRule(rule.id);
                        }
                      }}
                      className="text-red-700"
                    >
                      <Trash2 />
                    </Button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Sales Reps Grid */}
      <div className="bg-white rounded-lg border border-gray-200 p-3">
        <h2 className="text-base font-semibold text-gray-900 mb-2">Sales Team Overview</h2>

        <div className="space-y-2">
          {salesReps.map((rep) => (
            <div
              key={rep.id}
              className="p-3 border border-gray-200 rounded-lg"
            >
              <div className="flex items-center justify-between">
                {/* Rep Info */}
                <div className="flex items-center space-x-3 flex-1">
                  <div className="w-12 h-12 bg-primary-600 rounded-full flex items-center justify-center">
                    <span className="text-white font-semibold text-base">{rep.avatar}</span>
                  </div>

                  <div className="flex-1">
                    <div className="flex items-center space-x-3 mb-1">
                      <h3 className="text-sm font-semibold text-gray-900">{rep.name}</h3>
                      <span
                        className={`px-1.5 py-0.5 text-xs font-semibold rounded border ${getStatusColor(
                          rep.status
                        )}`}
                      >
                        {rep.status}
                      </span>
                      <span className="px-1.5 py-0.5 text-xs font-semibold rounded bg-gray-100 text-gray-700">
                        {rep.team}
                      </span>
                    </div>

                    <div className="grid grid-cols-3 gap-2 text-sm">
                      <div className="flex items-center text-gray-600">
                        <Mail className="h-4 w-4 mr-2" />
                        {rep.email}
                      </div>
                      <div className="flex items-center text-gray-600">
                        <Phone className="h-4 w-4 mr-2" />
                        {rep.phone}
                      </div>
                    </div>
                  </div>
                </div>

                {/* Performance Metrics */}
                <div className="flex items-center space-x-3">
                  <div className="text-center">
                    <p className="text-xl font-semibold text-gray-900">{rep.assignedLeads}</p>
                    <p className="text-xs text-gray-500">Total Assigned</p>
                  </div>

                  <div className="text-center">
                    <p className="text-xl font-semibold text-green-600">{rep.activeLeads}</p>
                    <p className="text-xs text-gray-500">Active Now</p>
                  </div>

                  <div className="text-center">
                    <p className="text-xl font-semibold text-gray-900">{rep.closedDeals}</p>
                    <p className="text-xs text-gray-500">Closed Deals</p>
                  </div>

                  <div className="text-center">
                    <p className="text-xl font-semibold text-gray-900">{rep.conversionRate}%</p>
                    <p className="text-xs text-gray-500">Conversion</p>
                  </div>

                  {/* Actions */}
                  <div className="flex flex-col space-y-2">
                    <Button
                      variant="ghost"
                      size="icon"
                      onClick={() => router.push(`/crm/leads?assignedTo=${rep.id}`)}
                    >
                      <Eye />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      type="button"
                      onClick={() => setAssigningTo(rep)}
                      title="Assign unassigned leads"
                      aria-label={`Assign leads to ${rep.name}`}
                    >
                      <UserPlus />
                    </Button>
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Rule Name Modal (create / rename) */}
      {ruleModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-gray-950/40 p-3">
          <div className="w-full max-w-md rounded-lg bg-white">
            <div className="border-b px-3 py-2">
              <h3 className="text-sm font-semibold text-gray-900">
                {ruleModal.mode === 'create' ? 'Add Assignment Rule' : 'Rename Assignment Rule'}
              </h3>
            </div>
            <form onSubmit={handleRuleModalSubmit}>
              <div className="space-y-3 px-3 py-3">
                {ruleError && (
                  <div className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
                    {ruleError}
                  </div>
                )}
                <div>
                  <label className="mb-1 block text-sm font-medium text-gray-700">Rule Name *</label>
                  <input
                    type="text"
                    autoFocus
                    value={ruleNameValue}
                    onChange={(e) => setRuleNameValue(e.target.value)}
                    placeholder="e.g. Round-robin for enterprise leads"
                    className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                  />
                </div>
              </div>
              <div className="flex justify-end gap-2 border-t px-3 py-2">
                <Button
                  variant="outline"
                  type="button"
                  onClick={closeRuleModal}
                  disabled={ruleSaving}
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  disabled={ruleSaving || !ruleNameValue.trim()}
                >
                  {ruleSaving
                    ? 'Saving…'
                    : ruleModal.mode === 'create'
                      ? 'Add Rule'
                      : 'Save'}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
      {assigningTo && (
        <Shell
          title={`Assign leads to ${assigningTo.name}`}
          subtitle={`${assignPicked.size} selected · open leads with no owner`}
          onClose={() => {
            setAssigningTo(null);
            setAssignPicked(new Set());
          }}
          onSubmit={assignLeads}
          submitLabel="Assign"
          busy={assignBusy}
          error={assignError}
          wide
        >
          {unassignedLeads.length === 0 ? (
            <p className="text-sm text-gray-500">Every open lead already has an owner.</p>
          ) : (
            <ul className="divide-y border border-gray-200 rounded-lg max-h-96 overflow-y-auto">
              {unassignedLeads.map((l) => {
                const id = String(l.id);
                return (
                  <li key={id} className="flex items-center gap-3 px-3 py-2 text-sm">
                    <input
                      type="checkbox"
                      aria-label={`Select lead ${l.firstName ?? ''} ${l.lastName ?? ''}`}
                      checked={assignPicked.has(id)}
                      onChange={() =>
                        setAssignPicked((prev) => {
                          const next = new Set(prev);
                          if (next.has(id)) next.delete(id);
                          else next.add(id);
                          return next;
                        })
                      }
                    />
                    <div className="flex-1">
                      <div className="font-medium text-gray-900">
                        {l.name ?? `${l.firstName ?? ''} ${l.lastName ?? ''}`.trim()}
                      </div>
                      <div className="text-xs text-gray-500">
                        {[l.company, l.leadSource, l.status].filter(Boolean).join(' · ')}
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </Shell>
      )}
    </div>
  );
}
