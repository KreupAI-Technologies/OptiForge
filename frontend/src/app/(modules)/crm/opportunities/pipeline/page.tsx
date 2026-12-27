'use client';

import { DataGrid } from '@/components/data-grid';
import { Button } from '@/components/ui/button';
import { dateText } from '@/lib/date-text';
import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import {
  TrendingUp,
  Banknote,
  Target,
  Users,
  Calendar,
  Eye,
  Edit,
  Search,
  List,
  LayoutGrid,
  RefreshCw,
  Building2,
  Clock,
  Award,
  CheckCircle,
  BarChart3,
} from 'lucide-react';
import { DragDropContext, Droppable, Draggable, type DropResult } from '@hello-pangea/dnd';
import { crmService } from '@/services/crm.service';
import { compactMoney, sharedCurrency } from '@/lib/currency';
import { useToast } from '@/components/ui';
import CrmDataState from '@/components/crm/CrmDataState';
import { CloseDealDialog } from '@/components/crm/CloseDealDialog';
import {
  OPPORTUNITY_STAGES,
  countBy,
  isClosedStage,
  opportunityRow,
  stageName,
  type OpportunityRow,
} from '@/lib/crm/opportunity-stages';

const STAGE_LOOK: Record<string, { color: string; bgColor: string }> = {
  prospecting: { color: 'text-gray-700', bgColor: 'bg-gray-100' },
  qualification: { color: 'text-blue-700', bgColor: 'bg-blue-50' },
  proposal: { color: 'text-indigo-700', bgColor: 'bg-indigo-50' },
  negotiation: { color: 'text-orange-700', bgColor: 'bg-orange-50' },
  closed_won: { color: 'text-green-700', bgColor: 'bg-green-50' },
  closed_lost: { color: 'text-red-700', bgColor: 'bg-red-50' },
};

