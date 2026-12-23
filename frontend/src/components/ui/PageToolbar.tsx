import { Button, buttonVariants } from '@/components/ui/button';
import React, { ReactNode } from 'react';
import { ArrowLeft, Filter, MoreVertical } from 'lucide-react';
import Link from 'next/link';

export interface ToolbarAction {
  label: string;
  icon?: React.ComponentType<{ className?: string }>;
  onClick?: () => void;
  href?: string;
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger';
  disabled?: boolean;
}

export interface PageToolbarProps {
  title?: string;
  subtitle?: string;
  backButton?: {
    label?: string;
    href: string;
  };
  actions?: ToolbarAction[];
  tabs?: Array<{
    id: string;
    label: string;
    count?: number;
  }>;
  activeTab?: string;
  onTabChange?: (tabId: string) => void;
  searchPlaceholder?: string;
  onSearch?: (query: string) => void;
  filterCount?: number;
  onFilterToggle?: () => void;
  className?: string;
  children?: ReactNode;
}

const VARIANTS = {
  primary: 'default',
  secondary: 'outline',
  ghost: 'ghost',
  danger: 'destructive',
} as const;

export const PageToolbar: React.FC<PageToolbarProps> = ({
  title,
  subtitle,
  backButton,
  actions = [],
  tabs,
  activeTab,
  onTabChange,
  searchPlaceholder,
  onSearch,
  filterCount,
  onFilterToggle,
  className = '',
  children
}) => {
  const [searchQuery, setSearchQuery] = React.useState('');
  const [showMoreMenu, setShowMoreMenu] = React.useState(false);

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    onSearch?.(searchQuery);
  };

  const renderAction = (action: ToolbarAction, index: number) => {
    const Icon = action.icon;
    const variant = VARIANTS[action.variant || 'secondary'];

    const content = (
      <>
        {Icon && <Icon />}
        {action.label}
      </>
    );

    if (action.href) {
      return (
        <Link key={index} href={action.href} className={buttonVariants({ variant })}>
          {content}
        </Link>
      );
    }

    return (
      <Button key={index} variant={variant} onClick={action.onClick} disabled={action.disabled}>
        {content}
      </Button>
    );
  };

  // Separate primary actions from overflow
  const primaryActions = actions.slice(0, 3);
  const overflowActions = actions.slice(3);

  return (
    <div className={`bg-white border-b border-gray-200 ${className}`}>
      <div className="px-3 py-2">
        {/* Header */}
        <div className="flex items-start justify-between mb-2">
          <div className="flex items-start gap-2">
            {/* Back Button */}
            {backButton && (
              <Link
                href={backButton.href}
                className={buttonVariants({ variant: 'ghost' })}
              >
                <ArrowLeft />
                {backButton.label && <span className="text-sm font-medium">{backButton.label}</span>}
              </Link>
            )}

            {/* Title & Subtitle */}
            <div>
              {title && <h1 className="text-xl font-semibold text-gray-900">{title}</h1>}
              {subtitle && (
                <p className="mt-1 text-sm text-gray-600">{subtitle}</p>
              )}
            </div>
          </div>

          {/* Actions */}
          {actions.length > 0 && (
            <div className="flex items-center gap-2">
              {primaryActions.map((action, index) => renderAction(action, index))}

              {overflowActions.length > 0 && (
                <div className="relative">
                  <Button
                    variant="ghost"
                    onClick={() => setShowMoreMenu(!showMoreMenu)}
                  >
                    <MoreVertical />
                  </Button>

                  {showMoreMenu && (
                    <>
                      <div
                        className="fixed inset-0 z-10"
                        onClick={() => setShowMoreMenu(false)}
                      />
                      <div className="absolute right-0 mt-2 w-56 bg-white rounded-lg shadow-xl border border-gray-200 py-1 z-20">
                        {overflowActions.map((action, index) => {
                          const Icon = action.icon;
                          return (
                            <Button
                              variant="ghost"
                              key={index}
                              onClick={() => {
                                action.onClick?.();
                                setShowMoreMenu(false);
                              }}
                              disabled={action.disabled}
                              className="w-full"
                            >
                              {Icon && <Icon className="w-4 h-4" />}
                              {action.label}
                            </Button>
                          );
                        })}
                      </div>
                    </>
                  )}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Search & Filters */}
        {(onSearch || onFilterToggle) && (
          <div className="flex items-center gap-3 mb-2">
            {onSearch && (
              <form onSubmit={handleSearch} className="flex-1 max-w-md">
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder={searchPlaceholder || 'Search...'}
                  className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                />
              </form>
            )}

            {onFilterToggle && (
              <Button
                variant="outline"
                onClick={onFilterToggle}
              >
                <Filter />
                <span>Filters</span>
                {filterCount !== undefined && filterCount > 0 && (
                  <span className="px-1.5 py-0.5 bg-blue-100 text-blue-700 text-xs font-medium rounded">
                    {filterCount}
                  </span>
                )}
              </Button>
            )}
          </div>
        )}

        {/* Tabs */}
        {tabs && tabs.length > 0 && (
          <div className="flex items-center gap-1 border-b border-gray-200 -mb-2">
            {tabs.map((tab) => (
              <button
                key={tab.id}
                onClick={() => onTabChange?.(tab.id)}
                className={`px-4 py-2 text-sm font-medium transition-colors relative ${activeTab === tab.id
                    ? 'text-blue-600 border-b-2 border-blue-600'
                    : 'text-gray-600 hover:text-gray-900'
                  }
                `}
              >
                {tab.label}
                {tab.count !== undefined && (
                  <span className={`ml-2 px-1.5 py-0.5 rounded text-xs ${activeTab === tab.id
                      ? 'bg-blue-100 text-blue-700'
                      : 'bg-gray-100 text-gray-600'
                    }
                  `}>
                    {tab.count}
                  </span>
                )}
              </button>
            ))}
          </div>
        )}

        {/* Custom children */}
        {children}
      </div>
    </div>
  );
};

export default PageToolbar;
