'use client';

import { Button } from '@/components/ui/button';
import React, { useState } from 'react';
import {
  Play,
  Pause,
  Plus,
  Trash2,
  Edit,
  GitBranch,
  Clock,
  Filter,
  Send,
  Bell,
  UserPlus,
  Tag,
  CheckCircle,
  AlertCircle,
  Zap,
  Settings,
  Save,
  Eye,
} from 'lucide-react';

export type TriggerType = 'record_created' | 'record_updated' | 'field_changed' | 'time_based' | 'manual';
export type ActionType = 'send_email' | 'create_task' | 'assign_user' | 'update_field' | 'notify' | 'webhook' | 'add_tag';
export type ConditionOperator = 'equals' | 'not_equals' | 'contains' | 'greater_than' | 'less_than' | 'is_empty' | 'is_not_empty';

export interface WorkflowCondition {
  id: string;
  field: string;
  operator: ConditionOperator;
  value: string;
  logicOperator?: 'AND' | 'OR';
}

export interface WorkflowAction {
  id: string;
  type: ActionType;
  config: Record<string, any>;
  delay?: number; // minutes
}

export interface WorkflowTrigger {
  type: TriggerType;
  config?: Record<string, any>;
}

export interface Workflow {
  id: string;
  name: string;
  description?: string;
  trigger: WorkflowTrigger;
  conditions: WorkflowCondition[];
  actions: WorkflowAction[];
  status: 'active' | 'inactive' | 'draft';
  createdAt: string;
  lastRun?: string;
  runCount?: number;
}

export interface WorkflowBuilderProps {
  workflow?: Workflow;
  onSave?: (workflow: Workflow) => void;
  onTest?: (workflow: Workflow) => void;
  onCancel?: () => void;
  availableFields?: { name: string; label: string; type: string }[];
  availableUsers?: { id: string; name: string }[];
  className?: string;
}

