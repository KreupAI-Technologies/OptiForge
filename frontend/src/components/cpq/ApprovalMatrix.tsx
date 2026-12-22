'use client';

import React from 'react';
import Link from 'next/link';
import { Edit, Plus, Shield, Trash2, Users } from 'lucide-react';

/**
 * CPQ approval matrix rules. Each active rule that matches a quote (deal
 * value, discount % or margin %) adds the RBAC roles that must sign off, and
 * how many different people holding each one. The quote is approved once all
 * of them have signed off (in the quote screen or the approval inbox).
 */
export interface ApprovalThreshold {
  id: string;
  name: string;
  description: string;
  condition: {
    type: 'deal_value' | 'discount_percent' | 'margin_percent';
    operator: 'greater_than' | 'less_than' | 'equals' | 'between';
    value: number | [number, number];
  };
  requiredApprovers: { role: string; count: number }[];
  priority: 'low' | 'medium' | 'high' | 'critical';
  isActive: boolean;
}

export const CONDITION_LABEL: Record<ApprovalThreshold['condition']['type'], string> = {
  deal_value: 'Deal value',
  discount_percent: 'Discount %',
  margin_percent: 'Margin %',
};

export const OPERATOR_LABEL: Record<ApprovalThreshold['condition']['operator'], string> = {
  greater_than: 'is above',
  less_than: 'is below',
  equals: 'equals',
  between: 'is between',
};

export function describeCondition(c: ApprovalThreshold['condition']): string {
  const unit = c.type === 'deal_value' ? '' : '%';
  const v = Array.isArray(c.value) ? `${c.value[0]}${unit} and ${c.value[1]}${unit}` : `${c.value}${unit}`;
  return `${CONDITION_LABEL[c.type] ?? c.type} ${OPERATOR_LABEL[c.operator] ?? c.operator} ${v}`;
}

const PRIORITY_STYLE: Record<ApprovalThreshold['priority'], string> = {
  low: 'bg-gray-100 text-gray-700',
  medium: 'bg-blue-100 text-blue-700',
  high: 'bg-orange-100 text-orange-700',
  critical: 'bg-red-100 text-red-700',
};

export interface ApprovalMatrixProps {
  thresholds: ApprovalThreshold[];
  roleLabel?: (code: string) => string;
  onCreateThreshold?: () => void;
  onEditThreshold?: (thresholdId: string) => void;
  onDeleteThreshold?: (thresholdId: string) => void;
  className?: string;
}

export const ApprovalMatrix: React.FC<ApprovalMatrixProps> = ({
  thresholds,
  roleLabel = (c) => c,
  onCreateThreshold,
  onEditThreshold,
  onDeleteThreshold,
  className = '',
}) => (
  <div className={`bg-white rounded-lg border border-gray-200 ${className}`}>
    <div className="flex items-center justify-between border-b border-gray-200 px-4 py-3">
      <div className="flex items-center gap-2">
        <Shield className="h-5 w-5 text-blue-600" />
        <div>
          <h2 className="text-base font-semibold text-gray-900">Approval matrix</h2>
          <p className="text-xs text-gray-600">
            A quote that matches an active rule needs sign-off from these roles before it can be sent. Roles are{' '}
            <Link href="/it-admin/roles" className="text-blue-600 hover:underline">IT admin roles</Link>.
          </p>
        </div>
      </div>
      {onCreateThreshold && (
        <button
          onClick={onCreateThreshold}
          className="inline-flex items-center gap-1 rounded-lg bg-blue-600 px-3 py-2 text-sm text-white hover:bg-blue-700"
        >
          <Plus className="h-4 w-4" /> Add rule
        </button>
      )}
    </div>
    {thresholds.length === 0 ? (
      <p className="px-4 py-8 text-center text-sm text-gray-600">
        No rules yet. Without rules, quotes follow the approval settings on the CPQ general settings page.
      </p>
    ) : (
      <ul className="divide-y divide-gray-100">
        {thresholds.map((t) => (
          <li key={t.id} className="flex items-start justify-between gap-4 px-4 py-3">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <p className="font-medium text-gray-900">{t.name}</p>
                <span className={`rounded px-2 py-0.5 text-xs ${PRIORITY_STYLE[t.priority] ?? PRIORITY_STYLE.medium}`}>
                  {t.priority}
                </span>
                {!t.isActive && <span className="rounded bg-gray-100 px-2 py-0.5 text-xs text-gray-600">Off</span>}
              </div>
              <p className="mt-1 text-sm text-gray-700">When {describeCondition(t.condition)}</p>
              <p className="mt-1 flex flex-wrap items-center gap-1 text-sm text-gray-700">
                <Users className="h-4 w-4 text-gray-400" />
                Needs{' '}
                {(t.requiredApprovers ?? []).map((a, i) => (
                  <span key={a.role}>
                    {i > 0 && ' + '}
                    <span className="font-medium">
                      {a.count} × {roleLabel(a.role)}
                    </span>
                  </span>
                ))}
              </p>
              {t.description && <p className="mt-1 text-xs text-gray-500">{t.description}</p>}
            </div>
            <div className="flex shrink-0 gap-1">
              {onEditThreshold && (
                <button
                  onClick={() => onEditThreshold(t.id)}
                  className="rounded p-2 text-gray-600 hover:bg-gray-100"
                  aria-label={`Edit ${t.name}`}
                >
                  <Edit className="h-4 w-4" />
                </button>
              )}
              {onDeleteThreshold && (
                <button
                  onClick={() => onDeleteThreshold(t.id)}
                  className="rounded p-2 text-red-600 hover:bg-red-50"
                  aria-label={`Delete ${t.name}`}
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              )}
            </div>
          </li>
        ))}
      </ul>
    )}
  </div>
);
