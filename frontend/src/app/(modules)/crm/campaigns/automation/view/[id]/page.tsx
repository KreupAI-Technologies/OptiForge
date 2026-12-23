'use client';
import { Button } from '@/components/ui/button';
import { dateText } from '@/lib/date-text';
import { use } from 'react';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowLeft, Edit, Workflow, GitBranch, Users, CheckCircle, Target, AlertCircle } from 'lucide-react';
import { crmService } from '@/services/crm.service';

interface Automation {
  id: string;
  name: string;
  description: string;
  status: string;
  trigger: string;
  triggerType: string;
  steps: number;
  activeContacts: number;
  completedContacts: number;
  conversionRate: number;
  avgCompletionTime: string;
  createdDate: string;
  lastTriggered?: string;
  owner: string;
}

export default function AutomationViewPage({ params: paramsPromise }: { params: Promise<{ id: string }> }) {
  const params = use(paramsPromise);
  const router = useRouter();
  const [automation, setAutomation] = useState<Automation | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      setIsLoading(true);
      setLoadError(null);
      try {
        const r = (await crmService.campaignAutomations.getById(params.id)) as any;
        if (cancelled) return;
        if (!r || !r.id) {
          setAutomation(null);
          return;
        }
        setAutomation({
          id: String(r.id),
          name: r.name ?? '',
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
        });
      } catch (err) {
        if (!cancelled) setLoadError(err instanceof Error ? err.message : 'Failed to load automation');
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    };
    load();
    return () => {
      cancelled = true;
    };
  }, [params.id]);

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'active': return 'bg-green-100 text-green-700 border-green-200';
      case 'paused': return 'bg-yellow-100 text-yellow-700 border-yellow-200';
      case 'draft': return 'bg-gray-100 text-gray-700 border-gray-200';
      default: return 'bg-gray-100 text-gray-700 border-gray-200';
    }
  };

  return (
    <div className="p-3 space-y-2">
      <div className="flex items-center justify-between">
        <Button
          variant="outline"
          onClick={() => router.push('/crm/campaigns/automation')}
        >
          <ArrowLeft />
          <span>Back to Automations</span>
        </Button>
        {automation && (
          <Button
            onClick={() => router.push(`/crm/campaigns/automation/edit/${automation.id}`)}
          >
            <Edit />
            <span>Edit Automation</span>
          </Button>
        )}
      </div>

      {isLoading && (
        <div className="flex items-center gap-2 rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-sm text-blue-700">
          <div className="h-4 w-4 animate-spin rounded-full border-2 border-blue-300 border-t-blue-600" />
          Loading automation…
        </div>
      )}
      {loadError && !isLoading && (
        <div className="flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
          <AlertCircle className="h-4 w-4" />
          {loadError}
        </div>
      )}
      {!isLoading && !loadError && !automation && (
        <div className="rounded-lg border border-gray-200 bg-gray-50 px-3 py-2 text-sm text-gray-600">
          Automation not found.
        </div>
      )}

      {automation && (
        <>
          <div className="bg-white rounded-lg border border-gray-200 p-3">
            <div className="flex items-center gap-3 mb-2">
              <div>
                <div className="flex items-center gap-3">
                  <h1 className="text-xl font-semibold text-gray-900">{automation.name}</h1>
                  <span className={`px-1.5 py-0.5 rounded text-xs font-medium border ${getStatusColor(automation.status)}`}>
                    {automation.status}
                  </span>
                </div>
                <p className="text-gray-600 mt-1">{automation.description}</p>
              </div>
            </div>

            <div className="grid grid-cols-2 md:grid-cols-4 gap-2 text-sm border-t border-gray-200 pt-3">
              <div>
                <p className="text-xs text-gray-500 flex items-center gap-1"><GitBranch className="w-3 h-3" /> Trigger</p>
                <p className="font-medium text-gray-900">{automation.trigger || '—'}</p>
              </div>
              <div>
                <p className="text-xs text-gray-500">Trigger Type</p>
                <p className="font-medium text-gray-900">{(automation.triggerType ?? '').replace('_', ' ')}</p>
              </div>
              <div>
                <p className="text-xs text-gray-500">Steps</p>
                <p className="font-medium text-gray-900">{automation.steps}</p>
              </div>
              <div>
                <p className="text-xs text-gray-500">Owner</p>
                <p className="font-medium text-gray-900">{automation.owner || '—'}</p>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-4 gap-2">
            <div className="bg-primary-600 rounded-lg p-3 text-white">
              <Users className="w-5 h-5 opacity-80 mb-2" />
              <div className="text-xl font-semibold mb-1">{(automation.activeContacts ?? 0).toLocaleString()}</div>
              <div className="text-purple-100">In Progress</div>
            </div>
            <div className="bg-green-600 rounded-lg p-3 text-white">
              <CheckCircle className="w-5 h-5 opacity-80 mb-2" />
              <div className="text-xl font-semibold mb-1">{(automation.completedContacts ?? 0).toLocaleString()}</div>
              <div className="text-green-100">Completed</div>
            </div>
            <div className="bg-orange-600 rounded-lg p-3 text-white">
              <Target className="w-5 h-5 opacity-80 mb-2" />
              <div className="text-xl font-semibold mb-1">{Number(automation.conversionRate ?? 0).toFixed(1)}%</div>
              <div className="text-orange-100">Conversion Rate</div>
            </div>
            <div className="bg-primary-600 rounded-lg p-3 text-white">
              <Workflow className="w-5 h-5 opacity-80 mb-2" />
              <div className="text-xl font-semibold mb-1">{automation.avgCompletionTime || '—'}</div>
              <div className="text-blue-100">Avg Completion Time</div>
            </div>
          </div>

          <div className="bg-white rounded-lg border border-gray-200 p-3 text-sm text-gray-600 flex items-center gap-3">
            <span>Created: <strong className="text-gray-900">{automation.createdDate ? dateText(automation.createdDate) : '—'}</strong></span>
            <span>•</span>
            <span>Last Triggered: <strong className="text-gray-900">{automation.lastTriggered ? dateText(automation.lastTriggered) : 'Never'}</strong></span>
          </div>
        </>
      )}
    </div>
  );
}