export const WorkflowBuilder: React.FC<WorkflowBuilderProps> = ({
  workflow: initialWorkflow,
  onSave,
  onTest,
  onCancel,
  availableFields = [],
  availableUsers = [],
  className = '',
}) => {
  const [workflow, setWorkflow] = useState<Workflow>(
    initialWorkflow || {
      id: '',
      name: 'New Workflow',
      trigger: { type: 'record_created' },
      conditions: [],
      actions: [],
      status: 'draft',
      createdAt: new Date().toISOString(),
    }
  );

  const [showTriggerConfig, setShowTriggerConfig] = useState(false);
  const [showActionConfig, setShowActionConfig] = useState<string | null>(null);
  const [showActionPicker, setShowActionPicker] = useState(false);

  const triggerTypes = [
    { value: 'record_created', label: 'Record Created', icon: Plus },
    { value: 'record_updated', label: 'Record Updated', icon: Edit },
    { value: 'field_changed', label: 'Field Changed', icon: AlertCircle },
    { value: 'manual', label: 'Manual (Run now)', icon: Play },
  ];

  const actionTypes = [
    { value: 'send_email', label: 'Send Email', icon: Send },
    { value: 'create_task', label: 'Create Task', icon: CheckCircle },
    { value: 'assign_user', label: 'Assign to User', icon: UserPlus },
    { value: 'update_field', label: 'Update Field', icon: Edit },
    { value: 'add_tag', label: 'Add Tag', icon: Tag },
  ];

  const conditionOperators = [
    { value: 'equals', label: 'Equals' },
    { value: 'not_equals', label: 'Not Equals' },
    { value: 'contains', label: 'Contains' },
    { value: 'greater_than', label: 'Greater Than' },
    { value: 'less_than', label: 'Less Than' },
    { value: 'is_empty', label: 'Is Empty' },
    { value: 'is_not_empty', label: 'Is Not Empty' },
  ];

  const handleAddCondition = () => {
    setWorkflow({
      ...workflow,
      conditions: [
        ...workflow.conditions,
        {
          id: `cond-${Date.now()}`,
          field: availableFields[0]?.name || '',
          operator: 'equals',
          value: '',
        },
      ],
    });
  };

  const handleUpdateCondition = (id: string, updates: Partial<WorkflowCondition>) => {
    setWorkflow({
      ...workflow,
      conditions: (workflow.conditions ?? []).map((c) => (c.id === id ? { ...c, ...updates } : c)),
    });
  };

  const handleRemoveCondition = (id: string) => {
    setWorkflow({
      ...workflow,
      conditions: (workflow.conditions ?? []).filter((c) => c.id !== id),
    });
  };

  const handleAddAction = (type: ActionType) => {
    setWorkflow({
      ...workflow,
      actions: [
        ...workflow.actions,
        {
          id: `action-${Date.now()}`,
          type,
          config: {},
        },
      ],
    });
    setShowActionPicker(false);
  };

  const setActionConfig = (action: WorkflowAction, key: string, value: unknown) =>
    handleUpdateAction(action.id, { config: { ...action.config, [key]: value } });

  const handleUpdateAction = (id: string, updates: Partial<WorkflowAction>) => {
    setWorkflow({
      ...workflow,
      actions: (workflow.actions ?? []).map((a) => (a.id === id ? { ...a, ...updates } : a)),
    });
  };

  const handleRemoveAction = (id: string) => {
    setWorkflow({
      ...workflow,
      actions: (workflow.actions ?? []).filter((a) => a.id !== id),
    });
  };

  const getTriggerIcon = (type: TriggerType) => {
    const trigger = triggerTypes.find((t) => t.value === type);
    return trigger ? trigger.icon : Play;
  };

  const getActionIcon = (type: ActionType) => {
    const action = actionTypes.find((a) => a.value === type);
    return action ? action.icon : Zap;
  };

  return (
    <div className={`bg-white rounded-lg border border-gray-200 ${className}`}>
      {/* Header */}
      <div className="p-3 border-b border-gray-200">
        <div className="flex items-center justify-between">
          <div className="flex-1">
            <input
              type="text"
              value={workflow.name}
              onChange={(e) => setWorkflow({ ...workflow, name: e.target.value })}
              className="text-xl font-semibold text-gray-900 bg-transparent border-0 px-0"
              placeholder="Workflow Name"
            />
            <textarea
              value={workflow.description || ''}
              onChange={(e) => setWorkflow({ ...workflow, description: e.target.value })}
              className="mt-2 w-full text-sm text-gray-600 bg-transparent border-0 px-0 resize-none"
              placeholder="Add a description..."
              rows={2}
            />
          </div>
          <div className="flex items-center space-x-2">
            <Button
              variant="outline"
              onClick={() => onTest && onTest(workflow)}
            >
              <Play />
              <span>Test</span>
            </Button>
            <Button
              onClick={() => onSave && onSave(workflow)}
            >
              <Save />
              <span>Save</span>
            </Button>
          </div>
        </div>

        {/* Status Badge */}
        <div className="mt-3 flex items-center space-x-2">
          <span
            className={`px-1.5 py-0.5 rounded text-xs font-semibold ${
              workflow.status === 'active'
                ? 'bg-green-100 text-green-700'
                : workflow.status === 'inactive'
                ? 'bg-gray-100 text-gray-700'
                : 'bg-yellow-100 text-yellow-700'
            }`}
          >
            {(workflow.status ?? '').toUpperCase()}
          </span>
          <select
            value={workflow.status}
            onChange={(e) => setWorkflow({ ...workflow, status: e.target.value as Workflow['status'] })}
            aria-label="Workflow status"
            className="h-8 rounded border border-gray-300 px-2 text-sm"
          >
            <option value="draft">Draft</option>
            <option value="active">Active (runs automatically)</option>
            <option value="inactive">Inactive</option>
          </select>
          {workflow.runCount !== undefined && (
            <span className="text-xs text-gray-600">Executed {workflow.runCount} times</span>
          )}
        </div>
      </div>

      {/* Workflow Builder */}
      <div className="p-3">
        <div className="space-y-2">
          {/* Trigger Section */}
          <div>
            <div className="flex items-center space-x-2 mb-2">
              <div className="w-8 h-8 rounded-full bg-blue-100 flex items-center justify-center">
                <span className="text-sm font-semibold text-blue-700">1</span>
              </div>
              <h3 className="text-sm font-semibold text-gray-900">When this happens</h3>
            </div>

            <div className="ml-12 bg-white rounded-lg border-2 border-blue-200 p-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center space-x-3">
                  {React.createElement(getTriggerIcon(workflow.trigger.type), {
                    className: 'h-5 w-5 text-blue-600',
                  })}
                  <div>
                    <p className="font-semibold text-gray-900">
                      {triggerTypes.find((t) => t.value === workflow.trigger.type)?.label}
                    </p>
                    <p className="text-sm text-gray-600">Trigger this workflow</p>
                  </div>
                </div>
                <Button
                  variant="ghost"
                  size="icon"
                  onClick={() => setShowTriggerConfig(!showTriggerConfig)}
                >
                  <Settings />
                </Button>
              </div>

              {showTriggerConfig && (
                <div className="mt-3 pt-3 border-t border-blue-200">
                  <div className="grid grid-cols-2 gap-2">
                    {triggerTypes.map((trigger) => (
                      <button
                        key={trigger.value}
                        onClick={() =>
                          setWorkflow({
                            ...workflow,
                            trigger: { type: trigger.value as TriggerType },
                          })
                        }
                        className={`p-3 rounded-lg border-2 text-left ${
                          workflow.trigger.type === trigger.value
                            ? 'border-blue-500 bg-blue-50'
                            : 'border-gray-200 hover:border-gray-300 bg-white'
                        }`}
                      >
                        <div className="flex items-center space-x-2">
                          {React.createElement(trigger.icon, { className: 'h-4 w-4' })}
                          <span className="font-medium">{trigger.label}</span>
                        </div>
                      </button>
                    ))}
                  </div>
                  {workflow.trigger.type === 'field_changed' && (
                    <label className="block mt-3 text-sm text-gray-700">
                      Field
                      <select
                        value={workflow.trigger.config?.field ?? ''}
                        onChange={(e) =>
                          setWorkflow({ ...workflow, trigger: { type: 'field_changed', config: { field: e.target.value } } })
                        }
                        className="h-8 mt-1 w-full rounded border border-gray-300 px-2 text-sm"
                      >
                        <option value="">Any field</option>
                        {availableFields.map((f) => (
                          <option key={f.name} value={f.name}>{f.label}</option>
                        ))}
                      </select>
                    </label>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* Conditions Section */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <div className="flex items-center space-x-2">
                <div className="w-8 h-8 rounded-full bg-purple-100 flex items-center justify-center">
                  <span className="text-sm font-semibold text-purple-700">2</span>
                </div>
                <h3 className="text-sm font-semibold text-gray-900">Only if these conditions match</h3>
                <span className="text-xs text-gray-500">(Optional)</span>
              </div>
              <Button
                size="sm"
                onClick={handleAddCondition}
              >
                <Plus />
                <span>Add Condition</span>
              </Button>
            </div>

            {(workflow.conditions ?? []).length > 0 ? (
              <div className="ml-12 space-y-3">
                {(workflow.conditions ?? []).map((condition, index) => (
                  <div key={condition.id}>
                    {index > 0 && (
                      <div className="flex items-center space-x-2 my-2">
                        <button
                          onClick={() =>
                            handleUpdateCondition(condition.id, {
                              logicOperator: condition.logicOperator === 'AND' ? 'OR' : 'AND',
                            })
                          }
                          className={`px-1.5 py-0.5 rounded text-xs font-semibold ${
                            condition.logicOperator === 'OR'
                              ? 'bg-orange-100 text-orange-700'
                              : 'bg-purple-100 text-purple-700'
                          }`}
                        >
                          {condition.logicOperator || 'AND'}
                        </button>
                      </div>
                    )}

                    <div className="bg-purple-50 rounded-lg border border-purple-200 p-3">
                      <div className="flex items-center space-x-3">
                        <Filter className="h-4 w-4 text-purple-600 flex-shrink-0" />
                        <select
                          value={condition.field}
                          onChange={(e) =>
                            handleUpdateCondition(condition.id, { field: e.target.value })
                          }
                          className="h-8 flex-1 rounded border border-gray-300 px-2 text-sm"
                        >
                          {availableFields.map((field) => (
                            <option key={field.name} value={field.name}>
                              {field.label}
                            </option>
                          ))}
                        </select>
                        <select
                          value={condition.operator}
                          onChange={(e) =>
                            handleUpdateCondition(condition.id, {
                              operator: e.target.value as ConditionOperator,
                            })
                          }
                          className="h-8 rounded border border-gray-300 px-2 text-sm"
                        >
                          {conditionOperators.map((op) => (
                            <option key={op.value} value={op.value}>
                              {op.label}
                            </option>
                          ))}
                        </select>
                        {!['is_empty', 'is_not_empty'].includes(condition.operator) && (
                          <input
                            type="text"
                            value={condition.value}
                            onChange={(e) =>
                              handleUpdateCondition(condition.id, { value: e.target.value })
                            }
                            placeholder="Value"
                            className="h-8 flex-1 rounded border border-gray-300 px-2 text-sm"
                          />
                        )}
                        <Button
                          variant="ghost"
                          size="icon"
                          onClick={() => handleRemoveCondition(condition.id)}
                          className="text-red-700"
                        >
                          <Trash2 />
                        </Button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="ml-12 bg-gray-50 rounded-lg border-2 border-dashed border-gray-300 p-3 text-center">
                <Filter className="h-5 w-5 text-gray-400 mb-2" />
                <p className="text-sm text-gray-600">No conditions added</p>
                <p className="text-xs text-gray-500 mt-1">Workflow will run for all matching triggers</p>
              </div>
            )}
          </div>

          {/* Actions Section */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <div className="flex items-center space-x-2">
                <div className="w-8 h-8 rounded-full bg-green-100 flex items-center justify-center">
                  <span className="text-sm font-semibold text-green-700">3</span>
                </div>
                <h3 className="text-sm font-semibold text-gray-900">Do these actions</h3>
              </div>
            </div>

            {(workflow.actions ?? []).length > 0 ? (
              <div className="ml-12 space-y-3">
                {(workflow.actions ?? []).map((action, index) => {
                  const actionType = actionTypes.find((a) => a.value === action.type);
                  const ActionIcon = actionType?.icon || Zap;

                  return (
                    <div key={action.id}>

                      <div className="bg-green-50 rounded-lg border border-green-200 p-3">
                        <div className="flex items-center justify-between mb-2">
                          <div className="flex items-center space-x-3">
                            <ActionIcon className="h-4 w-4 text-green-600" />
                            <div>
                              <p className="font-semibold text-gray-900">{actionType?.label}</p>
                              <p className="text-xs text-gray-600">Action {index + 1}</p>
                            </div>
                          </div>
                          <div className="flex items-center space-x-2">
                            <Button
                              variant="ghost"
                              size="icon"
                              onClick={() =>
                                setShowActionConfig(
                                  showActionConfig === action.id ? null : action.id
                                )
                              }
                            >
                              <Settings />
                            </Button>
                            <Button
                              variant="ghost"
                              size="icon"
                              onClick={() => handleRemoveAction(action.id)}
                              className="text-red-700"
                            >
                              <Trash2 />
                            </Button>
                          </div>
                        </div>

                        {showActionConfig === action.id && (
                          <div className="pt-3 border-t border-green-200 space-y-3">
                            {/* Action-specific configuration. {{field}} is replaced with the lead's value. */}
                            {action.type === 'send_email' && (
                              <>
                                <input
                                  type="text"
                                  value={action.config.to ?? ''}
                                  onChange={(e) => setActionConfig(action, 'to', e.target.value)}
                                  placeholder="To (blank: the lead's {{email}})"
                                  className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                                />
                                <input
                                  type="text"
                                  value={action.config.subject ?? ''}
                                  onChange={(e) => setActionConfig(action, 'subject', e.target.value)}
                                  placeholder="Subject"
                                  className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                                />
                                <textarea
                                  value={action.config.body ?? ''}
                                  onChange={(e) => setActionConfig(action, 'body', e.target.value)}
                                  placeholder="Email body, e.g. Hi {{firstName}}, ..."
                                  className="py-1.5 w-full resize-none rounded border border-gray-300 px-2 text-sm"
                                  rows={3}
                                />
                              </>
                            )}
                            {action.type === 'create_task' && (
                              <>
                                <input
                                  type="text"
                                  value={action.config.subject ?? ''}
                                  onChange={(e) => setActionConfig(action, 'subject', e.target.value)}
                                  placeholder="Task subject, e.g. Call {{firstName}} {{lastName}}"
                                  className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                                />
                                <div className="flex gap-2">
                                  <input
                                    type="number"
                                    min={0}
                                    value={action.config.dueInDays ?? ''}
                                    onChange={(e) => setActionConfig(action, 'dueInDays', e.target.value === '' ? undefined : Number(e.target.value))}
                                    placeholder="Due in days"
                                    className="h-8 w-32 rounded border border-gray-300 px-2 text-sm"
                                  />
                                  <select
                                    value={action.config.assignee ?? ''}
                                    onChange={(e) => setActionConfig(action, 'assignee', e.target.value)}
                                    className="h-8 flex-1 rounded border border-gray-300 px-2 text-sm"
                                  >
                                    <option value="">Lead owner</option>
                                    {availableUsers.map((user) => (
                                      <option key={user.id} value={user.name}>{user.name}</option>
                                    ))}
                                  </select>
                                </div>
                              </>
                            )}
                            {action.type === 'assign_user' && (
                              <select
                                value={action.config.user ?? ''}
                                onChange={(e) => setActionConfig(action, 'user', e.target.value)}
                                className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                              >
                                <option value="">Select user...</option>
                                {availableUsers.map((user) => (
                                  <option key={user.id} value={user.id}>
                                    {user.name}
                                  </option>
                                ))}
                              </select>
                            )}
                            {action.type === 'update_field' && (
                              <div className="flex gap-2">
                                <select
                                  value={action.config.field ?? ''}
                                  onChange={(e) => setActionConfig(action, 'field', e.target.value)}
                                  className="h-8 flex-1 rounded border border-gray-300 px-2 text-sm"
                                >
                                  <option value="">Select field...</option>
                                  {availableFields.map((f) => (
                                    <option key={f.name} value={f.name}>{f.label}</option>
                                  ))}
                                </select>
                                <input
                                  type="text"
                                  value={action.config.value ?? ''}
                                  onChange={(e) => setActionConfig(action, 'value', e.target.value)}
                                  placeholder="New value"
                                  className="h-8 flex-1 rounded border border-gray-300 px-2 text-sm"
                                />
                              </div>
                            )}
                            {action.type === 'add_tag' && (
                              <input
                                type="text"
                                value={action.config.tag ?? ''}
                                onChange={(e) => setActionConfig(action, 'tag', e.target.value)}
                                placeholder="Tag"
                                className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                              />
                            )}
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="ml-12 bg-gray-50 rounded-lg border-2 border-dashed border-gray-300 p-3 text-center">
                <Zap className="h-5 w-5 text-gray-400 mb-2" />
                <p className="text-sm text-gray-600 mb-2">No actions added</p>
                <div className="flex flex-wrap justify-center gap-2">
                  {actionTypes.map((actionType) => (
                    <Button
                      size="sm"
                      key={actionType.value}
                      onClick={() => handleAddAction(actionType.value as ActionType)}
                    >
                      {React.createElement(actionType.icon, { className: 'h-4 w-4' })}
                      <span>{actionType.label}</span>
                    </Button>
                  ))}
                </div>
              </div>
            )}

            {(workflow.actions ?? []).length > 0 && showActionPicker && (
              <div className="ml-12 mt-3 flex flex-wrap gap-2">
                {actionTypes.map((actionType) => (
                  <Button
                    size="sm"
                    key={actionType.value}
                    onClick={() => handleAddAction(actionType.value as ActionType)}
                  >
                    {React.createElement(actionType.icon, { className: 'h-4 w-4' })}
                    <span>{actionType.label}</span>
                  </Button>
                ))}
              </div>
            )}

            {(workflow.actions ?? []).length > 0 && !showActionPicker && (
              <div className="ml-12 mt-3">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setShowActionPicker(true)}
                >
                  <Plus />
                  <span>Add Another Action</span>
                </Button>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
