'use client';

import { Button } from '@/components/ui/button';
import { dateText, percentText } from '@/lib/date-text';
import { useState, useEffect } from 'react';
import { Mail, Users, TrendingUp, Target, Search, Calendar, BarChart3, Play, Pause, Eye, Edit, Copy, Trash2, ArrowRight, AlertCircle } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ConfirmDialog } from '@/components/ui';
import { crmService } from '@/services/crm.service';
import { compactMoney, sharedCurrency } from '@/lib/currency';
import { ListSelect } from '@/components/ui/ListSelect';

interface Campaign {
  id: string;
  name: string;
  type: 'email' | 'social' | 'webinar' | 'content' | 'event';
  status: 'draft' | 'scheduled' | 'active' | 'paused' | 'completed' | 'cancelled';
  startDate: string;
  endDate?: string;
  budget: number;
  spent: number;
  leads: number;
  sent: number;
  delivered: number;
  opened: number;
  clicked: number;
  converted: number;
  revenue: number;
  owner: string; currency?: string;
}

export default function CampaignsPage() {
  const router = useRouter();
  const [campaigns, setCampaigns] = useState<Campaign[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [actionError, setActionError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      setIsLoading(true);
      setLoadError(null);
      try {
        // Backend (NestJS CrmCampaign) uses different field names than the page's
        // Campaign model; map defensively and coerce numeric metrics.
        const raw = (await crmService.campaigns.getAll()) as any[];
        const mapped: Campaign[] = (raw || []).map((c) => ({
          id: String(c.id),
          name: c.name ?? '',
          type: (c.type ?? 'email') as Campaign['type'],
          status: (c.status ?? 'draft') as Campaign['status'],
          startDate: c.startDate ?? '',
          endDate: c.endDate ?? undefined,
          budget: Number(c.budget ?? 0),
          spent: Number(c.actualCost ?? c.spent ?? 0),
          leads: Number(c.figures?.leads ?? 0),
          sent: Number(c.figures?.sent ?? 0),
          delivered: Number(c.figures?.delivered ?? 0),
          opened: Number(c.figures?.opened ?? 0),
          clicked: Number(c.figures?.clicked ?? 0),
          converted: Number(c.figures?.converted ?? 0),
          revenue: Number(c.figures?.revenue ?? 0),
          owner: c.assignedToName ?? c.owner ?? '', currency: c.currency,
        }));
        if (!cancelled) setCampaigns(mapped.filter((c) => c.status !== 'cancelled'));
      } catch (err) {
        if (!cancelled) {
          setLoadError(err instanceof Error ? err.message : 'Failed to load campaigns');
          setCampaigns([]);
        }
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    };
    load();
    return () => {
      cancelled = true;
    };
  }, [reloadKey]);
  const [searchTerm, setSearchTerm] = useState('');
  const [filterStatus, setFilterStatus] = useState<'all' | 'draft' | 'scheduled' | 'active' | 'paused' | 'completed'>('all');
  const [filterType, setFilterType] = useState<'all' | 'email' | 'social' | 'webinar' | 'content' | 'event'>('all');
  const [campaignToDelete, setCampaignToDelete] = useState<Campaign | null>(null);
  const [showDeleteDialog, setShowDeleteDialog] = useState(false);

  /** Stores a change, then reads the list again; a refusal is shown above the list. */
  const run = async (change: () => Promise<unknown>) => {
    setActionError(null);
    try {
      await change();
      setReloadKey((k) => k + 1);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'The change was not saved');
    }
  };

  const filteredCampaigns = campaigns.filter(campaign => {
    const matchesSearch = (campaign.name ?? '').toLowerCase().includes(searchTerm.toLowerCase());
    const matchesStatus = filterStatus === 'all' || campaign.status === filterStatus;
    const matchesType = filterType === 'all' || campaign.type === filterType;
    return matchesSearch && matchesStatus && matchesType;
  });

  const stats = {
    totalCampaigns: campaigns.length,
    active: campaigns.filter(c => c.status === 'active').length,
    totalBudget: campaigns.reduce((sum, c) => sum + (Number(c.budget) || 0), 0),
    totalSpent: campaigns.reduce((sum, c) => sum + (Number(c.spent) || 0), 0),
    totalRevenue: campaigns.reduce((sum, c) => sum + (Number(c.revenue) || 0), 0),
    totalConverted: campaigns.reduce((sum, c) => sum + (Number(c.converted) || 0), 0),
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'active':
        return 'bg-green-100 text-green-700 border-green-200';
      case 'scheduled':
        return 'bg-blue-100 text-blue-700 border-blue-200';
      case 'paused':
        return 'bg-yellow-100 text-yellow-700 border-yellow-200';
      case 'completed':
        return 'bg-gray-100 text-gray-700 border-gray-200';
      case 'draft':
        return 'bg-purple-100 text-purple-700 border-purple-200';
      default:
        return 'bg-gray-100 text-gray-700 border-gray-200';
    }
  };

  const getTypeColor = (type: string) => {
    switch (type) {
      case 'email':
        return 'bg-orange-100 text-orange-700';
      case 'social':
        return 'bg-blue-100 text-blue-700';
      case 'webinar':
        return 'bg-purple-100 text-purple-700';
      case 'content':
        return 'bg-green-100 text-green-700';
      case 'event':
        return 'bg-pink-100 text-pink-700';
      default:
        return 'bg-gray-100 text-gray-700';
    }
  };

  const calculateROI = (revenue: number, spent: number) => {
    if (!spent || !revenue) return null;
    return ((revenue - spent) / spent) * 100;
  };

  const handleViewCampaign = (campaign: Campaign) => {
    router.push(`/crm/campaigns/view/${campaign.id}`);
  };

  const handleEditCampaign = (campaign: Campaign) => {
    router.push(`/crm/campaigns/edit/${campaign.id}`);
  };

  const setStatus = (campaign: Campaign, status: Campaign['status']) =>
    run(() => crmService.campaigns.update(campaign.id, { status } as any));
  const handlePauseCampaign = (campaign: Campaign) => setStatus(campaign, 'paused');
  const handleResumeCampaign = (campaign: Campaign) => setStatus(campaign, 'active');

  const handleDeleteCampaign = (campaign: Campaign) => {
    setCampaignToDelete(campaign);
    setShowDeleteDialog(true);
  };

  const confirmDelete = async () => {
    if (!campaignToDelete) return;
    const { id } = campaignToDelete;
    setShowDeleteDialog(false);
    setCampaignToDelete(null);
    await run(() => crmService.campaigns.delete(id));
  };

  return (
    <div className="p-3">
      {actionError && (
        <div className="mb-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
          {actionError}
        </div>
      )}
      {isLoading && (
        <div className="mb-2 flex items-center gap-2 rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-sm text-blue-700">
          <div className="h-4 w-4 animate-spin rounded-full border-2 border-blue-300 border-t-blue-600" />
          Loading campaigns…
        </div>
      )}
      {loadError && !isLoading && (
        <div className="mb-2 flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
          <AlertCircle className="h-4 w-4" />
          {loadError}
        </div>
      )}
      {!isLoading && !loadError && campaigns.length === 0 && (
        <div className="mb-2 rounded-lg border border-gray-200 bg-gray-50 px-3 py-2 text-sm text-gray-600">
          No campaigns found.
        </div>
      )}
      <div className="mb-3">
        {/* Statistics Cards */}
        <div className="grid grid-cols-1 md:grid-cols-6 gap-2 mb-2">
          <div className="rounded-lg p-3 border border-gray-200 bg-white">
            <div className="flex items-center justify-between mb-2">
              <Target className="w-5 h-5" />
            </div>
            <div className="text-xl font-semibold mb-1">{stats.totalCampaigns}</div>
            <div className="text-gray-600">Total Campaigns</div>
          </div>

          <div className="rounded-lg p-3 border border-gray-200 bg-white">
            <div className="flex items-center justify-between mb-2">
              <Play className="w-5 h-5" />
            </div>
            <div className="text-xl font-semibold mb-1">{stats.active}</div>
            <div className="text-gray-600">Active</div>
          </div>

          <div className="rounded-lg p-3 border border-gray-200 bg-white">
            <div className="flex items-center justify-between mb-2">
              <BarChart3 className="w-5 h-5" />
            </div>
            <div className="text-xl font-semibold mb-1">{compactMoney(Number(stats.totalBudget) || 0, sharedCurrency(campaigns))}</div>
            <div className="text-gray-600">Total Budget</div>
          </div>

          <div className="rounded-lg p-3 border border-gray-200 bg-white">
            <div className="flex items-center justify-between mb-2">
              <TrendingUp className="w-5 h-5" />
            </div>
            <div className="text-xl font-semibold mb-1">{compactMoney(Number(stats.totalSpent) || 0, sharedCurrency(campaigns))}</div>
            <div className="text-gray-600">Total Spent</div>
          </div>

          <div className="rounded-lg p-3 border border-gray-200 bg-white">
            <div className="flex items-center justify-between mb-2">
              <Users className="w-5 h-5" />
            </div>
            <div className="text-xl font-semibold mb-1">{stats.totalConverted}</div>
            <div className="text-gray-600">Conversions</div>
          </div>

          <div className="rounded-lg p-3 border border-gray-200 bg-white">
            <div className="flex items-center justify-between mb-2">
              <Mail className="w-5 h-5" />
            </div>
            <div className="text-xl font-semibold mb-1">{compactMoney(Number(stats.totalRevenue) || 0, sharedCurrency(campaigns))}</div>
            <div className="text-gray-600">Revenue</div>
          </div>
        </div>

        {/* Quick Links */}
        <div className="grid grid-cols-1 md:grid-cols-4 gap-2 mb-2">
          <Link href="/crm/campaigns/email">
            <div className="bg-white rounded-lg border border-gray-200 p-3 cursor-pointer">
              <div className="flex items-center justify-between mb-2">
                <Mail className="w-5 h-5 text-orange-600" />
                <ArrowRight className="w-4 h-4 text-gray-400" />
              </div>
              <h3 className="text-sm font-semibold text-gray-900 mb-2">Email Campaigns</h3>
              <p className="text-sm text-gray-600">Create and manage email campaigns</p>
            </div>
          </Link>

          <Link href="/crm/campaigns/performance">
            <div className="bg-white rounded-lg border border-gray-200 p-3 cursor-pointer">
              <div className="flex items-center justify-between mb-2">
                <BarChart3 className="w-5 h-5 text-blue-600" />
                <ArrowRight className="w-4 h-4 text-gray-400" />
              </div>
              <h3 className="text-sm font-semibold text-gray-900 mb-2">Performance</h3>
              <p className="text-sm text-gray-600">View campaign analytics</p>
            </div>
          </Link>

          <Link href="/crm/campaigns/templates">
            <div className="bg-white rounded-lg border border-gray-200 p-3 cursor-pointer">
              <div className="flex items-center justify-between mb-2">
                <Copy className="w-5 h-5 text-purple-600" />
                <ArrowRight className="w-4 h-4 text-gray-400" />
              </div>
              <h3 className="text-sm font-semibold text-gray-900 mb-2">Templates</h3>
              <p className="text-sm text-gray-600">Manage email templates</p>
            </div>
          </Link>

          <Link href="/crm/campaigns/automation">
            <div className="bg-white rounded-lg border border-gray-200 p-3 cursor-pointer">
              <div className="flex items-center justify-between mb-2">
                <Target className="w-5 h-5 text-green-600" />
                <ArrowRight className="w-4 h-4 text-gray-400" />
              </div>
              <h3 className="text-sm font-semibold text-gray-900 mb-2">Automation</h3>
              <p className="text-sm text-gray-600">Build automated workflows</p>
            </div>
          </Link>
        </div>

        {/* Filters and Search */}
        <div className="bg-white rounded-lg border border-gray-200 p-3 mb-3">
          <div className="flex flex-wrap gap-2">
            <div className="flex-1 min-w-[300px]">
              <div className="relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 w-4 h-4" />
                <input
                  type="text"
                  placeholder="Search campaigns..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="h-8 w-full pl-8 rounded border border-gray-300 px-2 text-sm"
                />
              </div>
            </div>

            <div className="flex gap-2">
              <select
                value={filterStatus}
                onChange={(e) => setFilterStatus(e.target.value as any)}
                className="h-8 rounded border border-gray-300 px-2 text-sm"
              >
                <option value="all">All Status</option>
                <option value="draft">Draft</option>
                <option value="scheduled">Scheduled</option>
                <option value="active">Active</option>
                <option value="paused">Paused</option>
                <option value="completed">Completed</option>
              </select>

              <ListSelect list="crm_campaigns_type" keepEmpty
                value={filterType}
                onChange={(e) => setFilterType(e.target.value as any)}
                className="h-8 rounded border border-gray-300 px-2 text-sm"
              >
                <option value="all">All Types</option>
              </ListSelect>
            </div>
          </div>
        </div>
      </div>

      {/* Campaigns List */}
      <div className="space-y-2">
        {filteredCampaigns.map((campaign) => {
          const roi = calculateROI(campaign.revenue, campaign.spent);
          const openRate = percentText(campaign.opened, campaign.delivered, 1);
          const clickRate = percentText(campaign.clicked, campaign.delivered, 1);

          return (
            <div key={campaign.id} className="bg-white rounded-lg border border-gray-200 p-3">
              <div className="flex items-start justify-between mb-2">
                <div className="flex-1">
                  <div className="flex items-center gap-3 mb-2">
                    <h3 className="text-sm font-semibold text-gray-900">{campaign.name}</h3>
                    <span className={`px-1.5 py-0.5 rounded text-xs font-medium border ${getStatusColor(campaign.status)}`}>
                      {campaign.status}
                    </span>
                    <span className={`px-2 py-1 rounded text-xs font-medium ${getTypeColor(campaign.type)}`}>
                      {campaign.type}
                    </span>
                  </div>

                  <div className="flex items-center gap-2 text-sm text-gray-600 mb-2">
                    <div className="flex items-center gap-1">
                      <Calendar className="w-4 h-4" />
                      {dateText(campaign.startDate)}
                      {campaign.endDate && ` - ${dateText(campaign.endDate)}`}
                    </div>
                    <div>Owner: <span className="font-medium">{campaign.owner}</span></div>
                  </div>

                  {/* Metrics Grid */}
                  <div className="grid grid-cols-6 gap-2 mb-2">
                    <div className="bg-blue-50 rounded-lg p-3">
                      <div className="text-xs text-blue-600 mb-1">Leads</div>
                      <div className="text-base font-semibold text-blue-900">{(campaign.leads ?? 0).toLocaleString()}</div>
                    </div>

                    <div className="bg-green-50 rounded-lg p-3">
                      <div className="text-xs text-green-600 mb-1">Open Rate</div>
                      <div className="text-base font-semibold text-green-900">{openRate}%</div>
                    </div>

                    <div className="bg-purple-50 rounded-lg p-3">
                      <div className="text-xs text-purple-600 mb-1">Click Rate</div>
                      <div className="text-base font-semibold text-purple-900">{clickRate}%</div>
                    </div>

                    <div className="bg-orange-50 rounded-lg p-3">
                      <div className="text-xs text-orange-600 mb-1">Conversions</div>
                      <div className="text-base font-semibold text-orange-900">{campaign.converted}</div>
                    </div>

                    <div className="bg-teal-50 rounded-lg p-3">
                      <div className="text-xs text-teal-600 mb-1">Revenue</div>
                      <div className="text-base font-semibold text-teal-900">{compactMoney(Number(campaign.revenue) || 0, campaign.currency)}</div>
                    </div>

                    <div className="bg-pink-50 rounded-lg p-3">
                      <div className="text-xs text-pink-600 mb-1">ROI</div>
                      <div className={`text-base font-semibold ${(roi ?? 0) >= 0 ? 'text-green-900' : 'text-red-900'}`}>
                        {roi === null ? '—' : `${roi.toFixed(0)}%`}
                      </div>
                    </div>
                  </div>

                  {/* Budget Progress */}
                  <div>
                    <div className="flex items-center justify-between mb-2 text-sm">
                      <span className="text-gray-600">Budget Progress</span>
                      <span className="font-medium text-gray-900">
                        {compactMoney(Number(campaign.spent) || 0, campaign.currency)} / {compactMoney(Number(campaign.budget) || 0, campaign.currency)}
                      </span>
                    </div>
                    <div className="w-full bg-gray-200 rounded-full h-2">
                      <div
                        className={`h-2 rounded-full ${
                          (campaign.spent / campaign.budget) * 100 > 90 ? 'bg-red-600' :
                          (campaign.spent / campaign.budget) * 100 > 75 ? 'bg-yellow-600' :
                          'bg-green-600'
                        }`}
                        style={{ width: `${Math.min((campaign.spent / campaign.budget) * 100, 100)}%` }}
                      ></div>
                    </div>
                  </div>
                </div>

                <div className="flex gap-2 ml-4">
                  <Button
                    variant="outline"
                    onClick={() => handleViewCampaign(campaign)}
                  >
                    <Eye />
                    <span className="text-gray-700">View</span>
                  </Button>
                  <Button
                    variant="outline"
                    onClick={() => handleEditCampaign(campaign)}
                  >
                    <Edit />
                    <span className="text-gray-700">Edit</span>
                  </Button>
                  {campaign.status === 'active' ? (
                    <Button
                      variant="outline"
                      onClick={() => handlePauseCampaign(campaign)}
                    >
                      <Pause />
                      <span className="text-yellow-600">Pause</span>
                    </Button>
                  ) : campaign.status === 'paused' ? (
                    <Button
                      variant="outline"
                      onClick={() => handleResumeCampaign(campaign)}
                    >
                      <Play />
                      <span className="text-green-600">Resume</span>
                    </Button>
                  ) : null}
                  <Button
                    variant="outline"
                    onClick={() => handleDeleteCampaign(campaign)}
                  >
                    <Trash2 />
                    <span className="text-red-600">Delete</span>
                  </Button>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Delete Confirmation Dialog */}
      {campaignToDelete && (
        <ConfirmDialog
          isOpen={showDeleteDialog}
          onClose={() => {
            setShowDeleteDialog(false);
            setCampaignToDelete(null);
          }}
          onConfirm={confirmDelete}
          title="Delete Campaign"
          message={`Are you sure you want to delete "${campaignToDelete.name}"? This action cannot be undone.`}
          confirmLabel="Delete"
          variant="danger"
        />
      )}
    </div>
  );
}
