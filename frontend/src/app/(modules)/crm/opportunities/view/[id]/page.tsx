'use client';

import { DataGrid } from '@/components/data-grid';
import { Button } from '@/components/ui/button';
import { useState, useEffect } from 'react';
import { useRouter, useParams } from 'next/navigation';
import { crmService } from '@/services/crm.service';
import {
  ArrowLeft,
  Edit,
  Mail,
  Building2,
  Calendar,
  TrendingUp,
  Banknote,
  Target,
  Clock,
  CheckCircle,
  MessageSquare,
  FileText,
  PhoneCall,
  Video,
  Activity,
  ArrowRight,
  Circle,
  Package,
  AlertCircle,
  Send,
  BarChart3,
} from 'lucide-react';
import { useToast } from '@/components/ui';
import { useRecordActivity } from '@/components/crm/use-record-activity';
import { CloseDealDialog } from '@/components/crm/CloseDealDialog';
import { Shell } from '@/components/sales/DialogShell';
import { lookup } from '@/lib/lookup';
import { currencySign, sharedCurrency } from '@/lib/currency';

interface Opportunity {
  currency?: string;
  id: string;
  name: string;
  account: string;
  contact: string;
  stage: 'prospecting' | 'qualification' | 'proposal' | 'negotiation' | 'closed_won' | 'closed_lost';
  amount: number;
  probability: number;
  expectedCloseDate: string;
  owner: string;
  createdAt: string;
  type: string;
  leadSource: string;
  description: string;
  /** What the form asks beyond the basics, in the order it asks. */
  requirements: Array<[label: string, text: string]>;
}

interface OpportunityActivity {
  id: string;
  opportunityId: string;
  type: 'call' | 'email' | 'meeting' | 'note' | 'stage_change' | 'task' | 'proposal' | 'video_call';
  title: string;
  description: string;
  performedBy: string;
  timestamp: string;
  metadata?: {
    previousStage?: string;
    newStage?: string;
    duration?: string;
    outcome?: string;
    attachments?: number;
  };
}

interface OpportunityStage {
  id: string;
  name: string;
  status: 'completed' | 'current' | 'pending';
  date?: string;
  icon: any;
  color: string;
}

interface Product {
  name: string;
  quantity: number;
  unitPrice: number;
  total: number; currency?: string;
}

const getOpportunityStages = (opportunity: Opportunity): OpportunityStage[] => {
  const stageOrder = ['prospecting', 'qualification', 'proposal', 'negotiation', 'closed_won', 'closed_lost'];
  const currentIndex = stageOrder.indexOf(opportunity.stage);

  const stages: OpportunityStage[] = [
    { id: 'prospecting', name: 'Prospecting', status: currentIndex > 0 ? 'completed' : currentIndex === 0 ? 'current' : 'pending', date: currentIndex >= 0 ? opportunity.createdAt : undefined, icon: Circle, color: 'blue' },
    { id: 'qualification', name: 'Qualification', status: currentIndex > 1 ? 'completed' : currentIndex === 1 ? 'current' : 'pending', icon: CheckCircle, color: 'purple' },
    { id: 'proposal', name: 'Proposal', status: currentIndex > 2 ? 'completed' : currentIndex === 2 ? 'current' : 'pending', icon: FileText, color: 'yellow' },
    { id: 'negotiation', name: 'Negotiation', status: currentIndex > 3 ? 'completed' : currentIndex === 3 ? 'current' : 'pending', date: currentIndex >= 3 ? undefined : undefined, icon: MessageSquare, color: 'orange' },
    { id: 'closed_won', name: 'Closed Won', status: currentIndex === 4 ? 'current' : currentIndex > 4 ? 'completed' : 'pending', icon: TrendingUp, color: 'emerald' },
    { id: 'closed_lost', name: 'Closed Lost', status: currentIndex === 5 ? 'current' : 'pending', icon: AlertCircle, color: 'red' }
  ];

  // Remove closed_lost from normal flow if opportunity is not lost
  return opportunity.stage === 'closed_lost' ? stages : stages.filter(s => s.id !== 'closed_lost');
};

