'use client';

import { DataGrid } from '@/components/data-grid';
import { Button } from '@/components/ui/button';
import { dateText } from '@/lib/date-text';
import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import {
  TrendingUp,
  DollarSign,
  Target,
  Users,
  Calendar,
  Eye,
  Edit,
  Trash2,
  Plus,
  Filter,
  Search,
  Download,
  RefreshCw,
  ChevronRight,
  Building2,
  Mail,
  Phone,
  Clock,
  Award,
  AlertCircle,
  CheckCircle,
  XCircle,
  BarChart3,
  PieChart,
  TrendingDown,
} from 'lucide-react';
import { DragDropContext, Droppable, Draggable } from '@hello-pangea/dnd';
import { crmService } from '@/services/crm.service';

interface Opportunity {
  id: string;
  name: string;
  accountName: string;
  contactName: string;
  email: string;
  phone: string;
  stage: string;
  value: number;
  probability: number;
  expectedCloseDate: string;
  owner: string;
  createdDate: string;
  lastActivity: string;
  nextStep: string;
  source: string;
  products: string[];
  priority: 'high' | 'medium' | 'low';
  daysInStage: number;
}

interface Stage {
  id: string;
  name: string;
  color: string;
  bgColor: string;
  probability: number;
  opportunities: Opportunity[];
}

const stages: Stage[] = [
  {
    id: 'qualification',
    name: 'Qualification',
    color: 'text-blue-700',
    bgColor: 'bg-blue-50',
    probability: 20,
    opportunities: [],
  },
  {
    id: 'needs-analysis',
    name: 'Needs Analysis',
    color: 'text-purple-700',
    bgColor: 'bg-purple-50',
    probability: 40,
    opportunities: [],
  },
  {
    id: 'proposal',
    name: 'Proposal/Quote',
    color: 'text-indigo-700',
    bgColor: 'bg-indigo-50',
    probability: 60,
    opportunities: [],
  },
  {
    id: 'negotiation',
    name: 'Negotiation',
    color: 'text-orange-700',
    bgColor: 'bg-orange-50',
    probability: 75,
    opportunities: [],
  },
  {
    id: 'closed-won',
    name: 'Closed Won',
    color: 'text-green-700',
    bgColor: 'bg-green-50',
    probability: 100,
    opportunities: [],
  },
  {
    id: 'closed-lost',
    name: 'Closed Lost',
    color: 'text-red-700',
    bgColor: 'bg-red-50',
    probability: 0,
    opportunities: [],
  },
];

