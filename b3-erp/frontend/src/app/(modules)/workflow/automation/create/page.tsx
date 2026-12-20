'use client';

import { useRouter } from 'next/navigation';
import { ArrowLeft } from 'lucide-react';
import { AutomationRuleForm, ruleToForm } from '@/components/workflow/AutomationRuleForm';
import { workflowAutomationService } from '@/services/workflow-automation.service';

export default function CreateAutomationPage() {
  const router = useRouter();
  return (
    <div className="w-full px-3 py-2 space-y-4 max-w-4xl">
      <div className="flex items-center gap-3">
        <button onClick={() => router.push('/workflow/automation')} className="p-2 hover:bg-gray-100 rounded-lg" aria-label="Back">
          <ArrowLeft className="w-5 h-5" />
        </button>
        <div>
          <h1 className="text-2xl font-bold text-gray-900">New automation</h1>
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
