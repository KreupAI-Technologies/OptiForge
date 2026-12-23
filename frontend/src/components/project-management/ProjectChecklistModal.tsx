'use client';

import { Button } from '@/components/ui/button';
import { dateTimeText, percentOf } from '@/lib/date-text';
import React, { useState } from 'react';
import {
    X,
    ChevronDown,
    ChevronRight,
    CheckCircle2,
    Circle,
    XCircle,
    AlertCircle,
    ClipboardList,
    Settings,
} from 'lucide-react';
import {
    ProjectChecklist,
    ChecklistPhase,
    ChecklistStep,
    ChecklistItemStatus,
    getChecklistStats,
    updateChecklistStep,
    getStatusIcon,
    getStatusLabel,
} from '@/lib/projectChecklistData';

// ============================================
// PROPS INTERFACES
// ============================================

interface ProjectChecklistModalProps {
    isOpen: boolean;
    onClose: () => void;
    checklist: ProjectChecklist;
    onChecklistChange: (checklist: ProjectChecklist) => void;
    readOnly?: boolean;
}

interface ChecklistConfirmationProps {
    checklist: ProjectChecklist;
    onOpenModal: () => void;
}

// ============================================
// PROJECT CHECKLIST MODAL
// Full-featured modal for viewing and editing the project checklist
// ============================================

