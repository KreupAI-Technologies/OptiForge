'use client';

import React, { useState, useEffect } from 'react';

// Types
export type ShiftType = 'morning' | 'afternoon' | 'night' | 'custom';
export type HandoffStatus = 'pending' | 'in_progress' | 'completed' | 'acknowledged';
export type ItemPriority = 'critical' | 'high' | 'normal' | 'low';
export type ItemCategory = 'safety' | 'production' | 'quality' | 'maintenance' | 'inventory' | 'personnel' | 'general';

export interface ChecklistItem {
  id: string;
  category: ItemCategory;
  description: string;
  priority: ItemPriority;
  isCompleted: boolean;
  completedBy?: string;
  completedAt?: Date;
  notes?: string;
}

export interface ActiveIssue {
  id: string;
  title: string;
  description: string;
  severity: 'critical' | 'major' | 'minor';
  area: string;
  reportedBy: string;
  reportedAt: Date;
  status: 'open' | 'in_progress' | 'monitoring' | 'resolved';
  assignedTo?: string;
  estimatedResolution?: string;
}

export interface ProductionStatus {
  ordersCompleted: number;
  ordersInProgress: number;
  ordersPending: number;
  unitsProduced: number;
  defectsFound: number;
  machines: { id: string; name: string; status: string }[];
}

export interface ShiftHandoff {
  id: string;
  date: Date;
  outgoingShift: ShiftType;
  incomingShift: ShiftType;
  outgoingOperator: {
    id: string;
    name: string;
    avatar: string;
  };
  incomingOperator?: {
    id: string;
    name: string;
    avatar: string;
  };
  status: HandoffStatus;
  checklist: ChecklistItem[];
  activeIssues: ActiveIssue[];
  productionStatus: ProductionStatus | null;
  generalNotes: string;
  area?: string;
  startedAt?: Date;
  completedAt?: Date;
  acknowledgedAt?: Date;
}

interface HandoffChecklistsProps {
  className?: string;
  /** Handoffs from /production/collaboration/shift-handoffs, most relevant first. */
  data?: ShiftHandoff[];
  onToggleItem?: (handoff: ShiftHandoff, item: ChecklistItem) => Promise<void>;
  onStart?: (handoff: ShiftHandoff) => Promise<void>;
  onComplete?: (handoff: ShiftHandoff) => Promise<void>;
  onAcknowledge?: (handoff: ShiftHandoff, notes: string) => Promise<void>;
  onSaveNotes?: (handoff: ShiftHandoff, notes: string) => Promise<void>;
  onResolveIssue?: (handoff: ShiftHandoff, issue: ActiveIssue, resolution: string) => Promise<void>;
}