const activityIcons = {
  call: PhoneCall,
  email: Mail,
  meeting: Calendar,
  note: FileText,
  stage_change: Activity,
  task: CheckCircle,
  proposal: FileText,
  video_call: Video
};

const activityColors = {
  call: 'bg-blue-100 text-blue-600 border-blue-200',
  email: 'bg-purple-100 text-purple-600 border-purple-200',
  meeting: 'bg-green-100 text-green-600 border-green-200',
  note: 'bg-yellow-100 text-yellow-600 border-yellow-200',
  stage_change: 'bg-orange-100 text-orange-600 border-orange-200',
  task: 'bg-emerald-100 text-emerald-600 border-emerald-200',
  proposal: 'bg-indigo-100 text-indigo-600 border-indigo-200',
  video_call: 'bg-pink-100 text-pink-600 border-pink-200'
};

const stageColors = {
  prospecting: 'bg-blue-100 text-blue-700',
  qualification: 'bg-purple-100 text-purple-700',
  proposal: 'bg-yellow-100 text-yellow-700',
  negotiation: 'bg-orange-100 text-orange-700',
  closed_won: 'bg-emerald-100 text-emerald-700',
  closed_lost: 'bg-red-100 text-red-700',
};

const stageLabels = {
  prospecting: 'Prospecting',
  qualification: 'Qualification',
  proposal: 'Proposal',
  negotiation: 'Negotiation',
  closed_won: 'Closed Won',
  closed_lost: 'Closed Lost',
};