export function ProjectChecklistModal({
    isOpen,
    onClose,
    checklist,
    onChecklistChange,
    readOnly = false,
}: ProjectChecklistModalProps) {
    const [expandedPhases, setExpandedPhases] = useState<Set<string>>(new Set(['phase-1']));

    if (!isOpen) return null;

    const stats = getChecklistStats(checklist);

    const togglePhase = (phaseId: string) => {
        const newExpanded = new Set(expandedPhases);
        if (newExpanded.has(phaseId)) {
            newExpanded.delete(phaseId);
        } else {
            newExpanded.add(phaseId);
        }
        setExpandedPhases(newExpanded);
    };

    const handleStatusChange = (phaseId: string, stepId: string, newStatus: ChecklistItemStatus) => {
        const updated = updateChecklistStep(checklist, phaseId, stepId, newStatus);
        onChecklistChange(updated);
    };

    const expandAll = () => {
        setExpandedPhases(new Set((checklist.phases ?? []).map(p => p.id)));
    };

    const collapseAll = () => {
        setExpandedPhases(new Set());
    };

    return (
        <div className="fixed inset-0 z-50 overflow-y-auto">
            <div className="fixed inset-0 bg-gray-950/40" onClick={onClose} />

            <div className="relative min-h-screen flex items-center justify-center p-3">
                <div className="relative bg-white rounded-lg w-full max-w-4xl max-h-[90vh] overflow-hidden flex flex-col">
                    {/* Header */}
                    <div className="px-3 py-3 border-b border-gray-200 bg-white text-gray-900">
                        <div className="flex items-center justify-between">
                            <div className="flex items-center gap-3">
                                <ClipboardList className="w-4 h-4" />
                                <div>
                                    <h2 className="text-base font-semibold">Project Workflow Checklist</h2>
                                    <p className="text-sm text-gray-600">
                                        {checklist.projectType} • {stats.totalPhases} Phases • {stats.applicableSteps} Steps
                                    </p>
                                </div>
                            </div>
                            <Button
                                variant="ghost"
                                size="icon"
                                onClick={onClose}
                            >
                                <X />
                            </Button>
                        </div>
                    </div>

                    {/* Summary Stats */}
                    <div className="px-3 py-2 bg-gray-50 border-b border-gray-200">
                        <div className="flex items-center justify-between">
                            <div className="flex items-center gap-3 text-sm">
                                <div className="flex items-center gap-2">
                                    <div className="w-3 h-3 rounded-full bg-blue-500" />
                                    <span className="text-gray-600">Required: <span className="font-semibold text-gray-900">{stats.requiredSteps}</span></span>
                                </div>
                                <div className="flex items-center gap-2">
                                    <div className="w-3 h-3 rounded-full bg-gray-300" />
                                    <span className="text-gray-600">Optional: <span className="font-semibold text-gray-900">{stats.optionalSteps}</span></span>
                                </div>
                                <div className="flex items-center gap-2">
                                    <div className="w-3 h-3 rounded-full bg-green-500" />
                                    <span className="text-gray-600">Completed: <span className="font-semibold text-gray-900">{stats.completedSteps}</span></span>
                                </div>
                                <div className="flex items-center gap-2">
                                    <div className="w-3 h-3 rounded-full bg-gray-200" />
                                    <span className="text-gray-600">N/A: <span className="font-semibold text-gray-900">{stats.notApplicableSteps}</span></span>
                                </div>
                            </div>
                            <div className="flex items-center gap-2">
                                <Button
                                    variant="ghost"
                                    size="sm"
                                    onClick={expandAll}
                                >
                                    Expand All
                                </Button>
                                <Button
                                    variant="ghost"
                                    size="sm"
                                    onClick={collapseAll}
                                >
                                    Collapse All
                                </Button>
                            </div>
                        </div>
                    </div>

                    {/* Phases List */}
                    <div className="flex-1 overflow-y-auto p-3 space-y-2">
                        {(checklist.phases ?? []).map((phase) => (
                            <PhaseCard
                                key={phase.id}
                                phase={phase}
                                isExpanded={expandedPhases.has(phase.id)}
                                onToggle={() => togglePhase(phase.id)}
                                onStatusChange={handleStatusChange}
                                readOnly={readOnly}
                            />
                        ))}
                    </div>

                    {/* Footer */}
                    <div className="px-3 py-3 border-t border-gray-200 bg-gray-50 flex items-center justify-between">
                        <p className="text-xs text-gray-500">
                            Last modified: {dateTimeText(checklist.lastModified)}
                        </p>
                        <div className="flex items-center gap-3">
                            <Button
                                variant="outline"
                                onClick={onClose}
                            >
                                {readOnly ? 'Close' : 'Cancel'}
                            </Button>
                            {!readOnly && (
                                <Button
                                    onClick={onClose}
                                >
                                    Save Changes
                                </Button>
                            )}
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
}

// ============================================
// PHASE CARD SUB-COMPONENT
// ============================================

interface PhaseCardProps {
    phase: ChecklistPhase;
    isExpanded: boolean;
    onToggle: () => void;
    onStatusChange: (phaseId: string, stepId: string, status: ChecklistItemStatus) => void;
    readOnly: boolean;
}

function PhaseCard({ phase, isExpanded, onToggle, onStatusChange, readOnly }: PhaseCardProps) {
    const completedCount = (phase.steps ?? []).filter(s => s.status === 'completed').length;
    const applicableCount = (phase.steps ?? []).filter(s => s.status !== 'not_applicable').length;
    const progress = applicableCount > 0 ? percentOf(completedCount, applicableCount) : 0;

    return (
        <div className="border border-gray-200 rounded-lg overflow-hidden">
            {/* Phase Header */}
            <Button
                variant="ghost"
                onClick={onToggle}
                className="w-full justify-between"
            >
                <div className="flex items-center gap-3">
                    <div className="flex items-center justify-center w-8 h-8 rounded-full bg-blue-100 text-blue-600 font-semibold text-sm">
                        {phase.phaseNumber}
                    </div>
                    <div className="text-left">
                        <h3 className="font-semibold text-gray-900">{phase.name}</h3>
                        <p className="text-xs text-gray-500">{phase.description}</p>
                    </div>
                </div>
                <div className="flex items-center gap-3">
                    {/* Progress Bar */}
                    <div className="flex items-center gap-2">
                        <div className="w-24 h-2 bg-gray-200 rounded-full overflow-hidden">
                            <div
                                className="h-full bg-green-500"
                                style={{ width: `${progress}%` }}
                            />
                        </div>
                        <span className="text-xs text-gray-500 w-12 text-right">
                            {completedCount}/{applicableCount}
                        </span>
                    </div>
                    {isExpanded ? (
                        <ChevronDown className="w-4 h-4 text-gray-400" />
                    ) : (
                        <ChevronRight className="w-4 h-4 text-gray-400" />
                    )}
                </div>
            </Button>

            {/* Phase Steps */}
            {isExpanded && (
                <div className="border-t border-gray-200 bg-gray-50 divide-y divide-gray-100">
                    {(phase.steps ?? []).map((step) => (
                        <StepRow
                            key={step.id}
                            step={step}
                            phaseId={phase.id}
                            onStatusChange={onStatusChange}
                            readOnly={readOnly}
                        />
                    ))}
                </div>
            )}
        </div>
    );
}

// ============================================
// STEP ROW SUB-COMPONENT
// ============================================

interface StepRowProps {
    step: ChecklistStep;
    phaseId: string;
    onStatusChange: (phaseId: string, stepId: string, status: ChecklistItemStatus) => void;
    readOnly: boolean;
}

function StepRow({ step, phaseId, onStatusChange, readOnly }: StepRowProps) {
    const statusInfo = getStatusIcon(step.status);
    const StatusIcon = statusInfo.icon;

    const statusOptions: ChecklistItemStatus[] = ['required', 'optional', 'not_applicable', 'completed'];

    return (
        <div className={`px-3 py-2 flex items-center justify-between ${step.status === 'not_applicable' ? 'opacity-50' : ''}`}>
            <div className="flex items-center gap-3">
                <div className={`p-1 rounded ${statusInfo.bg}`}>
                    <StatusIcon className={`w-4 h-4 ${statusInfo.color}`} />
                </div>
                <div>
                    <p className={`text-sm font-medium ${step.status === 'not_applicable' ? 'text-gray-400 line-through' : 'text-gray-900'}`}>
                        {step.name}
                    </p>
                    <p className="text-xs text-gray-500">{step.description}</p>
                </div>
            </div>

            {readOnly ? (
                <span className={`text-xs px-1.5 py-0.5 rounded ${statusInfo.bg} ${statusInfo.color}`}>
                    {getStatusLabel(step.status)}
                </span>
            ) : (
                <select
                    value={step.status}
                    onChange={(e) => onStatusChange(phaseId, step.id, e.target.value as ChecklistItemStatus)}
                    className="h-8 rounded border border-gray-300 px-2 text-sm"
                >
                    {statusOptions.map(status => (
                        <option key={status} value={status}>{getStatusLabel(status)}</option>
                    ))}
                </select>
            )}
        </div>
    );
}

// ============================================
// CHECKLIST CONFIRMATION COMPONENT
// Compact view for the Review step in the wizard
// ============================================

export function ChecklistConfirmation({ checklist, onOpenModal }: ChecklistConfirmationProps) {
    const stats = getChecklistStats(checklist);

    return (
        <div className="border border-gray-200 rounded-lg overflow-hidden bg-white">
            <div className="px-3 py-2 flex items-center justify-between">
                <div className="flex items-center gap-3">
                    <div className="flex-shrink-0 text-gray-400">
                        <ClipboardList className="h-4 w-4" />
                    </div>
                    <div>
                        <h4 className="font-semibold text-gray-900">Workflow Checklist</h4>
                        <p className="text-sm text-gray-600">
                            {stats.totalPhases} Phases • {stats.requiredSteps} Required Steps • {stats.optionalSteps} Optional
                        </p>
                    </div>
                </div>
                <Button
                    variant="outline"
                    size="sm"
                    type="button"
                    onClick={onOpenModal}
                >
                    <Settings />
                    View & Edit
                </Button>
            </div>

            {/* Phase Summary */}
            <div className="px-3 py-2 bg-white border-t border-gray-200">
                <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
                    {checklist.phases.slice(0, 4).map((phase) => {
                        const phaseSteps = (phase.steps ?? []).filter(s => s.status !== 'not_applicable').length;
                        return (
                            <div key={phase.id} className="flex items-center gap-2 text-sm">
                                <div className="w-6 h-6 rounded-full bg-blue-100 text-blue-600 flex items-center justify-center text-xs font-semibold">
                                    {phase.phaseNumber}
                                </div>
                                <span className="text-gray-700 truncate">{phase.name}</span>
                                <span className="text-xs text-gray-400">({phaseSteps})</span>
                            </div>
                        );
                    })}
                </div>
                {(checklist.phases ?? []).length > 4 && (
                    <p className="mt-2 text-xs text-gray-500">
                        + {(checklist.phases ?? []).length - 4} more phases
                    </p>
                )}
            </div>
        </div>
    );
}
