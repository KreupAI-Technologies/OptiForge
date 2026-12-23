'use client';

import { Button } from '@/components/ui/button';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  ArrowLeft,
  Save,
  Trash2,
  Play,
  Settings,
  Users,
  Clock,
  AlertCircle,
  Mail,
  MessageSquare,
  CheckSquare,
  Zap,
  Target,
} from 'lucide-react';
import { WorkflowService } from '@/services/workflow.service';

interface WorkflowStep {
    id: string;
    type: 'approval' | 'automation' | 'notification' | 'condition';
    name: string;
    description: string;
    /** `<field> <op> <value>`, joined by && or ||; the step runs only when it holds. */
    condition?: string;
    assigneeType?: 'user' | 'role' | 'manager' | 'requester';
    assigneeValue?: string;
    config?: any;
}

export default function CreateWorkflowTemplatePage() {
    const router = useRouter();
    const [formData, setFormData] = useState({
        name: '',
        description: '',
        category: 'approval',
        version: '1.0',
        tags: ''
    });

    const [steps, setSteps] = useState<WorkflowStep[]>([
        {
            id: '1',
            type: 'approval',
            name: 'Initial Review',
            description: 'First level manager approval',
            assigneeType: 'manager'
        }
    ]);

    const addStep = (type: WorkflowStep['type']) => {
        const newStep: WorkflowStep = {
            id: Date.now().toString(),
            type,
            name: `New ${type.charAt(0).toUpperCase() + type.slice(1)} Step`,
            description: '',
            assigneeType: type === 'approval' ? 'user' : undefined
        };
        setSteps([...steps, newStep]);
    };

    const removeStep = (id: string) => {
        setSteps(steps.filter(s => s.id !== id));
    };

    const updateStep = (id: string, updates: Partial<WorkflowStep>) => {
        setSteps(steps.map(s => s.id === id ? { ...s, ...updates } : s));
    };

    const [saving, setSaving] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (saving) return;
        if (!formData.name.trim()) {
            setError('Template name is required.');
            return;
        }
        if (steps.length === 0) {
            setError('Add at least one workflow step.');
            return;
        }
        setSaving(true);
        setError(null);
        try {
            await WorkflowService.createTemplate({
                name: formData.name,
                description: formData.description,
                category: formData.category,
                tags: formData.tags
                    .split(',')
                    .map((t) => t.trim())
                    .filter(Boolean),
                steps: steps.map((s, i) => ({ ...s, order: i + 1 })),
            } as any);
            router.push('/workflow/templates');
        } catch (err) {
            setError(
                err instanceof Error
                    ? `Failed to create workflow template: ${err.message}`
                    : 'Failed to create workflow template.',
            );
        } finally {
            setSaving(false);
        }
    };

    return (
        <div className="h-[calc(100vh-64px)] flex flex-col overflow-hidden text-sm font-medium">
            {/* Header */}
            <div className="px-3 py-2 bg-white border-b border-gray-200 flex-shrink-0">
                <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                        <Button
                            variant="ghost"
                            size="icon"
                            onClick={() => router.back()}
                        >
                            <ArrowLeft />
                        </Button>
                        <div className="flex items-center gap-3">
                            <div>
                                <h1 className="text-xl font-semibold text-gray-900 leading-none">Create Workflow Template</h1>
                                <p className="text-gray-500 text-xs font-semibold mt-1">
                                    Design a new reusable business process workflow
                                </p>
                            </div>
                        </div>
                    </div>
                    <div className="flex items-center gap-3">
                        <Button
                            variant="outline"
                            onClick={() => router.back()}
                            disabled={saving}
                        >
                            Cancel
                        </Button>
                        <Button
                            onClick={handleSubmit}
                            disabled={saving}
                        >
                            <Save />
                            {saving ? 'Saving…' : 'Save Template'}
                        </Button>
                    </div>
                </div>
            </div>

            <div className="flex-1 overflow-hidden flex">
                {/* Left Side: Configuration */}
                <div className="w-1/3 border-r border-gray-200 bg-white overflow-y-auto p-3 space-y-3">
                    {error && (
                        <div className="flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
                            <AlertCircle className="h-4 w-4" />
                            {error}
                        </div>
                    )}
                    <div className="space-y-2">
                        <h3 className="text-sm font-semibold text-gray-900 flex items-center gap-2 capitalize">
                             Basic Details
                        </h3>
                        <div className="space-y-3">
                            <div>
                                <label className="block text-xs font-semibold text-gray-500 mb-1">Template Name</label>
                                <input
                                    type="text"
                                    value={formData.name}
                                    onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                                    placeholder="e.g., Multi-level PO Approval"
                                    className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                                />
                            </div>
                            <div>
                                <label className="block text-xs font-semibold text-gray-500 mb-1">Description</label>
                                <textarea
                                    value={formData.description}
                                    onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                                    placeholder="Describe the purpose of this workflow..."
                                    rows={3}
                                    className="py-1.5 w-full rounded border border-gray-300 px-2 text-sm"
                                />
                            </div>
                            <div className="grid grid-cols-2 gap-2">
                                <div>
                                    <label className="block text-xs font-semibold text-gray-500 mb-1">Category</label>
                                    <select
                                        value={formData.category}
                                        onChange={(e) => setFormData({ ...formData, category: e.target.value })}
                                        className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                                    >
                                        <option value="approval">Approval</option>
                                        <option value="automation">Automation</option>
                                        <option value="notification">Notification</option>
                                        <option value="custom">Custom</option>
                                    </select>
                                </div>
                                <div>
                                    <label className="block text-xs font-semibold text-gray-500 mb-1">Initial Version</label>
                                    <input
                                        type="text"
                                        value={formData.version}
                                        onChange={(e) => setFormData({ ...formData, version: e.target.value })}
                                        className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                                    />
                                </div>
                            </div>
                            <div>
                                <label className="block text-xs font-semibold text-gray-500 mb-1">Tags (comma separated)</label>
                                <input
                                    type="text"
                                    value={formData.tags}
                                    onChange={(e) => setFormData({ ...formData, tags: e.target.value })}
                                    placeholder="finance, procurement, critical"
                                    className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                                />
                            </div>
                        </div>
                    </div>

                    <div className="pt-3 border-t border-gray-100">
                        <h3 className="text-sm font-semibold text-gray-900 mb-2 flex items-center gap-2 capitalize">
                             Add Workflow Steps
                        </h3>
                        <div className="grid grid-cols-2 gap-2">
                            <button
                                type="button"
                                onClick={() => addStep('approval')}
                                className="flex flex-col items-center gap-2 p-3 border border-gray-100 bg-gray-50 rounded-lg hover:border-orange-200 hover:bg-orange-50 group"
                            >
                                <CheckSquare className="w-4 h-4 text-blue-600" />
                                <span className="text-xs font-semibold">Approval</span>
                            </button>
                            <button
                                type="button"
                                onClick={() => addStep('automation')}
                                className="flex flex-col items-center gap-2 p-3 border border-gray-100 bg-gray-50 rounded-lg hover:border-orange-200 hover:bg-orange-50 group"
                            >
                                <Zap className="w-4 h-4 text-green-600" />
                                <span className="text-xs font-semibold">Automation</span>
                            </button>
                            <button
                                type="button"
                                onClick={() => addStep('notification')}
                                className="flex flex-col items-center gap-2 p-3 border border-gray-100 bg-gray-50 rounded-lg hover:border-orange-200 hover:bg-orange-50 group"
                            >
                                <Mail className="w-4 h-4 text-purple-600" />
                                <span className="text-xs font-semibold">Notify</span>
                            </button>
                            <button
                                type="button"
                                onClick={() => addStep('condition')}
                                className="flex flex-col items-center gap-2 p-3 border border-gray-100 bg-gray-50 rounded-lg hover:border-orange-200 hover:bg-orange-50 group"
                            >
                                <Target className="w-4 h-4 text-orange-600" />
                                <span className="text-xs font-semibold">Condition</span>
                            </button>
                        </div>
                    </div>
                </div>

                {/* Right Side: Builder View */}
                <div className="flex-1 bg-gray-100 overflow-y-auto p-3">
                    <div className="max-w-2xl space-y-3">
                        {/* Start Node */}
                        <div className="flex flex-col items-center">
                            <div className="flex-shrink-0 text-gray-400">
                                <Play className="h-4 w-4" />
                            </div>
                            <p className="text-xs font-semibold mt-2 text-gray-400">Workflow Triggered</p>
                            <div className="w-px h-8 bg-gray-300 mt-2"></div>
                        </div>

                        {/* Steps Nodes */}
                        {steps.map((step, index) => (
                            <div key={step.id} className="relative flex flex-col items-center">
                                <div className="w-full bg-white rounded-lg border border-gray-200 group overflow-hidden">
                                    <div className="flex">
                                        <div className={`w-2 flex-shrink-0 ${step.type === 'approval' ? 'bg-blue-500' :
                                                step.type === 'automation' ? 'bg-green-500' :
                                                    step.type === 'notification' ? 'bg-purple-500' : 'bg-orange-500'
                                            }`}></div>
                                        <div className="flex-1 p-3">
                                            <div className="flex items-center justify-between mb-3">
                                                <div className="flex items-center gap-3">
                                                    <span className="flex items-center justify-center w-6 h-6 rounded-lg bg-gray-100 text-xs font-semibold">
                                                        {index + 1}
                                                    </span>
                                                    <input
                                                        type="text"
                                                        value={step.name}
                                                        onChange={(e) => updateStep(step.id, { name: e.target.value })}
                                                        className="bg-transparent font-semibold text-gray-900 border-b border-transparent transition-colors"
                                                    />
                                                </div>
                                                <Button
                                                    variant="ghost"
                                                    size="icon"
                                                    onClick={() => removeStep(step.id)}
                                                >
                                                    <Trash2 />
                                                </Button>
                                            </div>

                                            <div className="grid grid-cols-2 gap-2">
                                                <div>
                                                    <label className="block text-xs font-semibold text-gray-400 mb-1.5">Description</label>
                                                    <input
                                                        type="text"
                                                        value={step.description}
                                                        onChange={(e) => updateStep(step.id, { description: e.target.value })}
                                                        placeholder="Optional step details..."
                                                        className="w-full px-3 py-1.5 bg-gray-50 border-none rounded text-xs"
                                                    />
                                                </div>
                                                {step.type === 'approval' && (
                                                    <div>
                                                        <label className="block text-xs font-semibold text-gray-400 mb-1.5">Assign To</label>
                                                        <select
                                                            value={step.assigneeType}
                                                            onChange={(e) => updateStep(step.id, { assigneeType: e.target.value as any })}
                                                            className="w-full px-3 py-1.5 bg-gray-50 border-none rounded text-xs"
                                                        >
                                                            <option value="user">Specific User</option>
                                                            <option value="role">Role</option>
                                                            <option value="manager">Direct Manager</option>
                                                            <option value="requester">Requester</option>
                                                        </select>
                                                    </div>
                                                )}
                                                {step.type === 'condition' && (
                                                    <div>
                                                        <label className="block text-xs font-semibold text-gray-400 mb-1.5">Criteria</label>
                                                        <input
                                                            type="text"
                                                            value={step.condition ?? ''}
                                                            onChange={(e) => updateStep(step.id, { condition: e.target.value })}
                                                            placeholder="e.g., amount > 5000"
                                                            className="w-full px-3 py-1.5 bg-gray-50 border-none rounded text-xs"
                                                        />
                                                    </div>
                                                )}
                                            </div>
                                        </div>
                                    </div>
                                </div>
                                {index < steps.length - 1 && (
                                    <div className="w-px h-8 bg-gray-300"></div>
                                )}
                            </div>
                        ))}

                        {/* End Node */}
                        <div className="flex flex-col items-center">
                            <div className="w-px h-8 bg-gray-300"></div>
                            <div className="w-10 h-10 bg-white border-4 border-gray-900 rounded-full flex items-center justify-center">
                                <div className="w-3 h-3 bg-gray-900 rounded-sm"></div>
                            </div>
                            <p className="text-xs font-semibold mt-2 text-gray-400">Workflow Ends</p>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
}
