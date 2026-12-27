'use client';

import { cn } from '@/lib/utils';
import { Button, buttonVariants } from '@/components/ui/button';
import React, { useState, useMemo, useCallback, useEffect } from 'react';
import Link from 'next/link';
import { crmService, asArray } from '@/services/crm.service';
import {
  Calendar,
  User,
  Plus,
  Search,
  Clock,
  Building2,
  Phone,
  Mail,
  ChevronDown,
  ChevronUp,
  GripVertical,
  Target,
} from 'lucide-react';
import { companyCurrency } from '@/lib/currency';
import { dateText } from '@/lib/date-text';
import { useToast } from '@/components/ui';
import CrmDataState from './CrmDataState';
import { CloseDealDialog } from './CloseDealDialog';
import { OPPORTUNITY_STAGES, isClosedStage } from '@/lib/crm/opportunity-stages';

// Types
interface Opportunity {
  id: string;
  name: string;
  company: string;
  companyLogo?: string;
  value: number;
  currency: string;
  stage: string;
  probability: number;
  expectedCloseDate: Date | null;
  owner: { id: string; name: string; avatar?: string };
  contacts: { name: string; role: string; email: string; phone?: string }[];
  daysInStage: number;
  tags: string[];
  nextStep?: string;
  source: string;
  notes?: string;
}

interface Stage {
  id: string;
  name: string;
  color: string;
  probability: number;
  order: number;
}

interface PipelineKanbanProps {
  opportunities?: Opportunity[];
  stages?: Stage[];
  onOpportunityMove?: (opportunityId: string, fromStage: string, toStage: string) => void;
  onOpportunityClick?: (opportunityId: string) => void;
  onOpportunityEdit?: (opportunityId: string) => void;
  onAddOpportunity?: (stageId: string) => void;
  showWonLost?: boolean;
}

const STAGE_COLORS: Record<string, string> = {
  prospecting: 'var(--chart-5)',
  qualification: 'var(--chart-1)',
  proposal: 'var(--chart-3)',
  negotiation: 'var(--chart-2)',
  closed_won: 'var(--chart-4)',
  closed_lost: 'var(--chart-6)',
};

const defaultStages: Stage[] = OPPORTUNITY_STAGES.map((s, i) => ({ ...s, color: STAGE_COLORS[s.id], order: i + 1 }));

const daysSince = (value?: string | null): number =>
  value ? Math.max(0, Math.floor((Date.now() - new Date(value).getTime()) / 86400000)) : 0;

// Map an API opportunity record onto the local Opportunity shape.
const mapApiOpportunity = (o: any): Opportunity => ({
  id: String(o?.id ?? ''),
  name: o?.name ?? '',
  company: o?.customerName ?? o?.account ?? o?.company ?? '',
  value: Number(o?.amount ?? o?.value ?? 0),
  currency: o?.currency ?? companyCurrency(),
  stage: String(o?.stage ?? 'prospecting'),
  probability: Number(o?.probability ?? 0),
  expectedCloseDate: o?.expectedCloseDate ? new Date(o.expectedCloseDate) : null,
  owner: { id: String(o?.ownerId ?? o?.owner ?? ''), name: o?.ownerName ?? o?.owner ?? 'Unassigned' },
  contacts: o?.contact
    ? [
        {
          name: `${o.contact.firstName ?? ''} ${o.contact.lastName ?? ''}`.trim(),
          role: o.contact.position ?? '',
          email: o.contact.email ?? '',
          phone: o.contact.phone ?? o.contact.mobile ?? '',
        },
      ]
    : o?.contactName
      ? [{ name: o.contactName, role: o?.contactRole ?? '', email: o?.contactEmail ?? '', phone: o?.contactPhone ?? '' }]
      : [],
  daysInStage: daysSince(o?.stageChangedAt ?? o?.createdAt),
  nextStep: o?.nextStep ?? '',
  tags: Array.isArray(o?.tags) ? o.tags : [],
  source: o?.source ?? o?.leadSource ?? '',
});

