import { Button } from '@/components/ui/button';
import React, { ReactNode } from 'react';
import { Download, Maximize2, RefreshCw, MoreVertical } from 'lucide-react';
import { ChartSkeleton } from './LoadingState';
import { EmptyState } from './EmptyState';

export interface ChartWrapperProps {
  title?: string;
  description?: string;
  loading?: boolean;
  error?: string;
  isEmpty?: boolean;
  emptyMessage?: string;
  children: ReactNode;
  actions?: Array<{
    label: string;
    icon?: React.ComponentType<{ className?: string }>;
    onClick: () => void;
  }>;
  showDownload?: boolean;
  showRefresh?: boolean;
  showFullscreen?: boolean;
  onDownload?: () => void;
  onRefresh?: () => void;
  onFullscreen?: () => void;
  className?: string;
  height?: string;
}

export const ChartWrapper: React.FC<ChartWrapperProps> = ({
  title,
  description,
  loading = false,
  error,
  isEmpty = false,
  emptyMessage = 'No data available for this chart',
  children,
  actions = [],
  showDownload = false,
  showRefresh = false,
  showFullscreen = false,
  onDownload,
  onRefresh,
  onFullscreen,
  className = '',
  height = 'h-80'
}) => {
  const [showMenu, setShowMenu] = React.useState(false);

  const hasActions = actions.length > 0 || showDownload || showRefresh || showFullscreen;

  return (
    <div className={`bg-white rounded-lg border border-gray-200 ${className}`}>
      {/* Header */}
      <div className="flex items-start justify-between p-3 border-b border-gray-200">
        <div className="flex-1">
          <h3 className="text-sm font-semibold text-gray-900">{title}</h3>
          {description && (
            <p className="mt-1 text-sm text-gray-600">{description}</p>
          )}
        </div>

        {hasActions && (
          <div className="flex items-center gap-2 ml-4">
            {/* Quick Actions */}
            {showRefresh && onRefresh && (
              <Button
                variant="ghost"
                size="icon"
                onClick={onRefresh}
                disabled={loading}
                title="Refresh"
              >
                <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
              </Button>
            )}

            {showDownload && onDownload && (
              <Button
                variant="ghost"
                size="icon"
                onClick={onDownload}
                disabled={loading}
                title="Download"
              >
                <Download />
              </Button>
            )}

            {showFullscreen && onFullscreen && (
              <Button
                variant="ghost"
                size="icon"
                onClick={onFullscreen}
                disabled={loading}
                title="Fullscreen"
              >
                <Maximize2 />
              </Button>
            )}

            {/* More Actions Menu */}
            {actions.length > 0 && (
              <div className="relative">
                <Button
                  variant="ghost"
                  size="icon"
                  onClick={() => setShowMenu(!showMenu)}
                  title="More actions"
                >
                  <MoreVertical />
                </Button>

                {showMenu && (
                  <>
                    {/* Backdrop */}
                    <div
                      className="fixed inset-0 z-10"
                      onClick={() => setShowMenu(false)}
                    />

                    {/* Menu */}
                    <div className="absolute right-0 mt-2 w-48 bg-white rounded-lg shadow-xl border border-gray-200 py-1 z-20">
                      {actions.map((action, index) => {
                        const Icon = action.icon;
                        return (
                          <Button
                            variant="ghost"
                            key={index}
                            onClick={() => {
                              action.onClick();
                              setShowMenu(false);
                            }}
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

      {/* Content */}
      <div className={`p-3 ${height}`}>
        {loading ? (
          <ChartSkeleton height="h-full" />
        ) : error ? (
          <div className="flex items-center justify-center h-full">
            <div className="text-center">
              <div className="w-12 h-12 rounded-full flex items-center justify-center mb-2 px-3 py-2 bg-white border border-gray-200">
                <span className="text-xl">⚠️</span>
              </div>
              <h4 className="text-sm font-semibold text-gray-900 mb-1">Error loading chart</h4>
              <p className="text-sm text-gray-600">{error}</p>
              {showRefresh && onRefresh && (
                <Button
                  onClick={onRefresh}
                  className="mt-3"
                >
                  <RefreshCw />
                  Try Again
                </Button>
              )}
            </div>
          </div>
        ) : isEmpty ? (
          <div className="flex items-center justify-center h-full">
            <EmptyState
              title="No Data"
              description={emptyMessage}
              size="sm"
            />
          </div>
        ) : (
          children
        )}
      </div>
    </div>
  );
};

export default ChartWrapper;
