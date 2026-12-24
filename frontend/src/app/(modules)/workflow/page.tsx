'use client';

import { cn } from '@/lib/utils';
import { Button, buttonVariants, cardLink } from '@/components/ui/button';
import { useState, useEffect } from 'react';
import Link from 'next/link';
import { Workflow, GitBranch, CheckCircle, Clock, Users, Settings, Plus, Play, Search } from 'lucide-react';
import { getApprovalReport } from '@/services/approval-report.service';
import { workflowConfigTemplateService } from '@/services/workflow-config-template.service';
import { RecordDetailsDialog, RecordFormDialog, type FieldDef } from '@/components/logistics/RecordDialogs';

const TEMPLATE_FIELDS: FieldDef[] = [
  { name: 'name', label: 'Name', required: true, wide: true },
  { name: 'description', label: 'Description', type: 'textarea' },
  { name: 'category', label: 'Category' },
  { name: 'triggerType', label: 'Trigger', type: 'select', options: ['manual', 'event', 'schedule', 'webhook'] },
  { name: 'status', label: 'Status', type: 'select', required: true, options: ['active', 'draft', 'archived'] },
];

interface WorkflowTemplate {
  id: string;
  name: string;
  description: string;
  category: string;
  triggerType: string;
  steps: number;
  activeInstances: number;
  status: 'active' | 'draft' | 'archived';
}

const COMPANY_ID = 'company-001';