// Format currency
const formatCurrency = (value: number, currency: string = companyCurrency()) => {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency,
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(value);
};

/**
 * PipelineKanban - Enhanced drag-drop opportunity board
 * Features smooth animations, card details, and stage management
 */
export function PipelineKanban({
  opportunities: propOpportunities,
  stages: propStages,
  onOpportunityMove,
  onOpportunityClick,
  onOpportunityEdit,
  onAddOpportunity,
  showWonLost = true,
}: PipelineKanbanProps) {
  const [opportunities, setOpportunities] = useState<Opportunity[]>(
    propOpportunities || []
  );
  const [error, setError] = useState<string | null>(null);
  const stages = (propStages || defaultStages).filter((s) => showWonLost || !isClosedStage(s.id));

  // Load opportunities from the API when the parent does not supply them.
  useEffect(() => {
    if (propOpportunities) {
      setOpportunities(propOpportunities);
      return;
    }
    let active = true;
    (async () => {
      try {
        const res = await crmService.opportunities.getAll();
        if (!active) return;
        setOpportunities(asArray(res).map(mapApiOpportunity));
      } catch (e) {
        if (active) setError(e instanceof Error ? e.message : 'Could not load the opportunities');
      }
    })();
    return () => {
      active = false;
    };
  }, [propOpportunities]);

  const { addToast } = useToast();
  const [closing, setClosing] = useState<{ opp: Opportunity; stageId: string } | null>(null);
  const [draggedOpp, setDraggedOpp] = useState<Opportunity | null>(null);
  const [dragOverStage, setDragOverStage] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [filterOwner, setFilterOwner] = useState<string>('all');
  const [expandedCard, setExpandedCard] = useState<string | null>(null);
  const [showQuickAdd, setShowQuickAdd] = useState<string | null>(null);

  // Filter opportunities
  const filteredOpportunities = useMemo(() => {
    return opportunities.filter(opp => {
      const matchesSearch =
        (opp.name ?? '').toLowerCase().includes(searchQuery.toLowerCase()) ||
        (opp.company ?? '').toLowerCase().includes(searchQuery.toLowerCase());
      const matchesOwner = filterOwner === 'all' || opp.owner.id === filterOwner;
      return matchesSearch && matchesOwner;
    });
  }, [opportunities, searchQuery, filterOwner]);

  // Get opportunities by stage
  const getStageOpportunities = useCallback(
    (stageId: string) => filteredOpportunities.filter(opp => opp.stage === stageId),
    [filteredOpportunities]
  );

  // Calculate stage totals
  const getStageTotals = useCallback(
    (stageId: string) => {
      const stageOpps = getStageOpportunities(stageId);
      return {
        count: stageOpps.length,
        value: stageOpps.reduce((sum, o) => sum + (Number(o.value) || 0), 0),
        weightedValue: stageOpps.reduce((sum, o) => sum + o.value * (o.probability / 100), 0),
      };
    },
    [getStageOpportunities]
  );

  // Pipeline totals: open deals only
  const pipelineTotals = useMemo(() => {
    const open = filteredOpportunities.filter((o) => !isClosedStage(o.stage));
    return {
      totalValue: open.reduce((sum, o) => sum + (Number(o.value) || 0), 0),
      weightedValue: open.reduce((sum, o) => sum + o.value * (o.probability / 100), 0),
      count: open.length,
    };
  }, [filteredOpportunities]);

  // Unique owners for filter
  const owners = useMemo(() => {
    const ownerMap = new Map<string, { id: string; name: string }>();
    opportunities.forEach(opp => ownerMap.set(opp.owner.id, opp.owner));
    return Array.from(ownerMap.values());
  }, [opportunities]);

  // Drag handlers
  const handleDragStart = (e: React.DragEvent, opp: Opportunity) => {
    setDraggedOpp(opp);
    e.dataTransfer.effectAllowed = 'move';
    // Add a slight delay for better visual feedback
    setTimeout(() => {
      (e.target as HTMLElement).style.opacity = '0.5';
    }, 0);
  };

  const handleDragEnd = (e: React.DragEvent) => {
    (e.target as HTMLElement).style.opacity = '1';
    setDraggedOpp(null);
    setDragOverStage(null);
  };

  const handleDragOver = (e: React.DragEvent, stageId: string) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    setDragOverStage(stageId);
  };

  const handleDragLeave = () => {
    setDragOverStage(null);
  };

  /** Stores the new stage; the card moves back when the server refuses. */
  const move = async (opp: Opportunity, stageId: string, result: Record<string, string | undefined> = {}) => {
    const place = (row: Opportunity) => setOpportunities((prev) => prev.map((o) => (o.id === opp.id ? row : o)));
    const probability = stages.find((s) => s.id === stageId)?.probability ?? opp.probability;
    place({ ...opp, stage: stageId, probability, daysInStage: 0 });
    try {
      await crmService.opportunities.update(opp.id, { stage: stageId, ...result } as any);
    } catch (e) {
      place(opp);
      throw e;
    }
    onOpportunityMove?.(opp.id, opp.stage, stageId);
  };

  const handleDrop = (e: React.DragEvent, stageId: string) => {
    e.preventDefault();
    setDragOverStage(null);
    if (!draggedOpp || draggedOpp.stage === stageId) return;
    if (isClosedStage(stageId)) {
      setClosing({ opp: draggedOpp, stageId });
      return;
    }
    move(draggedOpp, stageId).catch((err) =>
      addToast({
        title: 'Stage not saved',
        message: err instanceof Error ? err.message : 'The deal stays where it was.',
        variant: 'error',
      }),
    );
  };

  return (
    <div className="h-full flex flex-col bg-gray-50 dark:bg-gray-900">
      {/* Header */}
      <div className="flex-shrink-0 bg-white dark:bg-gray-800 border-b border-gray-200 dark:border-gray-700 px-3 py-2">
        <div className="flex items-center justify-between mb-2">
          <div className="flex items-center gap-3">
            <Target className="w-4 h-4 text-blue-600" />
            <div>
              <h1 className="text-xl font-semibold text-gray-900 dark:text-white">Sales Pipeline</h1>
              <p className="text-sm text-gray-500">
                {pipelineTotals.count} opportunities • {formatCurrency(pipelineTotals.totalValue)} total •{' '}
                {formatCurrency(pipelineTotals.weightedValue)} weighted
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            {/* Search */}
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
              <input
                type="text"
                placeholder="Search opportunities..."
                value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
                className="h-8 pl-9 w-64 dark:bg-gray-700 rounded border border-gray-300 px-2 text-sm"
              />
            </div>

            {/* Owner Filter */}
            <select
              value={filterOwner}
              onChange={e => setFilterOwner(e.target.value)}
              className="h-8 dark:bg-gray-700 rounded border border-gray-300 px-2 text-sm"
            >
              <option value="all">All Owners</option>
              {owners.map(owner => (
                <option key={owner.id} value={owner.id}>
                  {owner.name}
                </option>
              ))}
            </select>

            {/* Add Button */}
            <Link href="/crm/opportunities/add" className={buttonVariants()}>
              <Plus />
              New Opportunity
            </Link>
          </div>
        </div>
      </div>

      <CrmDataState error={error} className="m-3 mb-0" />

      {/* Kanban Board */}
      <div className="flex-1 overflow-x-auto p-3">
        <div className="flex gap-2 h-full min-w-max">
          {stages.map(stage => {
            const totals = getStageTotals(stage.id);
            const stageOpps = getStageOpportunities(stage.id);
            const isOver = dragOverStage === stage.id;

            return (
              <div
                key={stage.id}
                className={`flex-shrink-0 w-80 flex flex-col rounded-lg ${
                  isOver
                    ? 'bg-blue-50 dark:bg-blue-900/20 ring-2 ring-blue-400 ring-offset-2'
                    : 'bg-white dark:bg-gray-800'
                } border border-gray-200 dark:border-gray-700`}
                onDragOver={e => handleDragOver(e, stage.id)}
                onDragLeave={handleDragLeave}
                onDrop={e => handleDrop(e, stage.id)}
              >
                {/* Stage Header */}
                <div className="flex-shrink-0 p-3 border-b border-gray-200 dark:border-gray-700">
                  <div className="flex items-center justify-between mb-2">
                    <div className="flex items-center gap-2">
                      <div
                        className="w-3 h-3 rounded-full"
                        style={{ backgroundColor: stage.color }}
                      />
                      <h3 className="font-semibold text-gray-900 dark:text-white">{stage.name}</h3>
                      <span className="px-1.5 py-0.5 text-xs font-medium bg-gray-100 dark:bg-gray-700 text-gray-600 dark:text-gray-400 rounded">
                        {totals.count}
                      </span>
                    </div>
                    <Button
                      variant="ghost"
                      size="icon"
                      onClick={() => onAddOpportunity?.(stage.id)}
                    >
                      <Plus />
                    </Button>
                  </div>
                  <div className="flex items-center justify-between text-sm">
                    <span className="text-gray-500">{formatCurrency(totals.value)}</span>
                    <span className="text-xs text-gray-400">{stage.probability}% prob</span>
                  </div>
                </div>

                {/* Opportunity Cards */}
                <div className="flex-1 overflow-y-auto p-3 space-y-2">
                  {stageOpps.map(opp => {
                    const isExpanded = expandedCard === opp.id;

                    return (
                      <div
                        key={opp.id}
                        draggable
                        onDragStart={e => handleDragStart(e, opp)}
                        onDragEnd={handleDragEnd}
                        onClick={() => onOpportunityClick?.(opp.id)}
                        className={`group bg-white dark:bg-gray-700 rounded-lg border border-gray-200 dark:border-gray-600 cursor-grab active:cursor-grabbing ${
                          draggedOpp?.id === opp.id ? 'opacity-50' : ''
                        }`}
                      >
                        {/* Card Header */}
                        <div className="p-3">
                          <div className="flex items-start justify-between mb-2">
                            <div className="flex items-center gap-2">
                              <GripVertical className="w-4 h-4 text-gray-300 opacity-0 group-hover:opacity-100 transition-opacity" />
                            </div>
                            <Button
                              variant="ghost"
                              onClick={e => {
                                e.stopPropagation();
                                setExpandedCard(isExpanded ? null : opp.id);
                              }}
                              className="opacity-0"
                            >
                              {isExpanded ? (
                                <ChevronUp className="w-4 h-4 text-gray-400" />
                              ) : (
                                <ChevronDown className="w-4 h-4 text-gray-400" />
                              )}
                            </Button>
                          </div>

                          <h4 className="font-medium text-gray-900 dark:text-white text-sm mb-1 line-clamp-2">
                            {opp.name}
                          </h4>

                          <div className="flex items-center gap-2 text-xs text-gray-500 mb-2">
                            <Building2 className="w-3.5 h-3.5" />
                            <span className="truncate">{opp.company}</span>
                          </div>

                          <div className="flex items-center justify-between">
                            <span className="text-base font-semibold text-gray-900 dark:text-white">
                              {formatCurrency(opp.value, opp.currency)}
                            </span>
                            <span className="px-2 py-0.5 text-xs font-medium rounded bg-gray-100 text-gray-600">
                              {opp.probability}%
                            </span>
                          </div>
                        </div>

                        {/* Card Footer */}
                        <div className="px-3 pb-3 pt-0">
                          <div className="flex items-center justify-between text-xs text-gray-500">
                            <div className="flex items-center gap-1">
                              <Calendar className="w-3.5 h-3.5" />
                              <span>{dateText(opp.expectedCloseDate)}</span>
                            </div>
                            <div className="flex items-center gap-1">
                              <Clock className="w-3.5 h-3.5" />
                              <span>{opp.daysInStage}d in stage</span>
                            </div>
                          </div>
                        </div>

                        {/* Expanded Details */}
                        {isExpanded && (
                          <div className="px-3 pb-3 border-t border-gray-100 dark:border-gray-600 pt-3 space-y-2">
                            {/* Owner */}
                            <div className="flex items-center gap-2">
                              <div className="flex-shrink-0 text-gray-400">
                                <User className="h-4 w-4" />
                              </div>
                              <span className="text-sm text-gray-700 dark:text-gray-300">{opp.owner.name}</span>
                            </div>

                            {/* Contact */}
                            {opp.contacts[0] && (
                              <div className="flex items-center gap-2 text-sm">
                                <span className="text-gray-500">Contact:</span>
                                <span className="text-gray-700 dark:text-gray-300">
                                  {opp.contacts[0].name}
                                  {opp.contacts[0].role && ` (${opp.contacts[0].role})`}
                                </span>
                              </div>
                            )}

                            {/* Tags */}
                            <div className="flex flex-wrap gap-1">
                              {(opp.tags ?? []).map((tag, idx) => (
                                <span
                                  key={idx}
                                  className="px-2 py-0.5 text-xs bg-gray-100 dark:bg-gray-600 text-gray-600 dark:text-gray-300 rounded"
                                >
                                  {tag}
                                </span>
                              ))}
                            </div>

                            {opp.nextStep && <p className="text-xs text-gray-500">Next: {opp.nextStep}</p>}

                            {/* Quick Actions */}
                            <div className="flex gap-2 pt-2">
                              {opp.contacts[0]?.phone ? (
                                <a
                                  href={`tel:${opp.contacts[0].phone.replace(/[^+\d]/g, '')}`}
                                  onClick={e => e.stopPropagation()}
                                  className={cn(buttonVariants({ variant: 'outline', size: 'sm' }), 'flex-1')}
                                >
                                  <Phone />
                                  Call
                                </a>
                              ) : (
                                <span title="No phone number for the contact" className="flex-1 flex items-center justify-center gap-1 px-3 py-1.5 text-xs bg-gray-50 text-gray-700 rounded cursor-not-allowed">
                                  <Phone className="w-3.5 h-3.5" />
                                  Call
                                </span>
                              )}
                              {opp.contacts[0]?.email ? (
                                <a
                                  href={`mailto:${encodeURIComponent(opp.contacts[0].email)}?subject=${encodeURIComponent(opp.name)}`}
                                  onClick={e => e.stopPropagation()}
                                  className={cn(buttonVariants({ variant: 'outline', size: 'sm' }), 'flex-1')}
                                >
                                  <Mail />
                                  Email
                                </a>
                              ) : (
                                <span title="No email address for the contact" className="flex-1 flex items-center justify-center gap-1 px-3 py-1.5 text-xs bg-gray-50 text-gray-700 rounded cursor-not-allowed">
                                  <Mail className="w-3.5 h-3.5" />
                                  Email
                                </span>
                              )}
                              <Button
                                variant="outline"
                                size="sm"
                                onClick={e => {
                                  e.stopPropagation();
                                  onOpportunityEdit?.(opp.id);
                                }}
                                className="flex-1"
                              >
                                Edit
                              </Button>
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}

                  {/* Empty State */}
                  {stageOpps.length === 0 && (
                    <div className="flex flex-col items-center justify-center py-6 text-gray-400">
                      <Target className="w-5 h-5 mb-2 opacity-50" />
                      <p className="text-sm">No opportunities</p>
                      <button
                        onClick={() => onAddOpportunity?.(stage.id)}
                        className="mt-2 text-xs text-blue-600 hover:text-blue-700"
                      >
                        + Add one
                      </button>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
      {closing && (
        <CloseDealDialog
          dealName={closing.opp.name}
          won={closing.stageId === 'closed_won'}
          onCancel={() => setClosing(null)}
          onConfirm={async (result) => {
            await move(closing.opp, closing.stageId, result);
            setClosing(null);
          }}
        />
      )}
    </div>
  );
}

export default PipelineKanban;
