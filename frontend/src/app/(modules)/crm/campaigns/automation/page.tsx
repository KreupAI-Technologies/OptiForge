'use client';

import { Button } from '@/components/ui/button';
import { dateText } from '@/lib/date-text';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useEffect } from 'react';
import { Workflow, Plus, Search, Play, Pause, CheckCircle, Users, Target, Edit, Copy, Trash2, Eye, GitBranch } from 'lucide-react';
import { ConfirmDialog } from '@/components/ui';
import crmService from '@/services/crm.service';

interface Automation {
  id: string;
  name: string;
  description: string;
  status: 'active' | 'paused' | 'draft';
  trigger: string;
  triggerType: 'form_submit' | 'list_join' | 'tag_added' | 'date_based' | 'behavior' | 'manual';
  steps: number;
  activeContacts: number;
  completedContacts: number;
  conversionRate: number;
  avgCompletionTime: string;
  createdDate: string;
  lastTriggered?: string;
  owner: string;
}


export default function CampaignAutomationPage() {
  const router = useRouter();

  const [automations, setAutomations] = useState<Automation[]>([]);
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
        const rows = (await crmService.campaignAutomations.getAll()) as any[];
        const mapped: Automation[] = (rows || []).map((r) => ({
          id: r.id,
          name: r.name,
          description: r.description ?? '',
          status: r.status ?? 'draft',
          trigger: r.trigger ?? '',
          triggerType: r.triggerType ?? 'manual',
          steps: Number(r.steps ?? 0),
          activeContacts: Number(r.activeContacts ?? 0),
          completedContacts: Number(r.completedContacts ?? 0),
          conversionRate: Number(r.conversionRate ?? 0),
          avgCompletionTime: r.avgCompletionTime ?? '',
          createdDate: r.createdDate ?? (r.createdAt ? String(r.createdAt).slice(0, 10) : ''),
          lastTriggered: r.lastTriggered ?? undefined,
          owner: r.owner ?? '',
        }));
        if (!cancelled) setAutomations(mapped);
      } catch (err) {
        if (!cancelled) {
          setLoadError(err instanceof Error ? err.message : 'Failed to load automations');
          setAutomations([]);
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
  const [filterStatus, setFilterStatus] = useState<'all' | 'active' | 'paused' | 'draft'>('all');
  const [filterType, setFilterType] = useState<'all' | 'form_submit' | 'list_join' | 'tag_added' | 'date_based' | 'behavior' | 'manual'>('all');
  const [showDeleteDialog, setShowDeleteDialog] = useState(false);
  const [automationToDelete, setAutomationToDelete] = useState<Automation | null>(null);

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

  // Handler functions for automation actions
  const handleCreateAutomation = () => {
    router.push('/crm/campaigns/automation/edit/new');
  };

  const handleViewAutomation = (automation: Automation) => {
    router.push(`/crm/campaigns/automation/view/${automation.id}`);
  };

  const handleEditAutomation = (automation: Automation) => {
    router.push(`/crm/campaigns/automation/edit/${automation.id}`);
  };

  // The copy starts as a draft without results.
  const handleCopyAutomation = ({ name, description, trigger, triggerType, steps, owner }: Automation) =>
    run(() =>
      crmService.campaignAutomations.create({
        name: `${name} (Copy)`,
        description,
        trigger,
        triggerType,
        steps,
        owner,
        status: 'draft',
      }),
    );

  const setStatus = (automation: Automation, status: Automation['status']) =>
    run(() => crmService.campaignAutomations.update(automation.id, { status }));
  const handlePauseAutomation = (automation: Automation) => setStatus(automation, 'paused');
  const handlePlayAutomation = (automation: Automation) => setStatus(automation, 'active');

  const handleDeleteClick = (automation: Automation) => {
    setAutomationToDelete(automation);
    setShowDeleteDialog(true);
  };

  const confirmDelete = async () => {
    if (!automationToDelete) return;
    const { id } = automationToDelete;
    setShowDeleteDialog(false);
    setAutomationToDelete(null);
    await run(() => crmService.campaignAutomations.delete(id));
  };

  const filteredAutomations = automations.filter(automation => {
    const matchesSearch = (automation.name ?? '').toLowerCase().includes(searchTerm.toLowerCase()) ||
                         (automation.description ?? '').toLowerCase().includes(searchTerm.toLowerCase());
    const matchesStatus = filterStatus === 'all' || automation.status === filterStatus;
    const matchesType = filterType === 'all' || automation.triggerType === filterType;
    return matchesSearch && matchesStatus && matchesType;
  });

  const stats = {
    totalAutomations: automations.length,
    active: automations.filter(a => a.status === 'active').length,
    activeContacts: automations.reduce((sum, a) => sum + (Number(a.activeContacts) || 0), 0),
    completedContacts: automations.reduce((sum, a) => sum + (Number(a.completedContacts) || 0), 0),
    avgConversionRate: automations.filter(a => a.completedContacts > 0).length > 0
      ? automations.filter(a => a.completedContacts > 0).reduce((sum, a) => sum + (Number(a.conversionRate) || 0), 0) / automations.filter(a => a.completedContacts > 0).length
      : 0,
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'active': return 'bg-green-100 text-green-700 border-green-200';
      case 'paused': return 'bg-yellow-100 text-yellow-700 border-yellow-200';
      case 'draft': return 'bg-gray-100 text-gray-700 border-gray-200';
      default: return 'bg-gray-100 text-gray-700 border-gray-200';
    }
  };

  const getTriggerTypeColor = (type: string) => {
    switch (type) {
      case 'form_submit': return 'bg-blue-100 text-blue-700';
      case 'list_join': return 'bg-purple-100 text-purple-700';
      case 'tag_added': return 'bg-pink-100 text-pink-700';
      case 'date_based': return 'bg-orange-100 text-orange-700';
      case 'behavior': return 'bg-teal-100 text-teal-700';
      case 'manual': return 'bg-gray-100 text-gray-700';
      default: return 'bg-gray-100 text-gray-700';
    }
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
          Loading automations…
        </div>
      )}
      {loadError && !isLoading && (
        <div className="mb-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
          {loadError}
        </div>
      )}
      <div className="mb-3">
        <div className="flex justify-end mb-2">
          <Button
            onClick={handleCreateAutomation}
          >
            <Plus />
            Create Automation
          </Button>
        </div>

        {/* Statistics */}
        <div className="grid grid-cols-1 md:grid-cols-5 gap-2 mb-2">
          <div className="rounded-lg p-3 border border-gray-200 bg-white">
            <Workflow className="w-5 h-5 mb-2" />
            <div className="text-xl font-semibold mb-1">{stats.totalAutomations}</div>
            <div className="text-gray-600">Total Workflows</div>
          </div>

          <div className="rounded-lg p-3 border border-gray-200 bg-white">
            <Play className="w-5 h-5 mb-2" />
            <div className="text-xl font-semibold mb-1">{stats.active}</div>
            <div className="text-gray-600">Active</div>
          </div>

          <div className="rounded-lg p-3 border border-gray-200 bg-white">
            <Users className="w-5 h-5 mb-2" />
            <div className="text-xl font-semibold mb-1">{(stats.activeContacts ?? 0).toLocaleString()}</div>
            <div className="text-gray-600">In Progress</div>
          </div>

          <div className="rounded-lg p-3 border border-gray-200 bg-white">
            <CheckCircle className="w-5 h-5 mb-2" />
            <div className="text-xl font-semibold mb-1">{((Number(stats.completedContacts) || 0) / 1000).toFixed(1)}K</div>
            <div className="text-gray-600">Completed</div>
          </div>

          <div className="rounded-lg p-3 border border-gray-200 bg-white">
            <Target className="w-5 h-5 mb-2" />
            <div className="text-xl font-semibold mb-1">{Number(stats.avgConversionRate ?? 0).toFixed(1)}%</div>
            <div className="text-gray-600">Avg Conversion</div>
          </div>
        </div>

        {/* Filters */}
        <div className="bg-white rounded-lg border border-gray-200 p-3 mb-3">
          <div className="flex gap-2">
            <div className="flex-1">
              <div className="relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 w-4 h-4" />
                <input
                  type="text"
                  placeholder="Search automations..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="h-8 w-full pl-8 rounded border border-gray-300 px-2 text-sm"
                />
              </div>
            </div>

            <select
              value={filterStatus}
              onChange={(e) => setFilterStatus(e.target.value as any)}
              className="h-8 rounded border border-gray-300 px-2 text-sm"
            >
              <option value="all">All Status</option>
              <option value="active">Active</option>
              <option value="paused">Paused</option>
              <option value="draft">Draft</option>
            </select>

            <select
              value={filterType}
              onChange={(e) => setFilterType(e.target.value as any)}
              className="h-8 rounded border border-gray-300 px-2 text-sm"
            >
              <option value="all">All Triggers</option>
              <option value="form_submit">Form Submit</option>
              <option value="list_join">List Join</option>
              <option value="tag_added">Tag Added</option>
              <option value="date_based">Date Based</option>
              <option value="behavior">Behavior</option>
              <option value="manual">Manual</option>
            </select>
          </div>
        </div>
      </div>

      {/* Automations List */}
      <div className="space-y-2">
        {filteredAutomations.map((automation) => (
          <div key={automation.id} className="bg-white rounded-lg border border-gray-200 p-3">
            <div className="flex justify-between items-start mb-2">
              <div className="flex-1">
                <div className="flex items-center gap-3 mb-2">
                  <h3 className="text-sm font-semibold text-gray-900">{automation.name}</h3>
                  <span className={`px-1.5 py-0.5 rounded text-xs font-medium border ${getStatusColor(automation.status)}`}>
                    {automation.status}
                  </span>
                  <span className={`px-2 py-1 rounded text-xs font-medium ${getTriggerTypeColor(automation.triggerType)}`}>
                    {(automation.triggerType ?? '').replace('_', ' ')}
                  </span>
                </div>

                <p className="text-gray-600 text-sm mb-2">{automation.description}</p>

                <div className="flex items-center gap-3 text-sm mb-2">
                  <div className="flex items-center gap-1">
                    <GitBranch className="w-4 h-4 text-gray-600" />
                    <span className="text-gray-600">Trigger: </span>
                    <span className="font-medium text-gray-900">{automation.trigger}</span>
                  </div>
                  <div>
                    <span className="text-gray-600">Steps: </span>
                    <span className="font-medium text-gray-900">{automation.steps}</span>
                  </div>
                  <div>
                    <span className="text-gray-600">Owner: </span>
                    <span className="font-medium text-gray-900">{automation.owner}</span>
                  </div>
                </div>

                <div className="grid grid-cols-5 gap-2 mb-2">
                  <div className="bg-purple-50 rounded-lg p-3">
                    <div className="text-xs text-purple-600 mb-1">In Progress</div>
                    <div className="text-base font-semibold text-purple-900">{(automation.activeContacts ?? 0).toLocaleString()}</div>
                  </div>

                  <div className="bg-green-50 rounded-lg p-3">
                    <div className="text-xs text-green-600 mb-1">Completed</div>
                    <div className="text-base font-semibold text-green-900">{(automation.completedContacts ?? 0).toLocaleString()}</div>
                  </div>

                  <div className="bg-orange-50 rounded-lg p-3">
                    <div className="text-xs text-orange-600 mb-1">Conversion Rate</div>
                    <div className="text-base font-semibold text-orange-900">{Number(automation.conversionRate ?? 0).toFixed(1)}%</div>
                  </div>

                  <div className="bg-blue-50 rounded-lg p-3">
                    <div className="text-xs text-blue-600 mb-1">Avg Time</div>
                    <div className="text-base font-semibold text-blue-900">{automation.avgCompletionTime}</div>
                  </div>

                  <div className="bg-teal-50 rounded-lg p-3">
                    <div className="text-xs text-teal-600 mb-1">Last Triggered</div>
                    <div className="text-sm font-semibold text-teal-900">
                      {automation.lastTriggered ? dateText(automation.lastTriggered) : 'Never'}
                    </div>
                  </div>
                </div>

                <div className="text-xs text-gray-500">
                  Created: {dateText(automation.createdDate)}
                </div>
              </div>

              <div className="flex gap-2 ml-4">
                <Button
                  variant="outline"
                  onClick={() => handleViewAutomation(automation)}
                >
                  <Eye />
                  <span>View</span>
                </Button>
                <Button
                  variant="outline"
                  onClick={() => handleEditAutomation(automation)}
                >
                  <Edit />
                  <span>Edit</span>
                </Button>
                <Button
                  variant="outline"
                  onClick={() => handleCopyAutomation(automation)}
                >
                  <Copy />
                  <span>Copy</span>
                </Button>
                {automation.status === 'active' && (
                  <Button
                    variant="outline"
                    onClick={() => handlePauseAutomation(automation)}
                  >
                    <Pause />
                    <span className="text-yellow-600">Pause</span>
                  </Button>
                )}
                {automation.status === 'paused' && (
                  <Button
                    variant="outline"
                    onClick={() => handlePlayAutomation(automation)}
                  >
                    <Play />
                    <span className="text-green-600">Play</span>
                  </Button>
                )}
                <Button
                  variant="outline"
                  onClick={() => handleDeleteClick(automation)}
                >
                  <Trash2 />
                  <span className="text-red-600">Delete</span>
                </Button>
              </div>
            </div>
          </div>
        ))}
      </div>

      {filteredAutomations.length === 0 && (
        <div className="text-center py-6">
          <Workflow className="w-5 h-5 text-gray-400 mb-2" />
          <h3 className="text-sm font-medium text-gray-900 mb-2">No automations found</h3>
          <p className="text-gray-600">Try adjusting your search or filters</p>
        </div>
      )}

      {/* Delete Confirmation Dialog */}
      <ConfirmDialog
        isOpen={showDeleteDialog}
        onClose={() => {
          setShowDeleteDialog(false);
          setAutomationToDelete(null);
        }}
        onConfirm={confirmDelete}
        title="Delete Automation"
        message={automationToDelete ? `Are you sure you want to delete "${automationToDelete.name}"? This action cannot be undone and will stop all active workflows.` : ''}
        confirmLabel="Delete"
        variant="danger"
      />
    </div>
  );
}
