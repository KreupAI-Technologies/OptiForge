'use client';

import { dateTimeText, dateText } from '@/lib/date-text';
import { Button } from '@/components/ui/button';
import { useState, useEffect } from 'react';
import { stageState } from '@/lib/stage-progress';
import { useRouter, useParams } from 'next/navigation';
import {
  ArrowLeft,
  Edit,
  Mail,
  Phone,
  User,
  Calendar,
  TrendingUp,
  Clock,
  CheckCircle,
  MessageSquare,
  FileText,
  PhoneCall,
  Video,
  Activity,
  ArrowRight,
  Circle,
} from 'lucide-react';
import { useToast } from '@/components/ui';
import { crmService } from '@/services/crm.service';
import { useRecordActivity, useLinkedActivities, openMailTo } from '@/components/crm/use-record-activity';
import { lookup } from '@/lib/lookup';
import { currencySign } from '@/lib/currency';

interface Lead {
  currency?: string;
  id: string;
  name: string;
  company: string;
  email: string;
  phone: string;
  status: 'new' | 'contacted' | 'qualified' | 'proposal' | 'negotiation' | 'won' | 'lost';
  source: string;
  value: number;
  probability?: number | null;
  assignedTo: string;
  createdAt: string;
  lastContact: string;
  title?: string;
  industry?: string;
  productInterest?: string[];
}

interface LeadActivity {
  id: string;
  leadId: string;
  type: 'call' | 'email' | 'meeting' | 'note' | 'status_change' | 'task' | 'proposal' | 'video_call';
  title: string;
  description: string;
  performedBy: string;
  timestamp: string;
  metadata?: {
    previousStatus?: string;
    newStatus?: string;
    duration?: string;
    outcome?: string;
    attachments?: number;
  };
}

interface LeadStage {
  id: string;
  name: string;
  status: 'completed' | 'current' | 'pending';
  date?: string;
  icon: any;
  color: string;
}

const emptyLead: Lead = {
  id: '',
  name: '',
  company: '',
  email: '',
  phone: '',
  status: 'new',
  source: '',
  value: 0,
  assignedTo: '',
  createdAt: '',
  lastContact: '',
};

const STAGE_META = [
  { id: 'new', name: 'New Lead', icon: Circle, color: 'blue' },
  { id: 'contacted', name: 'Contacted', icon: PhoneCall, color: 'purple' },
  { id: 'qualified', name: 'Qualified', icon: CheckCircle, color: 'green' },
  { id: 'proposal', name: 'Proposal Sent', icon: FileText, color: 'yellow' },
  { id: 'negotiation', name: 'Negotiation', icon: MessageSquare, color: 'orange' },
  { id: 'won', name: 'Won', icon: TrendingUp, color: 'emerald' },
];

/** Pipeline position from the lead's status; only the creation date is recorded per stage. */
const getLeadStages = (lead: Lead): LeadStage[] =>
  STAGE_META.map((m) => ({
    ...m,
    status: stageState(STAGE_META.map((x) => x.id), lead.status, m.id),
    date: m.id === 'new' && lead.createdAt ? String(lead.createdAt).slice(0, 10) : undefined,
  }));

const activityIcons = {
  call: PhoneCall,
  email: Mail,
  meeting: Calendar,
  note: FileText,
  status_change: Activity,
  task: CheckCircle,
  proposal: FileText,
  video_call: Video
};

const activityColors = {
  call: 'bg-blue-100 text-blue-600 border-blue-200',
  email: 'bg-purple-100 text-purple-600 border-purple-200',
  meeting: 'bg-green-100 text-green-600 border-green-200',
  note: 'bg-yellow-100 text-yellow-600 border-yellow-200',
  status_change: 'bg-orange-100 text-orange-600 border-orange-200',
  task: 'bg-emerald-100 text-emerald-600 border-emerald-200',
  proposal: 'bg-indigo-100 text-indigo-600 border-indigo-200',
  video_call: 'bg-pink-100 text-pink-600 border-pink-200'
};

const statusColors = {
  new: 'bg-blue-100 text-blue-700',
  contacted: 'bg-purple-100 text-purple-700',
  qualified: 'bg-green-100 text-green-700',
  proposal: 'bg-yellow-100 text-yellow-700',
  negotiation: 'bg-orange-100 text-orange-700',
  won: 'bg-emerald-100 text-emerald-700',
  lost: 'bg-red-100 text-red-700',
};

const leadStatuses = ['new', 'contacted', 'qualified', 'proposal', 'negotiation', 'won', 'lost'] as const;

