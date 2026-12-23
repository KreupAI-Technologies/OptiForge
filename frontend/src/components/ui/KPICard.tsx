import React, { ReactNode } from 'react';
import { LucideIcon } from 'lucide-react';
import { cn } from '@/lib/utils';

export interface KPICardProps {
  title?: string;
  value: string | number;
  icon?: LucideIcon;
  trend?: {
    value: number;
    isPositive: boolean;
    label?: string;
  };
  description?: string;
  /** Kept for callers; figures are not colour-coded. */
  color?: 'blue' | 'green' | 'red' | 'yellow' | 'purple' | 'indigo' | 'cyan' | 'gray';
  loading?: boolean;
  onClick?: () => void;
  className?: string;
  children?: ReactNode;
}

export const KPICard: React.FC<KPICardProps> = ({
  title,
  value,
  icon: Icon,
  trend,
  description,
  loading = false,
  onClick,
  className = '',
  children
}) => {
  const isClickable = !!onClick;

  return (
    <div
      className={cn(
        'rounded-lg border border-gray-200 bg-white px-3 py-2',
        isClickable && 'cursor-pointer hover:border-gray-300 hover:bg-gray-50',
        className,
      )}
      onClick={onClick}
      role={isClickable ? 'button' : undefined}
      tabIndex={isClickable ? 0 : undefined}
      onKeyDown={isClickable ? (e) => e.key === 'Enter' && onClick() : undefined}
    >
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs text-gray-600">{title}</p>
        {Icon && <Icon className="h-4 w-4 flex-shrink-0 text-gray-400" />}
      </div>

      {loading ? (
        <div className="mt-1 animate-pulse space-y-1">
          <div className="h-6 w-24 rounded bg-gray-200" />
          {description && <div className="h-3 w-32 rounded bg-gray-200" />}
        </div>
      ) : (
        <>
          <div className="mt-0.5 flex items-baseline gap-2">
            <p className="text-xl font-semibold tabular-nums text-gray-900">
              {typeof value === 'number' ? value.toLocaleString() : value}
            </p>
            {trend && (
              <span className={`text-xs font-medium ${trend.isPositive ? 'text-green-700' : 'text-red-700'}`}>
                {trend.isPositive ? '↑' : '↓'} {Math.abs(trend.value)}%
              </span>
            )}
            {trend?.label && <span className="text-xs text-gray-500">{trend.label}</span>}
          </div>
          {description && <p className="text-xs text-gray-500">{description}</p>}
        </>
      )}

      {children && <div className="mt-2 border-t border-gray-200 pt-2">{children}</div>}
    </div>
  );
};

export default KPICard;