export default function OpportunitiesPipelinePage() {
  const router = useRouter();
  const [pipelineData, setPipelineData] = useState<Stage[]>(stages);
  const [searchQuery, setSearchQuery] = useState('');
  const [viewMode, setViewMode] = useState<'kanban' | 'list'>('kanban');
  const [showFilters, setShowFilters] = useState(false);
  const [allOpportunities, setAllOpportunities] = useState<Opportunity[]>([]);

  // Map a crm_leads status to this page's stage ids.
  const stageIdFromLeadStatus = (s: string): string => {
    switch (s) {
      case 'qualified':
        return 'qualification';
      case 'new':
      case 'contacted':
        return 'needs-analysis';
      case 'proposal':
        return 'proposal';
      case 'negotiation':
        return 'negotiation';
      case 'won':
        return 'closed-won';
      case 'lost':
        return 'closed-lost';
      default:
        return 'needs-analysis';
    }
  };

  const [reloadKey, setReloadKey] = useState(0);
  const [refreshing, setRefreshing] = useState(false);

  // Initialize pipeline with opportunities from the API (again on Refresh).
  useEffect(() => {
    let active = true;
    (async () => {
      setRefreshing(true);
      let opps: Opportunity[] = [];
      try {
        const [pipeline, won, lost] = await Promise.all([
          crmService.opportunityViews.getPipeline(),
          crmService.opportunityViews.getWon(),
          crmService.opportunityViews.getLost(),
        ]);
        const flat: any[] = [];
        (Array.isArray(pipeline?.stages) ? pipeline.stages : []).forEach((st: any) => {
          (Array.isArray(st?.opportunities) ? st.opportunities : []).forEach((o: any) => flat.push(o));
        });
        (Array.isArray(won?.opportunities) ? won.opportunities : []).forEach((o: any) => flat.push(o));
        (Array.isArray(lost?.opportunities) ? lost.opportunities : []).forEach((o: any) => flat.push(o));
        if (flat.length) {
          opps = flat.map((o: any) => ({
            id: String(o?.id ?? ''),
            name: o?.name ?? '',
            accountName: o?.account ?? '',
            contactName: o?.contact ?? '',
            email: '',
            phone: '',
            stage: stageIdFromLeadStatus(String(o?.stage ?? '')),
            value: Number(o?.value ?? 0),
            probability: Number(o?.probability ?? 0),
            expectedCloseDate: o?.expectedCloseDate ?? '',
            owner: o?.owner ?? '',
            createdDate: '',
            lastActivity: o?.lastContactDate ?? '',
            nextStep: '',
            source: o?.source ?? '',
            products: [],
            priority: 'medium',
            daysInStage: 0,
          }));
        }
      } catch {
        opps = [];
      }
      if (!active) return;
      setRefreshing(false);
      setAllOpportunities(opps);
      setPipelineData(
        stages.map((stage) => ({
          ...stage,
          opportunities: opps.filter((opp) => opp.stage === stage.id),
        })),
      );
    })();
    return () => {
      active = false;
    };
  }, [reloadKey]);

  // Calculate pipeline statistics
  const openOpps = allOpportunities.filter((o) => !o.stage.includes('closed'));
  const stats = {
    totalOpportunities: openOpps.length,
    totalValue: openOpps.reduce((sum, o) => sum + (Number(o.value) || 0), 0),
    weightedValue: openOpps.reduce((sum, o) => sum + o.value * (o.probability / 100), 0),
    avgDealSize: openOpps.length
      ? openOpps.reduce((sum, o) => sum + (Number(o.value) || 0), 0) / (openOpps.length || 1)
      : 0,
    wonDeals: allOpportunities.filter((o) => o.stage === 'closed-won').length,
    wonValue: allOpportunities
      .filter((o) => o.stage === 'closed-won')
      .reduce((sum, o) => sum + (Number(o.value) || 0), 0),
  };

  // Handle drag and drop
  const handleDragEnd = (result: any) => {
    if (!result.destination) return;

    const { source, destination, draggableId } = result;

    if (source.droppableId === destination.droppableId) {
      // Same column reordering
      const stage = pipelineData.find((s) => s.id === source.droppableId);
      if (!stage) return;

      const newOpportunities = Array.from(stage.opportunities);
      const [removed] = newOpportunities.splice(source.index, 1);
      newOpportunities.splice(destination.index, 0, removed);

      const newStages = pipelineData.map((s) =>
        s.id === source.droppableId ? { ...s, opportunities: newOpportunities } : s
      );

      setPipelineData(newStages);
    } else {
      // Moving between columns
      const sourceStage = pipelineData.find((s) => s.id === source.droppableId);
      const destStage = pipelineData.find((s) => s.id === destination.droppableId);

      if (!sourceStage || !destStage) return;

      const sourceOpportunities = Array.from(sourceStage.opportunities);
      const destOpportunities = Array.from(destStage.opportunities);

      const [movedOpportunity] = sourceOpportunities.splice(source.index, 1);
      movedOpportunity.stage = destination.droppableId;
      movedOpportunity.probability = destStage.probability;
      destOpportunities.splice(destination.index, 0, movedOpportunity);

      const newStages = pipelineData.map((s) => {
        if (s.id === source.droppableId) {
          return { ...s, opportunities: sourceOpportunities };
        }
        if (s.id === destination.droppableId) {
          return { ...s, opportunities: destOpportunities };
        }
        return s;
      });

      setPipelineData(newStages);
    }
  };

  const getPriorityIcon = (priority: string) => {
    switch (priority) {
      case 'high':
        return <AlertCircle className="h-4 w-4 text-red-600" />;
      case 'medium':
        return <AlertCircle className="h-4 w-4 text-yellow-600" />;
      case 'low':
        return <AlertCircle className="h-4 w-4 text-blue-600" />;
      default:
        return null;
    }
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
              <p className="text-xl font-semibold text-gray-900 mt-1">${((Number(stats.totalValue) || 0) / 1000).toFixed(0)}K</p>
            </div>
            <DollarSign className="h-4 w-4 text-gray-400" />
          </div>
        </div>

        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-gray-600">Weighted Value</p>
              <p className="text-xl font-semibold text-gray-900 mt-1">${((Number(stats.weightedValue) || 0) / 1000).toFixed(0)}K</p>
            </div>
            <TrendingUp className="h-4 w-4 text-gray-400" />
          </div>
        </div>

        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-gray-600">Avg Deal Size</p>
              <p className="text-xl font-semibold text-gray-900 mt-1">${((Number(stats.avgDealSize) || 0) / 1000).toFixed(0)}K</p>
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
              <p className="text-xl font-semibold text-gray-900 mt-1">${((Number(stats.wonValue) || 0) / 1000).toFixed(0)}K</p>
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
          <Button
            variant="outline"
            onClick={() => setShowFilters(!showFilters)}
          >
            <Filter />
            <span>Filters</span>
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

      {/* Kanban Pipeline View */}
      {viewMode === 'kanban' && (
        <DragDropContext onDragEnd={handleDragEnd}>
          <div className="flex space-x-3 overflow-x-auto pb-3">
            {pipelineData.map((stage) => {
              const stageValue = (stage.opportunities ?? []).reduce((sum, opp) => sum + (Number(opp.value) || 0), 0);
              const stageCount = (stage.opportunities ?? []).length;

              return (
                <Droppable key={stage.id} droppableId={stage.id}>
                  {(provided: any, snapshot: any) => (
                    <div
                      ref={provided.innerRef}
                      {...provided.droppableProps}
                      className={`flex-shrink-0 w-80 ${stage.bgColor} rounded-lg p-3 ${
                        snapshot.isDraggingOver ? 'ring-2 ring-blue-500' : ''
                      }`}
                    >
                      {/* Stage Header */}
                      <div className="mb-2">
                        <div className="flex items-center justify-between mb-2">
                          <h3 className={`font-semibold text-sm ${stage.color}`}>{stage.name}</h3>
                          <span className={`px-1.5 py-0.5 rounded text-xs font-semibold ${stage.color} bg-white`}>
                            {stageCount}
                          </span>
                        </div>
                        <div className="flex items-center justify-between text-sm">
                          <span className="text-gray-600">
                            ${(stageValue / 1000).toFixed(0)}K
                          </span>
                          <span className="text-gray-500">{stage.probability}% prob</span>
                        </div>
                      </div>

                      {/* Opportunity Cards */}
                      <div className="space-y-2 min-h-[200px]">
                        {(stage.opportunities ?? []).map((opportunity, index) => (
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
                                    {getPriorityIcon(opportunity.priority)}
                                    <span className="text-base font-semibold text-gray-900">
                                      ${((Number(opportunity.value) || 0) / 1000).toFixed(0)}K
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
              {allOpportunities.map((opp) => (
                <tr key={opp.id}>
                  <td>
                    <div className="flex items-center space-x-2">
                      {getPriorityIcon(opp.priority)}
                      <span className="font-medium text-gray-900">{opp.name}</span>
                    </div>
                  </td>
                  <td className="text-gray-600">{opp.accountName}</td>
                  <td>
                    <span className="px-1.5 py-0.5 text-xs font-semibold rounded bg-blue-100 text-blue-700">
                      {stages.find((s) => s.id === opp.stage)?.name}
                    </span>
                  </td>
                  <td className="font-semibold text-gray-900">${((Number(opp.value) || 0) / 1000).toFixed(0)}K</td>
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
    </div>
  );
}
