'use client';

import { Button } from '@/components/ui/button';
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
    <div className="p-3 space-y-2 max-w-4xl">
      <div className="flex items-center gap-3">
        <Button variant="ghost" size="icon" onClick={() => router.push(`/workflow/automation/view/${id}`)} aria-label="Back">
          <ArrowLeft />
        </Button>
        <h1 className="text-xl font-semibold text-gray-900">Edit automation</h1>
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