export default function ViewLeadPage() {
  const router = useRouter();
  const params = useParams();
  const leadId = params?.id as string;
  const { addToast } = useToast();

  const [lead, setLead] = useState<Lead>(emptyLead);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [activeTab, setActiveTab] = useState<'overview' | 'activity' | 'details'>('overview');

  useEffect(() => {
    if (!leadId) return;
    let cancelled = false;
    (async () => {
      setIsLoading(true);
      setLoadError(null);
      try {
        const data = await crmService.leads.getById(leadId);
        if (!cancelled && data) {
          const rawStatus = String(data.status ?? '').toLowerCase();
          const status = (leadStatuses as readonly string[]).includes(rawStatus)
            ? (rawStatus as Lead['status'])
            : 'new';
          const firstName = data.firstName ?? '';
          const lastName = data.lastName ?? '';
          const composedName = `${firstName} ${lastName}`.trim();
          setLead({
            id: String(data.id ?? leadId),
            name: data.name ?? composedName ?? '',
            company: data.company ?? data.companyName ?? data.customerName ?? '',
            email: data.email ?? '',
            phone: data.phone ?? data.mobile ?? '',
            status,
            source: data.source ?? data.leadSource ?? '',
            value: Number(data.value ?? data.estimatedValue ?? data.dealValue ?? 0) || 0,
            probability: data.probability ?? null,
            assignedTo: data.assignedTo ?? data.owner ?? data.assignedToName ?? '',
            createdAt: data.createdAt ?? data.createdDate ?? '',
            lastContact: data.lastContact ?? data.lastContactDate ?? data.updatedAt ?? '', currency: data.currency,
            title: data.title ?? '',
            industry: data.industry ?? '',
            productInterest: [data.productInterest, data.customProducts].flat().filter((x: unknown): x is string => typeof x === 'string' && !!x),
          });
        }
      } catch (e) {
        if (!cancelled) setLoadError(e instanceof Error ? e.message : 'Failed to load');
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [leadId]);

  // Activities are crm_activity_records linked to this lead.
  const [reloadKey, setReloadKey] = useState(0);
  const linked = useLinkedActivities('lead', leadId, reloadKey);
  const activities: LeadActivity[] = linked.map((r) => ({
    id: r.id,
    leadId,
    type: (['call', 'email', 'meeting', 'note', 'task'].includes(r.type) ? r.type : 'note') as LeadActivity['type'],
    title: r.subject,
    description: r.description ?? '',
    performedBy: r.assignedTo || '—',
    timestamp: new Date(r.scheduledAt ?? r.createdAt).toLocaleString('en-GB', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }),
    metadata: {
      outcome: r.outcome ?? undefined,
      duration: r.durationMinutes ? `${r.durationMinutes} min` : undefined,
    },
  }));
  const activity = useRecordActivity(
    lead.id ? { relatedType: 'lead', relatedId: lead.id, relatedTo: lead.name || lead.company, contactName: lead.name || null } : null,
    (kind) => {
      addToast({ title: 'Activity saved', message: `${kind} logged on ${lead.name}`, variant: 'success' });
      setReloadKey((k) => k + 1);
    },
  );

  const handleSendEmail = () => {
    openMailTo(lead.email);
    activity.open('email', { direction: 'sent' });
  };

  const [converting, setConverting] = useState(false);
  const handleConvert = async () => {
    setConverting(true);
    try {
      const { opportunity } = await crmService.leads.convertToOpportunity(leadId);
      addToast({ title: 'Lead converted', message: `Opportunity ${opportunity.name} created`, variant: 'success' });
      router.push(`/crm/opportunities/view/${opportunity.id}`);
    } catch (e) {
      addToast({ title: 'Could not convert', message: e instanceof Error ? e.message : 'Conversion failed', variant: 'error' });
    } finally {
      setConverting(false);
    }
  };

  const handleLogCall = () => activity.open('call');
  const handleScheduleMeeting = () => activity.open('meeting');
  const handleAddNote = () => activity.open('note');

  const tabs = [
    { id: 'overview', name: 'Overview', icon: User },
    { id: 'activity', name: 'Activity Timeline', icon: Activity },
    { id: 'details', name: 'Full Details', icon: FileText },
  ];

  return (
    <div className="p-3">
      {isLoading && (
        <div className="mb-2 flex items-center gap-2 rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-sm text-blue-700">
          <div className="h-4 w-4 animate-spin rounded-full border-2 border-blue-300 border-t-blue-600" />
          Loading…
        </div>
      )}
      {loadError && !isLoading && (
        <div className="mb-2 flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
          {loadError}
        </div>
      )}
      {/* Header */}
      <div className="mb-2">
        <button
          onClick={() => router.push('/crm/leads')}
          className="flex items-center space-x-2 text-gray-600 hover:text-gray-900 mb-2"
        >
          <ArrowLeft className="h-4 w-4" />
          <span className="font-medium">Back to Leads</span>
        </button>

        <div className="bg-white rounded-lg border border-gray-200 p-3">
          {/* Lead Header Info */}
          <div className="flex items-start justify-between mb-2">
            <div className="flex items-start space-x-3">
              <div>
                <h1 className="text-xl font-semibold text-gray-900">{lead.name}</h1>
                <p className="text-base text-gray-600 mt-1">{lead.company}</p>
                <div className="flex items-center space-x-3 mt-2">
                  <span className={`px-1.5 py-0.5 text-xs font-semibold rounded ${statusColors[lead.status]}`}>
                    {(lead.status ?? '').charAt(0).toUpperCase() + (lead.status ?? '').slice(1)}
                  </span>
                  <span className="text-sm text-gray-500">Assigned to: {lead.assignedTo}</span>
                </div>
              </div>
            </div>

            <div className="flex items-center space-x-2">
              <Button
                onClick={() => router.push(`/crm/leads/edit/${leadId}`)}
              >
                <Edit />
                <span>Edit</span>
              </Button>
              <Button
                onClick={handleSendEmail}
              >
                <Mail />
                <span>Email</span>
              </Button>
              <Button
                onClick={handleConvert}
                disabled={converting || lead.status === 'lost'}
              >
                <ArrowRight />
                <span>{converting ? 'Converting…' : 'Convert to Opportunity'}</span>
              </Button>
            </div>
          </div>

          {/* Quick Stats */}
          <div className="grid grid-cols-1 md:grid-cols-4 gap-2 mb-2">
            <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
              <p className="text-xs font-medium text-gray-600 mb-1">Deal Value</p>
              <p className="text-xl font-semibold text-gray-900">{currencySign(lead.currency)}{(lead.value ?? 0).toLocaleString()}</p>
            </div>
            <div className="bg-white rounded-lg p-3 border border-gray-200">
              <p className="text-xs font-medium text-purple-600 mb-1">Source</p>
              <p className="text-base font-semibold text-purple-900">{lead.source}</p>
            </div>
            <div className="bg-white rounded-lg p-3 border border-gray-200">
              <p className="text-xs font-medium text-green-600 mb-1">Last Contact</p>
              <p className="text-base font-semibold text-green-900">{dateText(lead.lastContact)}</p>
            </div>
            <div className="bg-white rounded-lg p-3 border border-gray-200">
              <p className="text-xs font-medium text-orange-600 mb-1">Activities</p>
              <p className="text-base font-semibold text-orange-900">{activities.filter(a => a.leadId === leadId).length} Total</p>
            </div>
          </div>

          {/* Progress Tracker */}
          <div className="bg-white rounded-lg p-3 border border-gray-200">
            <h3 className="text-sm font-semibold text-gray-700 mb-2">Lead Progress</h3>
            <div className="relative">
              <div className="flex items-center justify-between">
                {getLeadStages(lead).map((stage, index) => {
                  const StageIcon = stage.icon;
                  const isLast = index === getLeadStages(lead).length - 1;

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
            {/* Contact Information */}
            <div>
              <h3 className="text-sm font-semibold text-gray-900 mb-2 flex items-center">
                Contact Information
              </h3>
              <div className="bg-gray-50 rounded-lg p-3 space-y-2">
                <div className="flex items-start space-x-3">
                  <Mail className="h-4 w-4 text-gray-400 mt-0.5" />
                  <div className="flex-1">
                    <p className="text-xs font-medium text-gray-500">Email</p>
                    <a href={`mailto:${lead.email}`} className="text-sm text-blue-600 hover:underline break-all">{lead.email}</a>
                  </div>
                </div>
                <div className="flex items-start space-x-3">
                  <Phone className="h-4 w-4 text-gray-400 mt-0.5" />
                  <div className="flex-1">
                    <p className="text-xs font-medium text-gray-500">Phone</p>
                    <a href={`tel:${lead.phone}`} className="text-sm text-blue-600 hover:underline">{lead.phone}</a>
                  </div>
                </div>
              </div>
            </div>

            {/* Company Information */}
            <div>
              <h3 className="text-sm font-semibold text-gray-900 mb-2 flex items-center">
                Company Information
              </h3>
              <div className="bg-gray-50 rounded-lg p-3 space-y-2">
                <div>
                  <p className="text-xs font-medium text-gray-500 mb-1">Company Name</p>
                  <p className="text-sm font-semibold text-gray-900">{lead.company}</p>
                </div>
                <div>
                  <p className="text-xs font-medium text-gray-500 mb-1">Industry</p>
                  <p className="text-sm text-gray-900">{lead.industry || 'Not set'}</p>
                </div>
              </div>
            </div>

            {/* Lead Details */}
            <div>
              <h3 className="text-sm font-semibold text-gray-900 mb-2 flex items-center">
                Lead Details
              </h3>
              <div className="bg-gray-50 rounded-lg p-3 space-y-2">
                <div>
                  <p className="text-xs font-medium text-gray-500 mb-1">Lead Source</p>
                  <p className="text-sm font-semibold text-gray-900">{lead.source}</p>
                </div>
                <div>
                  <p className="text-xs font-medium text-gray-500 mb-1">Assigned To</p>
                  <p className="text-sm font-semibold text-gray-900">{lead.assignedTo}</p>
                </div>
              </div>
            </div>

            {/* Key Dates */}
            <div>
              <h3 className="text-sm font-semibold text-gray-900 mb-2 flex items-center">
                Key Dates
              </h3>
              <div className="bg-gray-50 rounded-lg p-3 space-y-2">
                <div>
                  <p className="text-xs font-medium text-gray-500 mb-1">Created</p>
                  <p className="text-sm font-semibold text-gray-900">{dateText(lead.createdAt)}</p>
                </div>
                <div>
                  <p className="text-xs font-medium text-gray-500 mb-1">Last Contact</p>
                  <p className="text-sm font-semibold text-gray-900">{dateText(lead.lastContact)}</p>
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
            {activities.filter(a => a.leadId === leadId).length === 0 && (
              <div className="text-center py-6 bg-gray-50 rounded-lg border border-gray-200">
                <Activity className="h-5 w-5 text-gray-400 mx-auto mb-3" />
                <p className="text-gray-600">No activity recorded for this lead yet.</p>
              </div>
            )}
            <div className="space-y-2">
              {activities
                .filter(activity => activity.leadId === leadId)
                .map((activity, index) => {
                  const ActivityIcon = lookup(activityIcons, activity.type);
                  const isLast = index === activities.filter(a => a.leadId === leadId).length - 1;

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
                                by {activity.performedBy} • {dateTimeText(activity.timestamp)}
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
                              {activity.metadata.previousStatus && activity.metadata.newStatus && (
                                <div className="flex items-center space-x-1">
                                  <ArrowRight className="h-4 w-4" />
                                  <span className="capitalize">{activity.metadata.previousStatus}</span>
                                  <ArrowRight className="h-4 w-4" />
                                  <span className="capitalize font-semibold">{activity.metadata.newStatus}</span>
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

        {/* Full Details Tab */}
        {activeTab === 'details' && (
          <div className="space-y-2">
            {/* All detailed sections */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
              <div>
                <h3 className="text-sm font-semibold text-gray-900 mb-2">Basic Information</h3>
                <div className="bg-gray-50 rounded-lg p-3 space-y-2">
                  <div>
                    <p className="text-xs font-medium text-gray-500 mb-1">Full Name</p>
                    <p className="text-sm font-semibold text-gray-900">{lead.name}</p>
                  </div>
                  <div>
                    <p className="text-xs font-medium text-gray-500 mb-1">Job Title</p>
                    <p className="text-sm text-gray-900">{lead.title || 'Not set'}</p>
                  </div>
                </div>
              </div>

              <div>
                <h3 className="text-sm font-semibold text-gray-900 mb-2">Opportunity Details</h3>
                <div className="bg-gray-50 rounded-lg p-3 space-y-2">
                  <div>
                    <p className="text-xs font-medium text-gray-500 mb-1">Estimated Value</p>
                    <p className="text-base font-semibold text-blue-900">{currencySign(lead.currency)}{(lead.value ?? 0).toLocaleString()}</p>
                  </div>
                  <div>
                    <p className="text-xs font-medium text-gray-500 mb-1">Win Probability</p>
                    <p className="text-sm text-gray-900">{lead.probability != null ? `${Number(lead.probability)}%` : 'Not set'}</p>
                  </div>
                </div>
              </div>

              <div className="md:col-span-2">
                <h3 className="text-sm font-semibold text-gray-900 mb-2">Product Interest</h3>
                <div className="bg-gray-50 rounded-lg p-3">
                  <div className="flex flex-wrap gap-2">
                    {(lead.productInterest ?? []).length === 0 && <span className="text-sm text-gray-500">Not set</span>}
                    {(lead.productInterest ?? []).map((product) => (
                      <span key={product} className="px-1.5 py-0.5 bg-blue-100 text-blue-700 rounded text-xs font-medium">{product}</span>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
      {activity.dialog}
    </div>
  );
}
