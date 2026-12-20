'use client';

import { use, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowLeft } from 'lucide-react';
import { AutomationRuleForm, ruleToForm, type RuleFormValue } from '@/components/workflow/AutomationRuleForm';
import { automationError, workflowAutomationService } from '@/services/workflow-automation.service';

export default function EditAutomationPage({ params: paramsPromise }: { params: Promise<{ id: string }> }) {
  const { id } = use(paramsPromise);
  const router = useRouter();
  const [initial, setInitial] = useState<RuleFormValue | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    workflowAutomationService
      .findOne('', id)
      .then((r) => setInitial(ruleToForm(r)))
      .catch((e) => setError(automationError(e)));
  }, [id]);

  return (
    <div className="w-full px-3 py-2 space-y-4 max-w-4xl">
      <div className="flex items-center gap-3">
        <button onClick={() => router.push(`/workflow/automation/view/${id}`)} className="p-2 hover:bg-gray-100 rounded-lg" aria-label="Back">
          <ArrowLeft className="w-5 h-5" />
        </button>
        <h1 className="text-2xl font-bold text-gray-900">Edit automation</h1>
      </div>
      {error && <div className="p-3 rounded-lg border border-red-200 bg-red-50 text-sm text-red-700">{error}</div>}
      {!initial && !error && <div className="text-sm text-gray-500">Loading…</div>}
      {initial && (
        <AutomationRuleForm
          initial={initial}
          submitLabel="Save changes"
          onSubmit={async (value) => {
            await workflowAutomationService.update('', id, value);
            router.push(`/workflow/automation/view/${id}`);
          }}
        />
      )}
    </div>
  );
}
