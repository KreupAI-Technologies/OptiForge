import { Button } from '@/components/ui/button';
import React, { ReactNode } from 'react';
import { LucideIcon, Inbox } from 'lucide-react';

export interface EmptyStateProps {
  icon?: LucideIcon;
  title: string;
  description?: string;
  action?: {
    label: string;
    onClick: () => void;
    icon?: LucideIcon;
  };
  secondaryAction?: {
    label: string;
    onClick: () => void;
  };
  className?: string;
  children?: ReactNode;
  size?: 'sm' | 'md' | 'lg';
}

const sizeVariants = {
  sm: {
    container: 'py-8',
    icon: 'w-12 h-12',
    title: 'text-lg',
    description: 'text-sm'
  },
  md: {
    container: 'py-12',
    icon: 'w-16 h-16',
    title: 'text-xl',
    description: 'text-base'
  },
  lg: {
    container: 'py-16',
    icon: 'w-20 h-20',
    title: 'text-2xl',
    description: 'text-lg'
  }
};

export const EmptyState: React.FC<EmptyStateProps> = ({
  icon: Icon = Inbox,
  title,
  description,
  action,
  secondaryAction,
  className = '',
  children,
  size = 'md'
}) => {
  const sizes = sizeVariants[size];
  const ActionIcon = action?.icon;

  return (
    <div className={`flex flex-col items-center justify-center text-center ${sizes.container} ${className}`}>
      {/* Icon */}
      <Icon className="mb-2 h-4 w-4 text-gray-400" />

      {/* Title */}
      <h3 className={`${sizes.title} font-semibold text-gray-900 mb-2`}>
        {title}
      </h3>

      {/* Description */}
      {description && (
        <p className={`${sizes.description} text-gray-600 mb-2 max-w-md`}>
          {description}
        </p>
      )}

      {/* Actions */}
      {(action || secondaryAction) && (
        <div className="flex items-center gap-3">
          {action && (
            <Button
              onClick={action.onClick}
            >
              {ActionIcon && <ActionIcon className="w-4 h-4" />}
              {action.label}
            </Button>
          )}

          {secondaryAction && (
            <Button
              variant="outline"
              onClick={secondaryAction.onClick}
            >
              {secondaryAction.label}
            </Button>
          )}
        </div>
      )}

      {/* Custom content */}
      {children && (
        <div className="mt-3 w-full max-w-2xl">
          {children}
        </div>
      )}
    </div>
  );
};

export default EmptyState;
