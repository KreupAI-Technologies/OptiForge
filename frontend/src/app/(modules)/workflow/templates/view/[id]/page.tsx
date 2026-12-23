'use client';
import { Button } from '@/components/ui/button';
import { use } from 'react';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowLeft, Edit, GitBranch, Activity, Clock, Users, Calendar, AlertCircle, CheckCircle } from 'lucide-react';
import { WorkflowService, type WorkflowTemplate } from '@/services/workflow.service';

export default function WorkflowTemplateViewPage({ params: paramsPromise }: { params: Promise<{ id: string }> }) {
  const params = use(paramsPromise);
  const router = useRouter();
  const [template, setTemplate] = useState<WorkflowTemplate | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [notFound, setNotFound] = useState(false);

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      setIsLoading(true);
      setLoadError(null);
      setNotFound(false);
      try {
        const t = await WorkflowService.getTemplateById(params.id);
        if (cancelled) return;
        if (!t) {
          setNotFound(true);
          return;
        }
        setTemplate(t);
      } catch (err) {
        if (!cancelled) {
          const msg = err instanceof Error ? err.message : 'Failed to load workflow template';
          if (/not found/i.test(msg)) setNotFound(true);
          else setLoadError(msg);
        }
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    };
    load();
    return () => {
      cancelled = true;
    };
  }, [params.id]);

  const steps = Array.isArray(template?.steps) ? template!.steps : [];

  return (
    <div className="h-[calc(100vh-64px)] flex flex-col overflow-hidden">
      <div className="px-3 py-2 bg-white border-b border-gray-200 flex-shrink-0">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-3">
            <Button
              variant="ghost"
              size="icon"
              onClick={() => router.back()}
            >
              <ArrowLeft />
            </Button>
            <div>
              <h1 className="text-xl font-semibold text-gray-900">
                {template?.name || 'Workflow Template'}
              </h1>
              <p className="text-gray-500 text-xs font-semibold leading-none">
                Template detail
              </p>
            </div>
          </div>
          {template && (
            <Button
              onClick={() => router.push(`/workflow/templates/edit/${params.id}`)}
            >
              <Edit />
              Edit
            </Button>
          )}
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-3 space-y-2">
        {isLoading && (
          <div className="flex items-center gap-2 rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-sm text-blue-700">
            <div className="h-4 w-4 animate-spin rounded-full border-2 border-blue-300 border-t-blue-600" />
            Loading workflow template…
          </div>
        )}
        {loadError && !isLoading && (
          <div className="flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
            <AlertCircle className="h-4 w-4" />
            {loadError}
          </div>
        )}
        {notFound && !isLoading && (
          <div className="rounded-lg border border-gray-200 bg-gray-50 px-3 py-2 text-sm text-gray-600">
            Workflow template not found.
          </div>
        )}

        {template && !isLoading && (
          <>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
              <div className="bg-white p-3 rounded-lg border border-gray-100">
                <p className="text-xs font-semibold text-gray-400">Steps</p>
                <p className="text-xl font-semibold text-gray-900 mt-1 flex items-center gap-2">
                  <GitBranch className="w-4 h-4 text-blue-600" />
                  {steps.length}
                </p>
              </div>
              <div className="bg-white p-3 rounded-lg border border-gray-100">
                <p className="text-xs font-semibold text-gray-400">Instances</p>
                <p className="text-xl font-semibold text-purple-600 mt-1 flex items-center gap-2">
                  <Activity className="w-4 h-4" />
                  {Number(template.instanceCount ?? 0)}
                </p>
              </div>
              <div className="bg-white p-3 rounded-lg border border-gray-100">
                <p className="text-xs font-semibold text-gray-400">Version</p>
                <p className="text-xl font-semibold text-gray-900 mt-1">v{template.version ?? 1}</p>
              </div>
              <div className="bg-white p-3 rounded-lg border border-gray-100">
                <p className="text-xs font-semibold text-gray-400">Status</p>
                <p className="text-xl font-semibold text-green-600 mt-1 flex items-center gap-2">
                  <CheckCircle className="w-4 h-4" />
                  {String(template.status ?? '')}
                </p>
              </div>
            </div>

            <div className="bg-white rounded-lg border border-gray-100 p-3 space-y-2">
              <h2 className="text-base font-semibold text-gray-900">Details</h2>
              <p className="text-sm text-gray-600">{template.description || 'No description.'}</p>
              <div className="grid grid-cols-2 md:grid-cols-4 gap-2 pt-2">
                <div>
                  <p className="text-xs text-gray-500">Code</p>
                  <p className="text-sm font-medium text-gray-900">{template.code || '—'}</p>
                </div>
                <div>
                  <p className="text-xs text-gray-500">Category</p>
                  <p className="text-sm font-medium text-gray-900">{template.category || '—'}</p>
                </div>
                <div>
                  <p className="text-xs text-gray-500">Trigger</p>
                  <p className="text-sm font-medium text-gray-900">{template.triggerType || '—'}</p>
                </div>
                <div>
                  <p className="text-xs text-gray-500">Entity Type</p>
                  <p className="text-sm font-medium text-gray-900">{template.entityType || '—'}</p>
                </div>
                <div className="flex items-center gap-1 text-xs text-gray-500">
                  <Users className="h-3 w-3" />
                  <span>Created by {template.createdBy || 'Unknown'}</span>
                </div>
                <div className="flex items-center gap-1 text-xs text-gray-500">
                  <Calendar className="h-3 w-3" />
                  <span>
                    Updated{' '}
                    {template.updatedAt
                      ? new Date(template.updatedAt).toISOString().split('T')[0]
                      : '—'}
                  </span>
                </div>
              </div>
            </div>

            <div className="bg-white rounded-lg border border-gray-100">
              <div className="p-3 border-b border-gray-100">
                <h2 className="text-base font-semibold text-gray-900">Workflow Steps</h2>
              </div>
              {steps.length === 0 ? (
                <div className="px-3 py-6 text-center text-sm text-gray-500">
                  <Clock className="h-5 w-5 text-gray-300 mx-auto mb-2" />
                  This template has no steps defined.
                </div>
              ) : (
                <div className="divide-y divide-gray-100">
                  {steps.map((step, index) => (
                    <div key={step.id ?? index} className="flex items-start gap-3 p-3">
                      <div className="w-8 h-8 rounded-full bg-blue-100 text-blue-700 flex items-center justify-center text-sm font-semibold flex-shrink-0">
                        {step.order ?? index + 1}
                      </div>
                      <div className="flex-1">
                        <div className="flex items-center gap-2 mb-1">
                          <h3 className="text-sm font-semibold text-gray-900">{step.name}</h3>
                          {step.type && (
                            <span className="px-1.5 py-0.5 text-xs font-semibold rounded bg-gray-100 text-gray-600">
                              {String(step.type)}
                            </span>
                          )}
                        </div>
                        {step.description && (
                          <p className="text-sm text-gray-600 mb-1">{step.description}</p>
                        )}
                        <p className="text-xs text-gray-500">
                          Assignee: {step.assigneeName || step.assigneeId || step.assigneeType || '—'}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
