'use client';

import { Button } from '@/components/ui/button';
import { Component, ReactNode } from 'react';
import { AlertTriangle, RefreshCw, Home, ChevronDown, ChevronUp, AlertCircle } from 'lucide-react';

interface Props {
  children: ReactNode;
  fallback?: ReactNode;
  onError?: (error: Error, errorInfo: React.ErrorInfo) => void;
}

interface State {
  hasError: boolean;
  error: Error | null;
  errorInfo: React.ErrorInfo | null;
  showDetails: boolean;
}

export class ErrorBoundary extends Component<Props, State> {
  constructor(props: Props) {
    super(props);
    this.state = {
      hasError: false,
      error: null,
      errorInfo: null,
      showDetails: false,
    };
  }

  static getDerivedStateFromError(error: Error): Partial<State> {
    return { hasError: true, error };
  }

  componentDidCatch(error: Error, errorInfo: React.ErrorInfo) {
    console.error('ErrorBoundary caught an error:', error, errorInfo);
    
    this.setState({
      error,
      errorInfo,
    });

    // Call the optional error handler
    this.props.onError?.(error, errorInfo);

    // Log to error reporting service (e.g., Sentry, LogRocket)
    // logErrorToService(error, errorInfo);
  }

  handleReset = () => {
    this.setState({
      hasError: false,
      error: null,
      errorInfo: null,
      showDetails: false,
    });
  };

  toggleDetails = () => {
    this.setState((prev) => ({ showDetails: !prev.showDetails }));
  };

  copyErrorDetails = () => {
    const { error, errorInfo } = this.state;
    const errorDetails = {
      name: error?.name || 'Unknown Error',
      message: error?.message || 'An unexpected error occurred',
      stack: error?.stack,
      componentStack: errorInfo?.componentStack,
      timestamp: new Date().toISOString(),
    };
    
    navigator.clipboard.writeText(JSON.stringify(errorDetails, null, 2));
    alert('Exception details copied to clipboard!');
  };

  render() {
    if (this.state.hasError) {
      // Custom fallback UI if provided
      if (this.props.fallback) {
        return this.props.fallback;
      }

      const { error, errorInfo, showDetails } = this.state;

      // Default error UI
      return (
        <div className="min-h-screen bg-gray-50 flex items-center justify-center p-3">
          <div className="max-w-2xl w-full">
            <div className="bg-white rounded-lg p-3 md:p-3 text-center">
              {/* Error Icon */}
              <div className="mb-2 relative">
                <div className="inline-block relative">
                  <div className="absolute inset-0 flex items-center justify-center">
                    <div className="w-32 h-32 bg-yellow-100 rounded-full animate-ping opacity-20"></div>
                  </div>
                  <div className="absolute inset-0 flex items-center justify-center">
                    <div className="w-24 h-24 bg-orange-100 rounded-full animate-pulse"></div>
                  </div>
                  <div className="relative z-10 flex items-center justify-center">
                    <AlertTriangle className="w-5 h-5 text-yellow-600" />
                  </div>
                </div>
              </div>

              {/* Error Message */}
              <div className="mb-2">
                <h1 className="text-xl font-semibold text-gray-900 mb-2">
                  Component Exception
                </h1>
                <p className="text-gray-600 text-base mb-2">
                  A component encountered an unexpected exception.
                </p>
                <p className="text-gray-500 text-sm">
                  The error has been logged and we're working to fix it.
                </p>
              </div>

              {/* Action Buttons */}
              <div className="flex flex-col sm:flex-row gap-2 justify-center mb-2">
                <Button
                  onClick={this.handleReset}
                >
                  <RefreshCw />
                  Try Again
                </Button>
                
                <a
                  href="/dashboard"
                  className="inline-flex items-center justify-center px-3 py-2 bg-white border-2 border-gray-300 text-gray-700 font-semibold rounded-lg hover:border-yellow-600 hover:text-yellow-600"
                >
                  <Home className="w-4 h-4 mr-2" />
                  Go to Dashboard
                </a>
              </div>

              {/* Error Details Toggle */}
              <div className="border-t border-gray-200 pt-3">
                <button
                  onClick={this.toggleDetails}
                  className="inline-flex items-center text-sm text-gray-500 hover:text-gray-700 transition-colors"
                >
                  <AlertCircle className="w-4 h-4 mr-2" />
                  {showDetails ? 'Hide' : 'Show'} Exception Details
                  {showDetails ? (
                    <ChevronUp className="w-4 h-4 ml-1" />
                  ) : (
                    <ChevronDown className="w-4 h-4 ml-1" />
                  )}
                </button>

                {/* Error Details Panel */}
                {showDetails && (
                  <div className="mt-3 bg-gray-50 rounded-lg p-3 text-left border border-gray-200 animate-fadeIn">
                    <h3 className="text-sm font-semibold text-gray-700 mb-2 flex items-center">
                      <AlertCircle className="w-4 h-4 mr-2 text-yellow-600" />
                      Exception Details
                    </h3>
                    <div className="space-y-2 text-xs font-mono">
                      <div className="flex border-b border-gray-200 pb-2">
                        <span className="text-gray-500 w-32 flex-shrink-0">Exception Type:</span>
                        <span className="text-yellow-700 font-semibold">
                          {error?.name || 'Unknown Exception'}
                        </span>
                      </div>
                      <div className="flex border-b border-gray-200 pb-2">
                        <span className="text-gray-500 w-32 flex-shrink-0">Message:</span>
                        <span className="text-gray-800 break-all">
                          {error?.message || 'An unexpected exception occurred'}
                        </span>
                      </div>
                      <div className="flex border-b border-gray-200 pb-2">
                        <span className="text-gray-500 w-32 flex-shrink-0">Timestamp:</span>
                        <span className="text-gray-800">{new Date().toISOString()}</span>
                      </div>
                      {error?.stack && (
                        <div className="flex flex-col border-b border-gray-200 pb-2">
                          <span className="text-gray-500 mb-2">Stack Trace:</span>
                          <pre className="text-gray-800 bg-gray-100 p-3 rounded overflow-x-auto text-xs leading-relaxed max-h-32 overflow-y-auto">
                            {error.stack}
                          </pre>
                        </div>
                      )}
                      {errorInfo?.componentStack && (
                        <div className="flex flex-col">
                          <span className="text-gray-500 mb-2">Component Stack:</span>
                          <pre className="text-gray-800 bg-gray-100 p-3 rounded overflow-x-auto text-xs leading-relaxed max-h-32 overflow-y-auto">
                            {errorInfo.componentStack}
                          </pre>
                        </div>
                      )}
                    </div>

                    <Button
                      variant="outline"
                      size="sm"
                      onClick={this.copyErrorDetails}
                      className="mt-3 w-full"
                    >
                      Copy Exception Details
                    </Button>
                  </div>
                )}
              </div>
            </div>

            {/* Help Text */}
            <div className="mt-3 text-center">
              <p className="text-sm text-gray-600">
                Need help? Contact{' '}
                <a
                  href="mailto:support@kreupai.com"
                  className="text-yellow-600 hover:text-yellow-800 font-medium underline"
                >
                  support@kreupai.com
                </a>
              </p>
            </div>
          </div>

          <style jsx global>{`
            @keyframes fadeIn {
              from {
                opacity: 0;
                transform: translateY(-10px);
              }
              to {
                opacity: 1;
                transform: translateY(0);
              }
            }
            .animate-fadeIn {
              animation: fadeIn 0.3s ease-out;
            }
          `}</style>
        </div>
      );
    }

    return this.props.children;
  }
}