export default function OpportunitiesPipelinePage() {
  const router = useRouter();
  const { addToast } = useToast();
  const [allOpportunities, setAllOpportunities] = useState<OpportunityRow[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [viewMode, setViewMode] = useState<'kanban' | 'list'>('kanban');
  const [ownerFilter, setOwnerFilter] = useState('');
  const [sourceFilter, setSourceFilter] = useState('');
  const [closing, setClosing] = useState<{ deal: OpportunityRow; stage: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [refreshing, setRefreshing] = useState(true);

  useEffect(() => {
    let active = true;
    (async () => {
      setRefreshing(true);
      setError(null);
      try {
        const [pipeline, won, lost] = await Promise.all([
          crmService.opportunityViews.getPipeline(),
          crmService.opportunityViews.getWon(),
          crmService.opportunityViews.getLost(),
        ]);
        if (!active) return;
        const open = (pipeline?.stages ?? []).flatMap((s: any) => s.opportunities ?? []);
        setAllOpportunities(
          [...open, ...(won?.opportunities ?? []), ...(lost?.opportunities ?? [])].map(opportunityRow),
        );
      } catch (e) {
        if (active) setError(e instanceof Error ? e.message : 'Could not load the pipeline');
      } finally {
        if (active) setRefreshing(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [reloadKey]);

  const owners = countBy(allOpportunities.map((o) => o.owner)).map(([name]) => name);
  const sources = countBy(allOpportunities.map((o) => o.source)).map(([name]) => name);
  const query = searchQuery.trim().toLowerCase();
  const shown = allOpportunities.filter(
    (o) =>
      (!query || [o.name, o.accountName, o.contactName].some((text) => text.toLowerCase().includes(query))) &&
      (!ownerFilter || o.owner === ownerFilter) &&
      (!sourceFilter || o.source === sourceFilter),
  );

  // The figures follow the search and the filters.
  const total = (rows: OpportunityRow[]) => rows.reduce((sum, o) => sum + o.value, 0);
  const openOpps = shown.filter((o) => !isClosedStage(o.stage));
  const won = shown.filter((o) => o.stage === 'closed_won');
  const stats = {
    totalOpportunities: openOpps.length,
    totalValue: total(openOpps),
    weightedValue: openOpps.reduce((sum, o) => sum + (o.value * o.probability) / 100, 0),
    avgDealSize: total(openOpps) / (openOpps.length || 1),
    wonDeals: won.length,
    wonValue: total(won),
  };

  /** Stores the new stage; the card moves back when the server refuses. */
  const moveDeal = async (deal: OpportunityRow, stage: string, result: Record<string, string | undefined> = {}) => {
    const place = (row: OpportunityRow) =>
      setAllOpportunities((rows) => rows.map((o) => (o.id === deal.id ? row : o)));
    const probability = OPPORTUNITY_STAGES.find((s) => s.id === stage)?.probability ?? deal.probability;
    place({ ...deal, stage, probability, daysInStage: 0 });
    try {
      await crmService.opportunities.update(deal.id, { stage, ...result } as any);
      addToast({ title: 'Stage updated', message: `${deal.name} is now at ${stageName(stage)}.`, variant: 'success' });
    } catch (e) {
      place(deal);
      throw e;
    }
  };

  const handleDragEnd = (result: DropResult) => {
    const stage = result.destination?.droppableId;
    const deal = allOpportunities.find((o) => o.id === result.draggableId);
    if (!stage || !deal || deal.stage === stage) return;
    if (isClosedStage(stage)) {
      setClosing({ deal, stage });
      return;
    }
    moveDeal(deal, stage).catch((e) =>
      addToast({
        title: 'Stage not saved',
        message: e instanceof Error ? e.message : 'The deal stays where it was.',
        variant: 'error',
      }),
    );
  };

  return (
    <div className="p-3">
      {/* Statistics Cards */}
      <div className="grid grid-cols-1 md:grid-cols-6 gap-2 mb-2">
        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-gray-600">Open Opportunities</p>
              <p className="text-xl font-semibold text-gray-900 mt-1">{stats.totalOpportunities}</p>
            </div>
            <Target className="h-4 w-4 text-gray-400" />
          </div>
        </div>

        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-gray-600">Pipeline Value</p>
              <p className="text-xl font-semibold text-gray-900 mt-1">{compactMoney(stats.totalValue, sharedCurrency(openOpps))}</p>
            </div>
            <Banknote className="h-4 w-4 text-gray-400" />
          </div>
        </div>

        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-gray-600">Weighted Value</p>
              <p className="text-xl font-semibold text-gray-900 mt-1">{compactMoney(stats.weightedValue, sharedCurrency(openOpps))}</p>
            </div>
            <TrendingUp className="h-4 w-4 text-gray-400" />
          </div>
        </div>

        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-gray-600">Avg Deal Size</p>
              <p className="text-xl font-semibold text-gray-900 mt-1">{compactMoney(stats.avgDealSize, sharedCurrency(openOpps))}</p>
            </div>
            <BarChart3 className="h-4 w-4 text-gray-400" />
          </div>
        </div>

        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-gray-600">Won Deals</p>
              <p className="text-xl font-semibold text-gray-900 mt-1">{stats.wonDeals}</p>
            </div>
            <Award className="h-4 w-4 text-gray-400" />
          </div>
        </div>

        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-gray-600">Won Value</p>
              <p className="text-xl font-semibold text-gray-900 mt-1">{compactMoney(stats.wonValue, sharedCurrency(won))}</p>
            </div>
            <CheckCircle className="h-4 w-4 text-gray-400" />
          </div>
        </div>
      </div>

      {/* Search and Filters */}
      <div className="bg-white rounded-lg border border-gray-200 p-3 mb-3">
        <div className="flex items-center space-x-3">
          <div className="flex-1">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
              <input
                type="text"
                placeholder="Search opportunities by name, account, or contact..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="h-8 w-full pl-8 rounded border border-gray-300 px-2 text-sm"
              />
            </div>
          </div>
          <select
            aria-label="Owner"
            value={ownerFilter}
            onChange={(e) => setOwnerFilter(e.target.value)}
            className="h-8 rounded border border-gray-300 px-2 text-sm"
          >
            <option value="">All owners</option>
            {owners.map((name) => (
              <option key={name} value={name}>
                {name}
              </option>
            ))}
          </select>
          <select
            aria-label="Source"
            value={sourceFilter}
            onChange={(e) => setSourceFilter(e.target.value)}
            className="h-8 rounded border border-gray-300 px-2 text-sm"
          >
            <option value="">All sources</option>
            {sources.map((name) => (
              <option key={name} value={name}>
                {name}
              </option>
            ))}
          </select>
          <Button variant="outline" onClick={() => setViewMode(viewMode === 'kanban' ? 'list' : 'kanban')}>
            {viewMode === 'kanban' ? <List /> : <LayoutGrid />}
            <span>{viewMode === 'kanban' ? 'List' : 'Board'}</span>
          </Button>
          <Button
            variant="outline"
            type="button"
            onClick={() => setReloadKey((k) => k + 1)}
            disabled={refreshing}
          >
            <RefreshCw className={`h-4 w-4 ${refreshing ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </Button>
        </div>
      </div>

      <CrmDataState loading={refreshing && allOpportunities.length === 0} error={error} className="mb-3" />

      {/* Kanban Pipeline View */}
      {viewMode === 'kanban' && (
        <DragDropContext onDragEnd={handleDragEnd}>
          <div className="flex space-x-3 overflow-x-auto pb-3">
            {OPPORTUNITY_STAGES.map((stage) => {
              const deals = shown.filter((o) => o.stage === stage.id);
              const look = STAGE_LOOK[stage.id];

              return (
                <Droppable key={stage.id} droppableId={stage.id}>
                  {(provided: any, snapshot: any) => (
                    <div
                      ref={provided.innerRef}
                      {...provided.droppableProps}
                      className={`flex-shrink-0 w-80 ${look.bgColor} rounded-lg p-3 ${
                        snapshot.isDraggingOver ? 'ring-2 ring-blue-500' : ''
                      }`}
                    >
                      {/* Stage Header */}
                      <div className="mb-2">
                        <div className="flex items-center justify-between mb-2">
                          <h3 className={`font-semibold text-sm ${look.color}`}>{stage.name}</h3>
                          <span className={`px-1.5 py-0.5 rounded text-xs font-semibold ${look.color} bg-white`}>
                            {deals.length}
                          </span>
                        </div>
                        <div className="flex items-center justify-between text-sm">
                          <span className="text-gray-600">
                            {compactMoney(total(deals), sharedCurrency(deals))}
                          </span>
                          <span className="text-gray-500">{stage.probability}% prob</span>
                        </div>
                      </div>

                      {/* Opportunity Cards */}
                      <div className="space-y-2 min-h-[200px]">
                        {deals.map((opportunity, index) => (
                          <Draggable key={opportunity.id} draggableId={opportunity.id} index={index}>
                            {(provided: any, snapshot: any) => (
                              <div
                                ref={provided.innerRef}
                                {...provided.draggableProps}
                                {...provided.dragHandleProps}
                                className={`bg-white rounded-lg border-2 border-gray-200 p-3 cursor-move ${
                                  snapshot.isDragging ? 'ring-2 ring-blue-500' : ''
                                }`}
                                onClick={() => router.push(`/crm/opportunities/view/${opportunity.id}`)}
                              >
                                {/* Priority & Value */}
                                <div className="flex items-center justify-between mb-2">
                                  <div className="flex items-center space-x-2">
                                    <span className="text-base font-semibold text-gray-900">
                                      {compactMoney(opportunity.value, opportunity.currency)}
                                    </span>
                                  </div>
                                  <span className="text-xs font-semibold px-2 py-1 bg-blue-100 text-blue-700 rounded">
                                    {opportunity.probability}%
                                  </span>
                                </div>

                                {/* Opportunity Name */}
                                <h4 className="font-semibold text-gray-900 mb-2 line-clamp-2">{opportunity.name}</h4>

                                {/* Account & Contact */}
                                <div className="space-y-1 mb-2 text-sm">
                                  <div className="flex items-center text-gray-600">
                                    <Building2 className="h-3 w-3 mr-2" />
                                    <span className="truncate">{opportunity.accountName}</span>
                                  </div>
                                  <div className="flex items-center text-gray-600">
                                    <Users className="h-3 w-3 mr-2" />
                                    <span className="truncate">{opportunity.contactName}</span>
                                  </div>
                                </div>

                                {/* Close Date */}
                                <div className="flex items-center justify-between text-xs text-gray-500 mb-2">
                                  <div className="flex items-center">
                                    <Calendar className="h-3 w-3 mr-1" />
                                    <span>{dateText(opportunity.expectedCloseDate)}</span>
                                  </div>
                                  <div className="flex items-center">
                                    <Clock className="h-3 w-3 mr-1" />
                                    <span>{opportunity.daysInStage}d in stage</span>
                                  </div>
                                </div>

                                {opportunity.nextStep && (
                                  <p className="mb-2 truncate text-xs text-gray-600">Next: {opportunity.nextStep}</p>
                                )}

                                {/* Owner */}
                                <div className="flex items-center justify-between pt-2 border-t border-gray-200">
                                  <span className="text-xs text-gray-600">{opportunity.owner}</span>
                                  <div className="flex space-x-1">
                                    <Button
                                      variant="ghost"
                                      size="icon"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        router.push(`/crm/opportunities/view/${opportunity.id}`);
                                      }}
                                    >
                                      <Eye />
                                    </Button>
                                    <Button
                                      variant="ghost"
                                      size="icon"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        router.push(`/crm/opportunities/edit/${opportunity.id}`);
                                      }}
                                    >
                                      <Edit />
                                    </Button>
                                  </div>
                                </div>
                              </div>
                            )}
                          </Draggable>
                        ))}
                        {provided.placeholder}
                      </div>
                    </div>
                  )}
                </Droppable>
              );
            })}
          </div>
        </DragDropContext>
      )}

      {/* List View */}
      {viewMode === 'list' && (
        <div className="bg-white rounded-lg border border-gray-200 overflow-hidden">
          <DataGrid search={false}>
            <thead>
              <tr>
                <th>Opportunity</th>
                <th>Account</th>
                <th>Stage</th>
                <th>Value</th>
                <th>Probability</th>
                <th>Close Date</th>
                <th>Owner</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {shown.map((opp) => (
                <tr key={opp.id}>
                  <td>
                    <div className="flex items-center space-x-2">
                      <span className="font-medium text-gray-900">{opp.name}</span>
                    </div>
                  </td>
                  <td className="text-gray-600">{opp.accountName}</td>
                  <td>
                    <span className="px-1.5 py-0.5 text-xs font-semibold rounded bg-blue-100 text-blue-700">
                      {stageName(opp.stage)}
                    </span>
                  </td>
                  <td className="font-semibold text-gray-900">{compactMoney(opp.value, opp.currency)}</td>
                  <td>
                    <div className="flex items-center space-x-2">
                      <div className="flex-1 bg-gray-200 rounded-full h-2 w-16">
                        <div
                          className="bg-blue-500 h-2 rounded-full"
                          style={{ width: `${opp.probability}%` }}
                        ></div>
                      </div>
                      <span className="font-semibold">{opp.probability}%</span>
                    </div>
                  </td>
                  <td className="text-gray-600">
                    {dateText(opp.expectedCloseDate)}
                  </td>
                  <td className="text-gray-600">{opp.owner}</td>
                  <td>
                    <div className="flex space-x-2">
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={() => router.push(`/crm/opportunities/view/${opp.id}`)}
                        className="h-7 w-7"
                      >
                        <Eye />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={() => router.push(`/crm/opportunities/edit/${opp.id}`)}
                        className="h-7 w-7"
                      >
                        <Edit />
                      </Button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </DataGrid>
        </div>
      )}

      {closing && (
        <CloseDealDialog
          dealName={closing.deal.name}
          won={closing.stage === 'closed_won'}
          onCancel={() => setClosing(null)}
          onConfirm={async (result) => {
            await moveDeal(closing.deal, closing.stage, result);
            setClosing(null);
          }}
        />
      )}
    </div>
  );
}