export default function ViewOpportunityPage() {
  const router = useRouter();
  const params = useParams();
  const opportunityId = params.id as string;
  const { addToast } = useToast();

  const [opportunity, setOpportunity] = useState<Opportunity | null>(null);
  const [activities, setActivities] = useState<OpportunityActivity[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    if (!opportunityId) return;
    let cancelled = false;
    const load = async () => {
      setIsLoading(true);
      setLoadError(null);
      try {
        // (a) primary entity
        const raw: any = await crmService.opportunities.getById(opportunityId);
        if (!cancelled && raw && typeof raw === 'object') {
          setOpportunity({
            id: raw.id ?? opportunityId,
            name: raw.name ?? '',
            account: raw.customerName ?? raw.account ?? '',
            contact: raw.contactName ?? '',
            stage: (raw.stage ?? 'prospecting') as Opportunity['stage'],
            amount: Number(raw.amount ?? 0),
            probability: Number(raw.probability ?? 0),
            expectedCloseDate: (raw.expectedCloseDate ?? '')?.toString().slice(0, 10),
            owner: raw.ownerName ?? '',
            createdAt: (raw.createdAt ?? '')?.toString().slice(0, 10),
            type: raw.type ?? '',
            leadSource: raw.leadSource ?? '',
            description: raw.description ?? '',
            requirements: [
              ['Next Step', raw.nextStep],
              ['Product Interest', (raw.productInterest ?? []).join(', ')],
              ['Win Reason', raw.winReason],
              ['Loss Reason', raw.lossReason],
              ['Competitors', raw.competitor || raw.competitors],
              ['Customer Requirements', raw.customerRequirements],
              ['Pain Points', raw.painPoints],
              ['Decision Criteria', raw.decisionCriteria],
              ['Timeline', raw.timeline],
              ['Internal Notes', raw.internalNotes],
            ].filter((row): row is [string, string] => Boolean(row[1])), currency: raw.currency,
          });
          // Products are carried on the opportunity record itself.
          if (Array.isArray(raw.products)) {
            setProducts(
              (raw.products ?? []).map((p: any) => ({
                name: p.name ?? p.productName ?? 'Item',
                quantity: Number(p.quantity ?? 1),
                unitPrice: Number(p.unitPrice ?? p.price ?? 0),
                total: Number(p.total ?? (p.quantity ?? 1) * (p.unitPrice ?? p.price ?? 0)), currency: p.currency ?? raw.currency,
              })),
            );
          }
        }

        // (b) related activity timeline
        const activitiesRaw = await crmService.opportunities
          .getActivities(opportunityId)
          .catch(() => []);
        if (!cancelled) {
          setActivities(
            (activitiesRaw as any[]).map((a, i) => ({
              id: a.id ?? String(i),
              opportunityId,
              type:
                ['call', 'email', 'meeting', 'note', 'task'].includes(a.type)
                  ? a.type
                  : 'note',
              title: a.subject ?? a.title ?? 'Activity',
              description: a.description ?? a.notes ?? '',
              performedBy: a.assignedTo ?? 'System',
              timestamp: (a.completedAt ?? a.scheduledAt ?? a.createdAt ?? '').toString().slice(0, 16).replace('T', ' '),
              metadata: a.outcome ? { outcome: a.outcome } : undefined,
            })),
          );
        }
      } catch (err) {
        if (!cancelled) {
          setLoadError(err instanceof Error ? err.message : 'Failed to load opportunity');
        }
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    };
    load();
    return () => {
      cancelled = true;
    };
  }, [opportunityId, reloadKey]);

  const [activeTab, setActiveTab] = useState<'overview' | 'activity' | 'products'>('overview');

  // Activities are crm_activity_records linked to this opportunity.
  const activity = useRecordActivity(
    opportunity
      ? { relatedType: 'opportunity', relatedId: opportunity.id, relatedTo: opportunity.name, contactName: opportunity.contact || null }
      : null,
    (kind) => {
      addToast({ title: 'Activity saved', message: `${kind} logged on ${opportunity?.name ?? ''}`, variant: 'success' });
      setReloadKey((k) => k + 1);
    },
  );

  const [stageDraft, setStageDraft] = useState<Opportunity['stage'] | null>(null);
  const [closing, setClosing] = useState<'closed_won' | 'closed_lost' | null>(null);
  const [stageBusy, setStageBusy] = useState(false);
  const [stageError, setStageError] = useState<string | null>(null);
  const handleUpdateStage = () => {
    setStageError(null);
    setStageDraft(opportunity?.stage ?? 'prospecting');
  };
  const saveStage = async () => {
    if (!opportunity || !stageDraft) return;
    if (stageDraft === 'closed_won' || stageDraft === 'closed_lost') {
      setClosing(stageDraft);
      setStageDraft(null);
      return;
    }
    setStageBusy(true);
    setStageError(null);
    try {
      await crmService.opportunities.update(opportunity.id, { stage: stageDraft } as any);
      setStageDraft(null);
      setReloadKey((k) => k + 1);
      addToast({ title: 'Stage updated', message: stageLabels[stageDraft], variant: 'success' });
    } catch (e) {
      setStageError(e instanceof Error ? e.message : 'Could not update the stage');
    } finally {
      setStageBusy(false);
    }
  };

  const handleSendProposal = () => router.push('/crm/proposals/create');
  const handleLogCall = () => activity.open('call');
  const handleSendEmail = () => activity.open('email', { direction: 'sent' });
  const handleScheduleMeeting = () => activity.open('meeting');
  const handleAddNote = () => activity.open('note');

  const tabs = [
    { id: 'overview', name: 'Overview', icon: Target },
    { id: 'activity', name: 'Activity Timeline', icon: Activity },
    { id: 'products', name: 'Products & Details', icon: Package },
  ];

  if (!opportunity) {
    return (
      <div className="w-full min-h-screen bg-gray-50 px-3 py-2">
        <button
          onClick={() => router.push('/crm/opportunities')}
          className="flex items-center space-x-2 text-gray-600 hover:text-gray-900 mb-3"
        >
          <ArrowLeft className="h-4 w-4" />
          <span className="font-medium">Back to Opportunities</span>
        </button>
        {isLoading ? (
          <div className="rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-sm text-blue-700">
            Loading opportunity…
          </div>
        ) : (
          <div className="flex items-center justify-between rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
            <span className="flex items-center space-x-2">
              <AlertCircle className="h-4 w-4" />
              <span>{loadError || 'Opportunity not found.'}</span>
            </span>
            <Button
              variant="outline"
              size="sm"
              onClick={() => setReloadKey((k) => k + 1)}
              className="text-red-700"
            >
              Retry
            </Button>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="p-3">
      {loadError && (
        <div className="mb-2 flex items-center space-x-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
          <AlertCircle className="h-4 w-4" />
          <span>{loadError}</span>
        </div>
      )}
      {/* Header */}
      <div className="mb-2">
        <button
          onClick={() => router.push('/crm/opportunities')}
          className="flex items-center space-x-2 text-gray-600 hover:text-gray-900 mb-2"
        >
          <ArrowLeft className="h-4 w-4" />
          <span className="font-medium">Back to Opportunities</span>
        </button>

        <div className="bg-white rounded-lg border border-gray-200 p-3">
          {/* Opportunity Header Info */}
          <div className="flex items-start justify-between mb-2">
            <div className="flex items-start space-x-3 flex-1">
              <div className="flex-1">
                <h1 className="text-xl font-semibold text-gray-900">{opportunity.name}</h1>
                <div className="flex items-center space-x-3 mt-2">
                  <div className="flex items-center space-x-2">
                    <Building2 className="h-4 w-4 text-gray-400" />
                    <span className="text-base text-gray-600">{opportunity.account}</span>
                  </div>
                  <span className={`px-1.5 py-0.5 text-xs font-semibold rounded ${stageColors[opportunity.stage]}`}>
                    {stageLabels[opportunity.stage]}
                  </span>
                </div>
                <div className="flex items-center space-x-3 mt-2">
                  <span className="text-xl font-semibold text-gray-900">{currencySign(opportunity.currency)}{(opportunity.amount ?? 0).toLocaleString()}</span>
                  <span className="text-sm text-gray-500">• Owner: {opportunity.owner}</span>
                </div>
              </div>
            </div>

            <div className="flex items-center space-x-2">
              <Button
                onClick={() => router.push(`/crm/opportunities/edit/${opportunityId}`)}
              >
                <Edit />
                <span>Edit</span>
              </Button>
              <Button
                onClick={handleUpdateStage}
              >
                <BarChart3 />
                <span>Update Stage</span>
              </Button>
              <Button
                onClick={handleSendProposal}
              >
                <Send />
                <span>Send Proposal</span>
              </Button>
            </div>
          </div>

          {/* Quick Stats */}
          <div className="grid grid-cols-1 md:grid-cols-4 gap-2 mb-2">
            <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
              <p className="text-xs font-medium text-gray-600 mb-1">Amount</p>
              <p className="text-xl font-semibold text-gray-900">{currencySign(opportunity.currency)}{(opportunity.amount ?? 0).toLocaleString()}</p>
            </div>
            <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
              <p className="text-xs font-medium text-gray-600 mb-1">Probability</p>
              <p className="text-xl font-semibold text-gray-900">{opportunity.probability}%</p>
            </div>
            <div className="bg-white rounded-lg p-3 border border-gray-200">
              <p className="text-xs font-medium text-green-600 mb-1">Expected Close</p>
              <p className="text-base font-semibold text-green-900">{opportunity.expectedCloseDate}</p>
            </div>
            <div className="bg-white rounded-lg p-3 border border-gray-200">
              <p className="text-xs font-medium text-orange-600 mb-1">Stage</p>
              <p className="text-base font-semibold text-orange-900">{stageLabels[opportunity.stage]}</p>
            </div>
          </div>

          {/* Sales Stage Progress Tracker */}
          <div className="bg-white rounded-lg p-3 border border-gray-200">
            <h3 className="text-sm font-semibold text-gray-700 mb-2">Sales Stage Progress</h3>
            <div className="relative">
              <div className="flex items-center justify-between">
                {getOpportunityStages(opportunity).map((stage, index) => {
                  const StageIcon = stage.icon;
                  const isLast = index === getOpportunityStages(opportunity).length - 1;

                  return (
                    <div key={stage.id} className="flex items-center flex-1">
                      <div className="flex flex-col items-center relative z-10">
                        {/* Stage Icon */}
                        <div className={`h-12 w-12 rounded-full flex items-center justify-center border-2 ${
                          stage.status === 'completed'
                            ? 'bg-green-500 border-green-600'
                            : stage.status === 'current'
                            ? 'bg-blue-500 border-blue-600 ring-4 ring-blue-200'
                            : 'bg-gray-200 border-gray-300'
                        }`}>
                          <StageIcon className={`h-6 w-6 ${
                            stage.status === 'completed' || stage.status === 'current'
                              ? 'text-white'
                              : 'text-gray-400'
                          }`} />
                        </div>

                        {/* Stage Name */}
                        <div className="mt-2 text-center">
                          <p className={`text-xs font-semibold ${
                            stage.status === 'current' ? 'text-blue-900' : 'text-gray-700'
                          }`}>
                            {stage.name}
                          </p>
                          {stage.date && (
                            <p className="text-xs text-gray-500 mt-0.5">{stage.date}</p>
                          )}
                        </div>
                      </div>

                      {/* Connector Line */}
                      {!isLast && (
                        <div className={`flex-1 h-1 mx-2 rounded ${
                          stage.status === 'completed' ? 'bg-green-500' : 'bg-gray-300'
                        }`}></div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Tabs */}
      <div className="mb-2">
        <div className="border-b border-gray-200 bg-white rounded-t-lg">
          <nav className="flex space-x-3 px-3">
            {tabs.map((tab) => {
              const TabIcon = tab.icon;
              return (
                <button
                  key={tab.id}
                  onClick={() => setActiveTab(tab.id as any)}
                  className={`flex items-center space-x-2 py-4 px-1 border-b-2 font-medium text-sm transition-colors ${
                    activeTab === tab.id
                      ? 'border-blue-600 text-blue-600'
                      : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
                  }`}
                >
                  <TabIcon className="h-4 w-4" />
                  <span>{tab.name}</span>
                </button>
              );
            })}
          </nav>
        </div>
      </div>

      {/* Tab Content */}
      <div className="bg-white rounded-lg border border-gray-200 p-3">
        {/* Overview Tab */}
        {activeTab === 'overview' && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-2">
            {/* Opportunity Information */}
            <div>
              <h3 className="text-sm font-semibold text-gray-900 mb-2 flex items-center">
                Opportunity Information
              </h3>
              <div className="bg-gray-50 rounded-lg p-3 space-y-2">
                <div>
                  <p className="text-xs font-medium text-gray-500 mb-1">Opportunity Name</p>
                  <p className="text-sm font-semibold text-gray-900">{opportunity.name}</p>
                </div>
                <div>
                  <p className="text-xs font-medium text-gray-500 mb-1">Type</p>
                  <p className="text-sm text-gray-900">{opportunity.type}</p>
                </div>
                <div>
                  <p className="text-xs font-medium text-gray-500 mb-1">Lead Source</p>
                  <p className="text-sm text-gray-900">{opportunity.leadSource}</p>
                </div>
                <div>
                  <p className="text-xs font-medium text-gray-500 mb-1">Description</p>
                  <p className="text-sm text-gray-900">{opportunity.description}</p>
                </div>
                {opportunity.requirements.map(([label, text]) => (
                  <div key={label}>
                    <p className="text-xs font-medium text-gray-500 mb-1 capitalize">{label}</p>
                    <p className="text-sm text-gray-900 whitespace-pre-line">{text}</p>
                  </div>
                ))}
              </div>
            </div>

            {/* Account Information */}
            <div>
              <h3 className="text-sm font-semibold text-gray-900 mb-2 flex items-center">
                Account Information
              </h3>
              <div className="bg-gray-50 rounded-lg p-3 space-y-2">
                <div>
                  <p className="text-xs font-medium text-gray-500 mb-1">Account Name</p>
                  <p className="text-sm font-semibold text-gray-900">{opportunity.account}</p>
                </div>
                <div>
                  <p className="text-xs font-medium text-gray-500 mb-1">Primary Contact</p>
                  <p className="text-sm text-gray-900">{opportunity.contact}</p>
                </div>
              </div>
            </div>

            {/* Key Metrics */}
            <div className="lg:col-span-2">
              <h3 className="text-sm font-semibold text-gray-900 mb-2 flex items-center">
                Key Metrics
              </h3>
              <div className="grid grid-cols-1 md:grid-cols-4 gap-2">
                <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
                  <div className="flex items-center space-x-2 mb-2">
                    <Banknote className="h-4 w-4 text-gray-400" />
                    <p className="text-xs font-medium text-gray-600">Deal Value</p>
                  </div>
                  <p className="text-xl font-semibold text-gray-900">{currencySign(opportunity.currency)}{(opportunity.amount ?? 0).toLocaleString()}</p>
                </div>
                <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
                  <div className="flex items-center space-x-2 mb-2">
                    <TrendingUp className="h-4 w-4 text-gray-400" />
                    <p className="text-xs font-medium text-gray-600">Win Probability</p>
                  </div>
                  <p className="text-xl font-semibold text-gray-900">{opportunity.probability}%</p>
                </div>
                <div className="bg-white rounded-lg p-3 border border-gray-200">
                  <div className="flex items-center space-x-2 mb-2">
                    <Calendar className="h-4 w-4 text-green-600" />
                    <p className="text-xs font-medium text-green-600">Expected Close</p>
                  </div>
                  <p className="text-base font-semibold text-green-900">{opportunity.expectedCloseDate}</p>
                </div>
                <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
                  <div className="flex items-center space-x-2 mb-2">
                    <Clock className="h-4 w-4 text-gray-400" />
                    <p className="text-xs font-medium text-gray-600">Age (Days)</p>
                  </div>
                  <p className="text-xl font-semibold text-gray-900">
                    {Math.floor((new Date().getTime() - new Date(opportunity.createdAt).getTime()) / (1000 * 60 * 60 * 24))}
                  </p>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Activity Timeline Tab */}
        {activeTab === 'activity' && (
          <div>
            <div className="flex items-center justify-between mb-2">
              <h3 className="text-sm font-semibold text-gray-900">Activity Timeline</h3>
              <div className="flex flex-wrap gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={handleLogCall}
                >
                  <PhoneCall />
                  <span>Log Call</span>
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={handleSendEmail}
                >
                  <Mail />
                  <span>Send Email</span>
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={handleScheduleMeeting}
                >
                  <Calendar />
                  <span>Schedule Meeting</span>
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={handleAddNote}
                >
                  <FileText />
                  <span>Add Note</span>
                </Button>
              </div>
            </div>

            {/* Activities List */}
            <div className="space-y-2">
              {activities.filter(a => a.opportunityId === opportunityId).length === 0 && (
                <div className="py-6 text-center text-sm text-gray-500">No activity recorded yet.</div>
              )}
              {activities
                .filter(activity => activity.opportunityId === opportunityId)
                .map((activity, index) => {
                  const ActivityIcon = lookup(activityIcons, activity.type);
                  const isLast = index === activities.filter(a => a.opportunityId === opportunityId).length - 1;

                  return (
                    <div key={activity.id} className="relative">
                      {/* Timeline connector */}
                      {!isLast && (
                        <div className="absolute left-5 top-12 bottom-0 w-0.5 bg-gray-300"></div>
                      )}

                      <div className="flex items-start space-x-3">
                        {/* Activity Icon */}
                        <div className="flex-shrink-0 text-gray-400">
                          <ActivityIcon className="h-4 w-4" />
                        </div>

                        {/* Activity Content */}
                        <div className="flex-1 bg-gray-50 rounded-lg p-3 border border-gray-200">
                          <div className="flex items-start justify-between mb-2">
                            <div>
                              <h4 className="text-sm font-semibold text-gray-900">{activity.title}</h4>
                              <p className="text-sm text-gray-500 mt-1">
                                by {activity.performedBy} • {activity.timestamp}
                              </p>
                            </div>
                            {activity.metadata?.outcome && (
                              <span className={`text-xs font-semibold px-2 py-1 rounded ${
                                activity.metadata.outcome === 'Positive'
                                  ? 'bg-green-100 text-green-700'
                                  : 'bg-gray-100 text-gray-700'
                              }`}>
                                {activity.metadata.outcome}
                              </span>
                            )}
                          </div>

                          <p className="text-sm text-gray-700 mb-2">{activity.description}</p>

                          {/* Activity Metadata */}
                          {activity.metadata && (
                            <div className="flex flex-wrap gap-2 text-xs text-gray-600">
                              {activity.metadata.duration && (
                                <div className="flex items-center space-x-1">
                                  <Clock className="h-4 w-4" />
                                  <span>{activity.metadata.duration}</span>
                                </div>
                              )}
                              {activity.metadata.attachments && (
                                <div className="flex items-center space-x-1">
                                  <FileText className="h-4 w-4" />
                                  <span>{activity.metadata.attachments} attachments</span>
                                </div>
                              )}
                              {activity.metadata.previousStage && activity.metadata.newStage && (
                                <div className="flex items-center space-x-1">
                                  <ArrowRight className="h-4 w-4" />
                                  <span className="capitalize">{activity.metadata.previousStage}</span>
                                  <ArrowRight className="h-4 w-4" />
                                  <span className="capitalize font-semibold">{activity.metadata.newStage}</span>
                                </div>
                              )}
                            </div>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
            </div>
          </div>
        )}

        {/* Products & Details Tab */}
        {activeTab === 'products' && (
          <div className="space-y-2">
            {/* Products List */}
            <div>
              <h3 className="text-sm font-semibold text-gray-900 mb-2 flex items-center">
                Products & Services
              </h3>
              <div className="bg-white border border-gray-200 rounded-lg overflow-hidden">
                <DataGrid>
                  <thead>
                    <tr>
                      <th>Product/Service</th>
                      <th className="text-right">Quantity</th>
                      <th className="text-right">Unit Price</th>
                      <th className="text-right">Total</th>
                    </tr>
                  </thead>
                  <tbody>
                    {products.map((product, index) => (
                      <tr key={index}>
                        <td className="font-medium text-gray-900">{product.name}</td>
                        <td className="text-gray-900 text-right">{product.quantity}</td>
                        <td className="text-gray-900 text-right">{currencySign(product.currency)}{(product.unitPrice ?? 0).toLocaleString()}</td>
                        <td className="font-semibold text-gray-900 text-right">{currencySign(product.currency)}{(product.total ?? 0).toLocaleString()}</td>
                      </tr>
                    ))}
                    {products.length === 0 && (
                      <tr>
                        <td colSpan={4} className="text-center text-gray-500">
                          No products on this opportunity.
                        </td>
                      </tr>
                    )}
                    {products.length > 0 && (
                      <tr className="bg-blue-50">
                        <td colSpan={3} className="font-semibold text-gray-900 text-right">Grand Total</td>
                        <td className="text-base font-semibold text-gray-900 text-right">
                          {currencySign(sharedCurrency(products))}{products.reduce((sum, p) => sum + (Number(p.total) || 0), 0).toLocaleString()}
                        </td>
                      </tr>
                    )}
                  </tbody>
                </DataGrid>
              </div>
            </div>
          </div>
        )}
      </div>
      {activity.dialog}
      {stageDraft && (
        <Shell
          title="Update stage"
          subtitle={opportunity?.name}
          onClose={() => setStageDraft(null)}
          onSubmit={saveStage}
          submitLabel="Save stage"
          busy={stageBusy}
          error={stageError}
        >
          <select
            value={stageDraft}
            onChange={(e) => setStageDraft(e.target.value as Opportunity['stage'])}
            className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
          >
            {(Object.keys(stageLabels) as Array<keyof typeof stageLabels>).map((k) => (
              <option key={k} value={k}>{stageLabels[k]}</option>
            ))}
          </select>
        </Shell>
      )}
      {closing && (
        <CloseDealDialog
          dealName={opportunity.name}
          won={closing === 'closed_won'}
          onCancel={() => setClosing(null)}
          onConfirm={async (result) => {
            await crmService.opportunities.update(opportunity.id, { stage: closing, ...result } as any);
            addToast({ title: 'Stage updated', message: stageLabels[closing], variant: 'success' });
            setClosing(null);
            setReloadKey((k) => k + 1);
          }}
        />
      )}
    </div>
  );
}