export default function WorkflowPage() {
  const [workflowTemplates, setWorkflowTemplates] = useState<WorkflowTemplate[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [filterCategory, setFilterCategory] = useState('all');
  const [filterStatus, setFilterStatus] = useState('all');
  const [viewing, setViewing] = useState<WorkflowTemplate | null>(null);
  const [editing, setEditing] = useState<WorkflowTemplate | null>(null);

  const [completed, setCompleted] = useState<number | null>(null);

  useEffect(() => {
    let active = true;
    getApprovalReport(30)
      .then((report) => active && setCompleted(report.summary.completed))
      .catch(() => active && setCompleted(null));
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        setIsLoading(true);
        setLoadError(null);
        const rows = await workflowConfigTemplateService.findAll(COMPANY_ID);
        if (!active) return;
        const mapped: WorkflowTemplate[] = rows.map((r) => ({
          id: r.id,
          name: r.name ?? '',
          description: r.description ?? '',
          category: r.category ?? '',
          triggerType: r.triggerType ?? '',
          steps: Number(r.steps ?? 0),
          activeInstances: Number(r.activeInstances ?? 0),
          status: (r.status ?? 'draft') as WorkflowTemplate['status'],
        }));
        setWorkflowTemplates(mapped);
      } catch (err) {
        if (!active) return;
        setLoadError(
          err instanceof Error ? err.message : 'Failed to load workflow templates',
        );
      } finally {
        if (active) setIsLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  const categories = ['all', ...Array.from(new Set(workflowTemplates.map(w => w.category)))];

  const filteredWorkflows = workflowTemplates.filter(workflow => {
    const matchesSearch = (workflow.name ?? '').toLowerCase().includes(searchQuery.toLowerCase()) ||
                         (workflow.description ?? '').toLowerCase().includes(searchQuery.toLowerCase());
    const matchesCategory = filterCategory === 'all' || workflow.category === filterCategory;
    const matchesStatus = filterStatus === 'all' || workflow.status === filterStatus;
    return matchesSearch && matchesCategory && matchesStatus;
  });

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'active':
        return 'bg-green-100 text-green-800 border-green-200';
      case 'draft':
        return 'bg-yellow-100 text-yellow-800 border-yellow-200';
      case 'archived':
        return 'bg-gray-100 text-gray-800 border-gray-200';
      default:
        return 'bg-gray-100 text-gray-800 border-gray-200';
    }
  };

  return (
    <div className="p-3">
      <div className="w-full">
        {/* Header */}
        <div className="mb-3">
          <div className="flex items-center justify-between mb-2">
            <div className="flex items-center gap-3">
              <div>
                <h1 className="text-xl font-semibold text-gray-900">Workflow Automation</h1>
                <p className="text-gray-600">Design and manage automated business workflows</p>
              </div>
            </div>
            <div className="flex gap-3">
              <Link
                href="/workflow/approvals"
                className={buttonVariants({ variant: 'outline' })}
              >
                <CheckCircle />
                My Approvals
              </Link>
              <Link
                href="/workflow/designer"
                className={buttonVariants()}
              >
                <Plus />
                Create Workflow
              </Link>
            </div>
          </div>

          {/* Search and Filters */}
          <div className="flex gap-2">
            <div className="flex-1 relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
              <input
                type="text"
                placeholder="Search workflows..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="h-8 w-full pl-8 rounded border border-gray-300 px-2 text-sm"
              />
            </div>
            <select
              value={filterCategory}
              onChange={(e) => setFilterCategory(e.target.value)}
              className="h-8 rounded border border-gray-300 px-2 text-sm"
            >
              {categories.map(cat => (
                <option key={cat} value={cat}>
                  {cat === 'all' ? 'All Categories' : cat}
                </option>
              ))}
            </select>
            <select
              value={filterStatus}
              onChange={(e) => setFilterStatus(e.target.value)}
              className="h-8 rounded border border-gray-300 px-2 text-sm"
            >
              <option value="all">All Status</option>
              <option value="active">Active</option>
              <option value="draft">Draft</option>
              <option value="archived">Archived</option>
            </select>
          </div>
        </div>

        {isLoading && (
          <div className="mb-2 bg-white rounded-lg border border-gray-200 p-3 text-sm text-gray-500">
            Loading workflow templates...
          </div>
        )}
        {loadError && !isLoading && (
          <div className="mb-2 bg-red-50 rounded-lg border border-red-200 p-3 text-sm text-red-700">
            {loadError}
          </div>
        )}

        {/* Stats Cards */}
        <div className="grid grid-cols-1 md:grid-cols-4 gap-2 mb-2">
          <div className="bg-white rounded-lg border border-gray-200 p-3">
            <div className="flex items-center justify-between mb-2">
              <Workflow className="w-5 h-5 text-cyan-600" />
              <span className="text-xl font-semibold text-gray-900">{workflowTemplates.length}</span>
            </div>
            <p className="text-sm text-gray-600">Total Workflows</p>
          </div>

          <div className="bg-white rounded-lg border border-gray-200 p-3">
            <div className="flex items-center justify-between mb-2">
              <Play className="w-5 h-5 text-green-600" />
              <span className="text-xl font-semibold text-gray-900">
                {workflowTemplates.filter(w => w.status === 'active').length}
              </span>
            </div>
            <p className="text-sm text-gray-600">Active Workflows</p>
          </div>

          <div className="bg-white rounded-lg border border-gray-200 p-3">
            <div className="flex items-center justify-between mb-2">
              <Clock className="w-5 h-5 text-orange-600" />
              <span className="text-xl font-semibold text-gray-900">
                {workflowTemplates.reduce((sum, w) => sum + (Number(w.activeInstances) || 0), 0)}
              </span>
            </div>
            <p className="text-sm text-gray-600">Running Instances</p>
          </div>

          <div className="bg-white rounded-lg border border-gray-200 p-3">
            <div className="flex items-center justify-between mb-2">
              <CheckCircle className="w-5 h-5 text-blue-600" />
              <span className="text-xl font-semibold text-gray-900">{completed ?? '-'}</span>
            </div>
            <p className="text-sm text-gray-600">Approvals completed in 30 days</p>
          </div>
        </div>

        {/* Workflows Grid */}
        <div>
          <h2 className="text-base font-semibold text-gray-900 mb-2">Workflow Templates</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2">
            {filteredWorkflows.map((workflow) => (
              <div
                key={workflow.id}
                className="bg-white rounded-lg border border-gray-200 overflow-hidden"
              >
                <div className="p-3">
                  <div className="flex items-start justify-between mb-2">
                    <div className="flex-shrink-0 text-gray-400">
                      <GitBranch className="h-4 w-4" />
                    </div>
                    <span className={`px-1.5 py-0.5 rounded text-xs font-medium border ${getStatusColor(workflow.status)}`}>
                      {workflow.status}
                    </span>
                  </div>

                  <h3 className="text-sm font-semibold text-gray-900 mb-2">{workflow.name}</h3>
                  <p className="text-sm text-gray-600 mb-2">{workflow.description}</p>

                  <div className="space-y-2 mb-2">
                    <div className="flex items-center justify-between text-sm">
                      <span className="text-gray-600">Category</span>
                      <span className="font-medium text-gray-900">{workflow.category}</span>
                    </div>
                    <div className="flex items-center justify-between text-sm">
                      <span className="text-gray-600">Trigger</span>
                      <span className="font-medium text-gray-900">{workflow.triggerType}</span>
                    </div>
                    <div className="flex items-center justify-between text-sm">
                      <span className="text-gray-600">Steps</span>
                      <span className="font-medium text-gray-900">{workflow.steps}</span>
                    </div>
                    <div className="flex items-center justify-between text-sm">
                      <span className="text-gray-600">Active Instances</span>
                      <span className="font-medium text-cyan-600">{workflow.activeInstances}</span>
                    </div>
                  </div>

                  <div className="flex gap-2 pt-3 border-t border-gray-100">
                    <Button variant="outline" onClick={() => setViewing(workflow)} className="flex-1">
                      View
                    </Button>
                    <Button onClick={() => setEditing(workflow)} className="flex-1">
                      Edit
                    </Button>
                  </div>
                </div>
              </div>
            ))}
          </div>

          {filteredWorkflows.length === 0 && (
            <div className="text-center py-6 bg-white rounded-lg">
              <Workflow className="w-5 h-5 text-gray-400 mb-3" />
              <p className="text-gray-600">No workflows found matching your criteria</p>
            </div>
          )}
        </div>

        {/* Quick Links */}
        <div className="mt-3 grid grid-cols-1 md:grid-cols-2 gap-2">
          <Link
            href="/workflow/designer"
            className={cn(cardLink, 'flex items-center gap-2')}
          >
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-sm font-semibold mb-2">Workflow Designer</h3>
                <p className="text-gray-600">Create custom workflows with drag-and-drop interface</p>
              </div>
              <Settings className="w-5 h-5 opacity-50" />
            </div>
          </Link>

          <Link
            href="/workflow/approvals"
            className={cn(cardLink, 'flex items-center gap-2')}
          >
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-sm font-semibold mb-2">Pending Approvals</h3>
                <p className="text-gray-600">Review and approve workflow tasks assigned to you</p>
              </div>
              <Users className="w-5 h-5 opacity-50" />
            </div>
          </Link>
        </div>
      </div>
    {viewing && (
        <RecordDetailsDialog title={viewing.name} record={viewing as unknown as Record<string, unknown>} hide={['id']} onClose={() => setViewing(null)} />
      )}
      {editing && (
        <RecordFormDialog
          title={`Edit ${editing.name}`}
          fields={TEMPLATE_FIELDS}
          initial={editing as unknown as Record<string, unknown>}
          onClose={() => setEditing(null)}
          onSubmit={async (v) => {
            const r = await workflowConfigTemplateService.update(COMPANY_ID, editing.id, {
              name: String(v.name ?? '').trim(),
              description: String(v.description ?? ''),
              category: String(v.category ?? ''),
              triggerType: String(v.triggerType ?? ''),
              status: String(v.status ?? 'draft'),
            });
            setWorkflowTemplates((list) =>
              list.map((w) =>
                w.id === editing.id
                  ? {
                      ...w,
                      name: r?.name ?? w.name,
                      description: r?.description ?? '',
                      category: r?.category ?? '',
                      triggerType: r?.triggerType ?? '',
                      status: (r?.status ?? w.status) as WorkflowTemplate['status'],
                    }
                  : w,
              ),
            );
          }}
        />
      )}
    </div>
  );
}
