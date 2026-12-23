'use client';

import { Button } from '@/components/ui/button';
import { useRouter } from 'next/navigation';
import { ArrowLeft } from 'lucide-react';
import { AutomationRuleForm, ruleToForm } from '@/components/workflow/AutomationRuleForm';
import { workflowAutomationService } from '@/services/workflow-automation.service';

export default function CreateAutomationPage() {
  const router = useRouter();
  return (
    <div className="p-3 space-y-2 max-w-4xl">
      <div className="flex items-center gap-3">
        <Button variant="ghost" size="icon" onClick={() => router.push('/workflow/automation')} aria-label="Back">
          <ArrowLeft />
        </Button>
        <div>
          <h1 className="text-xl font-semibold text-gray-900">New automation</h1>
          <p className="text-sm text-gray-600">When an event happens, notify or email the people who hold the chosen roles.</p>
        </div>
      </div>
      <AutomationRuleForm
        initial={ruleToForm()}
        submitLabel="Create automation"
        onSubmit={async (value) => {
          const saved = await workflowAutomationService.create('', value);
          router.push(`/workflow/automation/view/${saved.id}`);
        }}
      />
    </div>
  );
}