const HandoffChecklists: React.FC<HandoffChecklistsProps> = ({
  className = '',
  data,
  onToggleItem,
  onStart,
  onComplete,
  onAcknowledge,
  onSaveNotes,
  onResolveIssue,
}) => {
  const handoffs = data ?? [];
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const handoff = handoffs.find(h => h.id === selectedId) ?? handoffs[0] ?? null;
  const [activeTab, setActiveTab] = useState<'checklist' | 'issues' | 'production' | 'notes'>('checklist');
  const [expandedCategories, setExpandedCategories] = useState<Set<ItemCategory>>(new Set<ItemCategory>(['safety', 'production', 'quality', 'maintenance', 'general']));
  const [notesDraft, setNotesDraft] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setNotesDraft(handoff?.generalNotes ?? '');
  }, [handoff?.id, handoff?.generalNotes]);

  const run = async (fn?: () => Promise<void>) => {
    if (!fn) return;
    setBusy(true);
    setError(null);
    try {
      await fn();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Action failed');
    } finally {
      setBusy(false);
    }
  };

  const getShiftLabel = (shift: ShiftType): string => {
    switch (shift) {
      case 'morning': return 'Morning (6AM - 2PM)';
      case 'afternoon': return 'Afternoon (2PM - 10PM)';
      case 'night': return 'Night (10PM - 6AM)';
      default: return 'Custom shift';
    }
  };

  const getPriorityColor = (priority: ItemPriority): string => {
    switch (priority) {
      case 'critical': return '#dc2626';
      case 'high': return '#f59e0b';
      case 'normal': return '#3b82f6';
      case 'low': return '#22c55e';
    }
  };

  const getCategoryIcon = (category: ItemCategory): string => {
    switch (category) {
      case 'safety': return '🦺';
      case 'production': return '🏭';
      case 'quality': return '✓';
      case 'maintenance': return '🔧';
      case 'inventory': return '📦';
      case 'personnel': return '👥';
      default: return '📝';
    }
  };

  const getSeverityColor = (severity: ActiveIssue['severity']): string => {
    switch (severity) {
      case 'critical': return '#dc2626';
      case 'major': return '#f59e0b';
      case 'minor': return '#3b82f6';
    }
  };

  const getStatusColor = (status: 'running' | 'paused' | 'stopped' | 'changeover'): string => {
    switch (status) {
      case 'running': return '#22c55e';
      case 'paused': return '#f59e0b';
      case 'stopped': return '#dc2626';
      case 'changeover': return '#8b5cf6';
    }
  };

  const toggleCategory = (category: ItemCategory) => {
    setExpandedCategories(prev => {
      const newSet = new Set(prev);
      if (newSet.has(category)) {
        newSet.delete(category);
      } else {
        newSet.add(category);
      }
      return newSet;
    });
  };

  if (!handoff) {
    return (
      <div className={`bg-white border border-gray-200 rounded-lg p-8 text-center ${className}`}>
        <div className="text-4xl mb-2">🔄</div>
        <h3 className="font-medium text-gray-800">No shift handoffs</h3>
        <p className="text-sm text-gray-500">Handoffs recorded for your shifts appear here.</p>
      </div>
    );
  }

  const completedItems = (handoff.checklist ?? []).filter(i => i.isCompleted).length;
  const totalItems = (handoff.checklist ?? []).length;

  const groupedChecklist = (handoff.checklist ?? []).reduce((acc, item) => {
    if (!acc[item.category]) acc[item.category] = [];
    acc[item.category].push(item);
    return acc;
  }, {} as Record<ItemCategory, ChecklistItem[]>);

  const renderChecklist = () => (
    <div className="space-y-2">
      {/* Progress */}
      <div className="bg-white border border-gray-200 rounded-lg p-3">
        <div className="flex justify-between items-center mb-2">
          <span className="text-sm font-medium text-gray-700">Handoff Progress</span>
          <span className="text-sm font-bold text-blue-600">{completedItems}/{totalItems} items</span>
        </div>
        <div className="h-3 bg-gray-200 rounded-full overflow-hidden">
          <div
            className="h-full bg-blue-600 rounded-full transition-all"
            style={{ width: `${totalItems ? (completedItems / totalItems) * 100 : 0}%` }}
          ></div>
        </div>
      </div>

      {/* Categorized Checklist */}
      {(Object.entries(groupedChecklist) as [ItemCategory, ChecklistItem[]][]).map(([category, items]) => (
        <div key={category} className="bg-white border border-gray-200 rounded-lg overflow-hidden">
          <button
            onClick={() => toggleCategory(category)}
            className="w-full flex items-center justify-between p-3 bg-gray-50 hover:bg-gray-100 transition-colors"
          >
            <div className="flex items-center gap-2">
              <span className="text-lg">{getCategoryIcon(category)}</span>
              <span className="font-medium text-gray-800 capitalize">{category}</span>
              <span className="text-xs text-gray-500">
                ({items.filter(i => i.isCompleted).length}/{items.length})
              </span>
            </div>
            <svg
              className={`w-5 h-5 text-gray-400 transition-transform ${expandedCategories.has(category) ? 'rotate-180' : ''}`}
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
            </svg>
          </button>

          {expandedCategories.has(category) && (
            <div className="divide-y divide-gray-100">
              {items.map(item => (
                <div key={item.id} className="p-3">
                  <div className="flex items-start gap-3">
                    <button
                      onClick={() => run(onToggleItem && (() => onToggleItem(handoff, item)))}
                      disabled={busy || !onToggleItem || handoff.status === 'completed' || handoff.status === 'acknowledged'}
                      className={`mt-0.5 w-5 h-5 rounded border-2 flex items-center justify-center flex-shrink-0 transition-colors ${
                        item.isCompleted
                          ? 'bg-green-500 border-green-500 text-white'
                          : 'border-gray-300 hover:border-green-500'
                      }`}
                    >
                      {item.isCompleted && (
                        <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M5 13l4 4L19 7" />
                        </svg>
                      )}
                    </button>

                    <div className="flex-1">
                      <div className="flex items-center gap-2">
                        <span
                          className={`text-sm ${item.isCompleted ? 'text-gray-500 line-through' : 'text-gray-800'}`}
                        >
                          {item.description}
                        </span>
                        <span
                          className="px-1.5 py-0.5 rounded text-xs font-medium text-white"
                          style={{ backgroundColor: getPriorityColor(item.priority) }}
                        >
                          {item.priority}
                        </span>
                      </div>

                      {item.notes && (
                        <p className="text-xs text-gray-500 mt-1 bg-gray-50 p-2 rounded">
                          📝 {item.notes}
                        </p>
                      )}

                      {item.isCompleted && (
                        <p className="text-xs text-gray-400 mt-1">
                          Completed{item.completedBy ? ` by ${item.completedBy}` : ''}{item.completedAt ? ` at ${item.completedAt.toLocaleTimeString()}` : ''}
                        </p>
                      )}

                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      ))}
    </div>
  );

  const renderIssues = () => (
    <div className="space-y-2">
      {(handoff.activeIssues ?? []).length === 0 ? (
        <div className="bg-white border border-gray-200 rounded-lg p-8 text-center">
          <div className="text-4xl mb-2">✅</div>
          <h3 className="font-medium text-gray-800">No Active Issues</h3>
          <p className="text-sm text-gray-500">All systems operating normally</p>
        </div>
      ) : (
        (handoff.activeIssues ?? []).map(issue => (
          <div
            key={issue.id}
            className="bg-white border border-gray-200 rounded-lg p-3 border-l-4"
            style={{ borderLeftColor: getSeverityColor(issue.severity) }}
          >
            <div className="flex justify-between items-start mb-2">
              <div>
                <h4 className="font-semibold text-gray-800">{issue.title}</h4>
                <p className="text-xs text-gray-500">{issue.area}</p>
              </div>
              <div className="flex gap-2">
                <span
                  className="px-2 py-1 rounded text-xs font-medium text-white"
                  style={{ backgroundColor: getSeverityColor(issue.severity) }}
                >
                  {(issue.severity ?? '').toUpperCase()}
                </span>
                <span className={`px-2 py-1 rounded text-xs font-medium ${
                  issue.status === 'resolved' ? 'bg-green-100 text-green-700' :
                  issue.status === 'in_progress' ? 'bg-blue-100 text-blue-700' :
                  'bg-amber-100 text-amber-700'
                }`}>
                  {(issue.status ?? '').replace('_', ' ').toUpperCase()}
                </span>
              </div>
            </div>

            <p className="text-sm text-gray-600 mb-3">{issue.description}</p>

            <div className="grid grid-cols-2 gap-2 text-sm">
              <div>
                <span className="text-gray-500">Reported by:</span>
                <span className="ml-2 font-medium">{issue.reportedBy}</span>
              </div>
              <div>
                <span className="text-gray-500">Assigned to:</span>
                <span className="ml-2 font-medium">{issue.assignedTo || 'Unassigned'}</span>
              </div>
              {issue.estimatedResolution && (
                <div className="col-span-2">
                  <span className="text-gray-500">Est. Resolution:</span>
                  <span className="ml-2 font-medium text-blue-600">{issue.estimatedResolution}</span>
                </div>
              )}
            </div>
            {issue.status !== 'resolved' && onResolveIssue && (
              <div className="mt-3 flex justify-end">
                <button
                  onClick={() => {
                    const resolution = window.prompt(`How was "${issue.title}" resolved?`);
                    if (resolution) run(() => onResolveIssue(handoff, issue, resolution));
                  }}
                  disabled={busy}
                  className="px-3 py-1 bg-green-600 text-white text-xs rounded hover:bg-green-700 disabled:opacity-50"
                >
                  Mark Resolved
                </button>
              </div>
            )}
          </div>
        ))
      )}
    </div>
  );

  const getMachineColor = (status: string): string => {
    const v = status.toLowerCase();
    if (/run|active|ok/.test(v)) return getStatusColor('running');
    if (/pause|idle|wait/.test(v)) return getStatusColor('paused');
    if (/change|setup/.test(v)) return getStatusColor('changeover');
    return getStatusColor('stopped');
  };

  const renderProduction = () => {
    const ps = handoff.productionStatus;
    if (!ps) {
      return (
        <div className="bg-white border border-gray-200 rounded-lg p-8 text-center text-sm text-gray-500">
          No production status was recorded with this handoff.
        </div>
      );
    }
    return (
      <div className="space-y-2">
        <div className="grid grid-cols-5 gap-2">
          {[
            { label: 'Orders completed', value: ps.ordersCompleted },
            { label: 'In progress', value: ps.ordersInProgress },
            { label: 'Pending', value: ps.ordersPending },
            { label: 'Units produced', value: ps.unitsProduced },
            { label: 'Defects found', value: ps.defectsFound },
          ].map(tile => (
            <div key={tile.label} className="bg-white border border-gray-200 rounded-lg p-3 text-center">
              <div className="text-xl font-bold text-gray-800">{tile.value}</div>
              <div className="text-xs text-gray-500">{tile.label}</div>
            </div>
          ))}
        </div>
        {(ps.machines ?? []).map(machine => (
          <div key={machine.id} className="bg-white border border-gray-200 rounded-lg p-3 flex justify-between items-center">
            <h4 className="font-semibold text-gray-800">{machine.name}</h4>
            <span
              className="px-2 py-1 rounded text-xs font-medium text-white capitalize"
              style={{ backgroundColor: getMachineColor(machine.status) }}
            >
              {machine.status}
            </span>
          </div>
        ))}
      </div>
    );
  };

  const editable = handoff.status === 'pending' || handoff.status === 'in_progress';

  const renderNotes = () => (
    <div className="space-y-2">
      <div className="bg-white border border-gray-200 rounded-lg p-3">
        <h4 className="font-semibold text-gray-800 mb-3">Notes for Incoming Shift</h4>
        <textarea
          className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500 disabled:bg-gray-50"
          rows={5}
          value={notesDraft}
          onChange={(e) => setNotesDraft(e.target.value)}
          disabled={!editable}
          placeholder="Add any additional notes or observations..."
        ></textarea>
        <div className="flex items-center justify-between mt-2">
          <p className="text-xs text-gray-400">
            From {handoff.outgoingOperator.name}{handoff.startedAt ? ` • started ${handoff.startedAt.toLocaleTimeString()}` : ''}
          </p>
          {editable && onSaveNotes && (
            <button
              onClick={() => run(() => onSaveNotes(handoff, notesDraft))}
              disabled={busy || notesDraft === (handoff.generalNotes ?? '')}
              className="px-4 py-2 bg-blue-600 text-white text-sm font-medium rounded-lg hover:bg-blue-700 transition-colors disabled:opacity-50"
            >
              Save Notes
            </button>
          )}
        </div>
      </div>
    </div>
  );

  return (
    <div className={`bg-gray-50 rounded-lg p-3 ${className}`}>
      {/* Header */}
      <div className="flex justify-between items-start mb-3">
        <div>
          <h2 className="text-xl font-bold text-gray-800">Shift Handoff</h2>
          <p className="text-sm text-gray-600">Digital shift handover interface</p>
        </div>
        <div className="flex items-center gap-2">
          {handoffs.length > 1 && (
            <select
              value={handoff.id}
              onChange={(e) => setSelectedId(e.target.value)}
              className="px-2 py-1 border border-gray-300 rounded-lg text-sm bg-white"
            >
              {handoffs.map(h => (
                <option key={h.id} value={h.id}>
                  {h.date.toLocaleDateString()} {h.outgoingShift} → {h.incomingShift}{h.area ? ` • ${h.area}` : ''} ({(h.status ?? '').replace('_', ' ')})
                </option>
              ))}
            </select>
          )}
          <span className={`px-3 py-1 rounded-full text-sm font-medium ${
            handoff.status === 'completed' ? 'bg-green-100 text-green-700' :
            handoff.status === 'in_progress' ? 'bg-blue-100 text-blue-700' :
            'bg-gray-100 text-gray-700'
          }`}>
            {(handoff.status ?? '').replace('_', ' ').toUpperCase()}
          </span>
        </div>
      </div>

      {/* Shift Info */}
      <div className="bg-white border border-gray-200 rounded-lg p-3 mb-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="text-center">
              <div className="w-12 h-12 rounded-full bg-gradient-to-br from-blue-400 to-blue-600 flex items-center justify-center text-white font-medium mb-1">
                {handoff.outgoingOperator.avatar}
              </div>
              <div className="text-xs text-gray-500">Outgoing</div>
              <div className="text-sm font-medium">{handoff.outgoingOperator.name}</div>
            </div>
            <div className="text-center px-4">
              <div className="text-xs text-gray-500">{getShiftLabel(handoff.outgoingShift)}</div>
              <div className="text-2xl">→</div>
              <div className="text-xs text-gray-500">{getShiftLabel(handoff.incomingShift)}</div>
            </div>
            <div className="text-center">
              <div className="w-12 h-12 rounded-full bg-gradient-to-br from-green-400 to-green-600 flex items-center justify-center text-white font-medium mb-1">
                {handoff.incomingOperator?.avatar || '?'}
              </div>
              <div className="text-xs text-gray-500">Incoming</div>
              <div className="text-sm font-medium">{handoff.incomingOperator?.name || 'Awaiting'}</div>
            </div>
          </div>
          <div className="text-right">
            <div className="text-sm text-gray-500">Handoff Date</div>
            <div className="font-medium">{handoff.date.toLocaleDateString()}</div>
          </div>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex gap-2 mb-2">
        {(['checklist', 'issues', 'production', 'notes'] as const).map(tab => (
          <button
            key={tab}
            onClick={() => setActiveTab(tab)}
            className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors flex items-center gap-2 ${
              activeTab === tab
                ? 'bg-blue-600 text-white'
                : 'bg-white text-gray-700 hover:bg-gray-100'
            }`}
          >
            {tab === 'checklist' && '✓ Checklist'}
            {tab === 'issues' && `⚠️ Issues (${(handoff.activeIssues ?? []).length})`}
            {tab === 'production' && '📊 Production'}
            {tab === 'notes' && '📝 Notes'}
          </button>
        ))}
      </div>

      {/* Content */}
      {activeTab === 'checklist' && renderChecklist()}
      {activeTab === 'issues' && renderIssues()}
      {activeTab === 'production' && renderProduction()}
      {activeTab === 'notes' && renderNotes()}

      {error && (
        <div className="mt-4 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{error}</div>
      )}

      {/* Action Buttons */}
      <div className="mt-6 flex justify-end gap-3">
        {handoff.status === 'pending' && onStart && (
          <button
            onClick={() => run(() => onStart(handoff))}
            disabled={busy}
            className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors disabled:opacity-50"
          >
            Start Handoff
          </button>
        )}
        {handoff.status === 'in_progress' && onComplete && (
          <button
            onClick={() => run(() => onComplete(handoff))}
            className="px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 transition-colors flex items-center gap-2 disabled:opacity-50"
            disabled={busy || completedItems < totalItems}
            title={completedItems < totalItems ? 'Complete every checklist item first' : undefined}
          >
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
            </svg>
            Complete Handoff
          </button>
        )}
        {handoff.status === 'completed' && onAcknowledge && (
          <button
            onClick={() => {
              const notes = window.prompt('Acknowledgement notes (optional)') ?? undefined;
              if (notes !== undefined) run(() => onAcknowledge(handoff, notes));
            }}
            disabled={busy}
            className="px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 transition-colors disabled:opacity-50"
          >
            Acknowledge as Incoming Shift
          </button>
        )}
        {handoff.status === 'acknowledged' && (
          <span className="text-sm text-green-700">
            ✓ Acknowledged by {handoff.incomingOperator?.name ?? 'incoming shift'}
            {handoff.acknowledgedAt ? ` at ${(handoff.acknowledgedAt ?? 0).toLocaleString()}` : ''}
          </span>
        )}
      </div>
    </div>
  );
};

export default HandoffChecklists;
