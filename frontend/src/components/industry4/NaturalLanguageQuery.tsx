'use client';

import { DataGrid } from '@/components/data-grid';
import { Button } from '@/components/ui/button';
import React, { useState, useRef, useEffect } from 'react';
import {
  Search,
  Send,
  Mic,
  MicOff,
  Sparkles,
  Clock,
  TrendingUp,
  TrendingDown,
  BarChart3,
  PieChart,
  LineChart,
  AlertTriangle,
  CheckCircle,
  Package,
  Wrench,
  Users,
  DollarSign,
  Target,
  HelpCircle,
  X,
  ChevronRight,
  Copy,
  ThumbsUp,
  ThumbsDown,
  RefreshCw,
  Loader2,
} from 'lucide-react';

// ============================================================================
// Types
// ============================================================================

export interface QueryResult {
  id: string;
  query: string;
  answer: string;
  visualType?: 'chart' | 'table' | 'metric' | 'list';
  data?: Record<string, number | string>[] | number;
  insights?: string[];
  relatedQueries?: string[];
  confidence: number;
  timestamp: Date;
}

export interface SuggestedQuery {
  query: string;
  category: string;
  icon: React.ElementType;
}

export interface NaturalLanguageQueryProps {
  onQuerySubmit?: (query: string) => void;
  placeholder?: string;
  /** Answers a question from real data. When given, the built-in canned answers are not used. */
  answer: (query: string) => Promise<QueryResult>;
}

// ============================================================================
// Suggested Queries
// ============================================================================

const suggestedQueries: SuggestedQuery[] = [
  { query: 'Show me defect trends for Line 2 this month', category: 'Quality', icon: Target },
  { query: 'What is the current OEE across all lines?', category: 'Efficiency', icon: BarChart3 },
  { query: 'Which machines need maintenance soon?', category: 'Maintenance', icon: Wrench },
  { query: 'Compare production output week over week', category: 'Production', icon: TrendingUp },
  { query: 'What are the top 5 causes of downtime?', category: 'Analytics', icon: AlertTriangle },
  { query: 'Show inventory levels below reorder point', category: 'Inventory', icon: Package },
  { query: 'Who are the top performing operators?', category: 'Workforce', icon: Users },
  { query: 'What is the cost per unit trend?', category: 'Cost', icon: DollarSign },
];

// ============================================================================
// Query History Item Component
// ============================================================================

function QueryHistoryItem({
  result,
  onClick,
}: {
  result: QueryResult;
  onClick: () => void;
}) {
  return (
    <button
      onClick={onClick}
      className="w-full text-left p-3 hover:bg-gray-50 dark:hover:bg-gray-700 rounded-lg transition-colors"
    >
      <div className="flex items-center gap-2 mb-1">
        <Clock className="w-3.5 h-3.5 text-gray-400" />
        <span className="text-xs text-gray-500">
          {result.timestamp.toLocaleTimeString()}
        </span>
      </div>
      <p className="text-sm text-gray-900 dark:text-white truncate">{result.query}</p>
    </button>
  );
}

// ============================================================================
// Result Card Component
// ============================================================================

function ResultCard({
  result,
  onFeedback,
  onCopy,
  onRelatedQuery,
}: {
  result: QueryResult;
  onFeedback?: (helpful: boolean) => void;
  onCopy?: () => void;
  onRelatedQuery?: (query: string) => void;
}) {
  const renderVisualization = () => {
    if (!result.data) return null;

    switch (result.visualType) {
      case 'metric':
        return (
          <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
            {Array.isArray(result.data) && (result.data ?? []).map((item, index) => (
              <div key={index} className="p-3 bg-gray-50 dark:bg-gray-700/50 rounded-lg text-center">
                <p className="text-xl font-semibold text-indigo-600">{Object.values(item)[1]}</p>
                <p className="text-sm text-gray-500">{Object.values(item)[0]}</p>
              </div>
            ))}
          </div>
        );

      case 'chart':
        // Simplified bar chart visualization
        return (
          <div className="h-48 flex items-end gap-2 p-3 bg-gray-50 dark:bg-gray-700/50 rounded-lg">
            {Array.isArray(result.data) && (result.data ?? []).map((item, index) => {
              const value = Number(Object.values(item)[1]);
              const dataArray = result.data as Record<string, number | string>[];
              const maxValue = Math.max(...dataArray.map((d: Record<string, number | string>) => Number(Object.values(d)[1])));
              const height = (value / maxValue) * 100;
              return (
                <div key={index} className="flex-1 flex flex-col items-center gap-2">
                  <div
                    className="w-full bg-indigo-500 rounded-t"
                    style={{ height: `${height}%` }}
                  />
                  <span className="text-xs text-gray-500 truncate w-full text-center">
                    {Object.values(item)[0]}
                  </span>
                </div>
              );
            })}
          </div>
        );

      case 'table':
        return (
          <div className="overflow-x-auto">
            <DataGrid emptyText={null}>
              <thead>
                <tr className="dark:border-gray-700">
                  {Array.isArray(result.data) && result.data[0] && Object.keys(result.data[0]).map((key, index) => (
                    <th key={index}>
                      {key}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {Array.isArray(result.data) && (result.data ?? []).map((row, rowIndex) => (
                  <tr key={rowIndex} className="dark:border-gray-700/50">
                    {Object.values(row).map((value, colIndex) => (
                      <td key={colIndex} className="text-gray-900 dark:text-white">
                        {value}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </DataGrid>
          </div>
        );

      case 'list':
        return (
          <ul className="space-y-2">
            {Array.isArray(result.data) && (result.data ?? []).map((item, index) => (
              <li key={index} className="flex items-center gap-2 text-sm">
                <CheckCircle className="w-4 h-4 text-green-500" />
                <span className="text-gray-700 dark:text-gray-300">{Object.values(item).join(': ')}</span>
              </li>
            ))}
          </ul>
        );

      default:
        return null;
    }
  };

  return (
    <div className="bg-white dark:bg-gray-800 rounded-lg border border-gray-200 dark:border-gray-700 overflow-hidden">
      {/* Query */}
      <div className="px-3 py-2 bg-gray-50 dark:bg-gray-700/50 border-b border-gray-200 dark:border-gray-700">
        <div className="flex items-center gap-2">
          <Search className="w-4 h-4 text-gray-400" />
          <span className="text-sm text-gray-600 dark:text-gray-400">{result.query}</span>
        </div>
      </div>

      {/* Answer */}
      <div className="p-3">
        <div className="flex items-start gap-3 mb-2">
          <div className="flex-shrink-0 text-gray-400">
            <Sparkles className="h-4 w-4" />
          </div>
          <div className="flex-1">
            <p className="text-gray-900 dark:text-white">{result.answer}</p>
            <div className="flex items-center gap-2 mt-2">
              <span className="text-xs text-gray-500">Confidence: {result.confidence}%</span>
            </div>
          </div>
        </div>

        {/* Visualization */}
        {result.data && (
          <div className="mb-2">
            {renderVisualization()}
          </div>
        )}

        {/* Insights */}
        {result.insights && (result.insights ?? []).length > 0 && (
          <div className="mb-2 p-3 bg-amber-50 dark:bg-amber-900/20 rounded-lg">
            <h4 className="text-sm font-medium text-amber-700 mb-2 flex items-center gap-2">
              <AlertTriangle className="w-4 h-4" />
              Key Insights
            </h4>
            <ul className="space-y-1">
              {(result.insights ?? []).map((insight, index) => (
                <li key={index} className="text-sm text-gray-700 dark:text-gray-300 flex items-start gap-2">
                  <ChevronRight className="w-4 h-4 text-amber-500 flex-shrink-0 mt-0.5" />
                  {insight}
                </li>
              ))}
            </ul>
          </div>
        )}

        {/* Related Queries */}
        {result.relatedQueries && (result.relatedQueries ?? []).length > 0 && (
          <div className="mb-2">
            <h4 className="text-sm font-medium text-gray-500 mb-2">
              Related Questions
            </h4>
            <div className="flex flex-wrap gap-2">
              {(result.relatedQueries ?? []).map((query, index) => (
                <button
                  key={index}
                  onClick={() => onRelatedQuery?.(query)}
                  className="px-1.5 py-0.5 text-xs bg-gray-100 dark:bg-gray-700 text-gray-700 dark:text-gray-300 rounded hover:bg-gray-200 dark:hover:bg-gray-600 transition-colors"
                >
                  {query}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Actions */}
      <div className="px-3 py-2 bg-gray-50 dark:bg-gray-700/50 border-t border-gray-200 dark:border-gray-700 flex items-center justify-between">
        <span className="text-xs text-gray-500">
          {(result.timestamp ?? 0).toLocaleString()}
        </span>
        <div className="flex items-center gap-2">
          <Button
            variant="ghost"
            size="icon"
            onClick={onCopy}
            title="Copy answer"
          >
            <Copy />
          </Button>
          <div className="w-px h-4 bg-gray-300 dark:bg-gray-600" />
          <span className="text-xs text-gray-500">Helpful?</span>
          <Button
            variant="ghost"
            size="icon"
            onClick={() => onFeedback?.(true)}
          >
            <ThumbsUp className="hover:text-green-600" />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            onClick={() => onFeedback?.(false)}
          >
            <ThumbsDown className="hover:text-red-600" />
          </Button>
        </div>
      </div>
    </div>
  );
}

// ============================================================================
// Natural Language Query Component
// ============================================================================

export function NaturalLanguageQuery({
  onQuerySubmit,
  placeholder = 'Ask anything about your production data...',
  answer,
}: NaturalLanguageQueryProps) {
  const [query, setQuery] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [results, setResults] = useState<QueryResult[]>([]);
  const [history, setHistory] = useState<QueryResult[]>([]);
  const [showHistory, setShowHistory] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);


  // Handle submit
  const handleSubmit = async (queryText?: string) => {
    const finalQuery = queryText || query;
    if (!finalQuery.trim()) return;

    setIsLoading(true);
    onQuerySubmit?.(finalQuery);

    let result: QueryResult;
    try {
      result = await answer(finalQuery);
    } catch (e) {
      result = {
        id: Date.now().toString(),
        query: finalQuery,
        answer: `Could not read production data: ${e instanceof Error ? e.message : 'request failed'}`,
        confidence: 0,
        timestamp: new Date(),
      };
    }
    setResults(prev => [result, ...prev]);
    setHistory(prev => [result, ...prev.slice(0, 9)]);
    setQuery('');
    setIsLoading(false);
  };

  // Handle suggested query click
  const handleSuggestedQuery = (suggestedQuery: string) => {
    setQuery(suggestedQuery);
    handleSubmit(suggestedQuery);
  };

  return (
    <div className="bg-white dark:bg-gray-800 rounded-lg border border-gray-200 dark:border-gray-700 overflow-hidden">
      {/* Header */}
      <div className="px-3 py-2 bg-white border-b border-gray-200 text-gray-900">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div>
              <h2 className="text-base font-semibold">Ask AI Analytics</h2>
              <p className="text-sm text-gray-600">Natural language query for your data</p>
            </div>
          </div>

          <Button
            variant="ghost"
            onClick={() => setShowHistory(!showHistory)}
          >
            <Clock />
            <span className="text-sm">History</span>
          </Button>
        </div>
      </div>

      {/* Search Input */}
      <div className="p-3 border-b border-gray-200 dark:border-gray-700">
        <div className="relative">
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && handleSubmit()}
            placeholder={placeholder}
            className="h-8 w-full pl-12 dark:bg-gray-700 text-gray-900 placeholder-gray-500 rounded border border-gray-300 px-2 text-sm"
            disabled={isLoading}
          />
          <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
          <div className="absolute right-2 top-1/2 -translate-y-1/2 flex items-center gap-1">
            <button
              onClick={() => setIsListening(!isListening)}
              className={`p-2 rounded-lg transition-colors ${isListening ? 'bg-red-100 text-red-600' : 'hover:bg-gray-100 text-gray-400'}`}
              title="Voice input"
            >
              {isListening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
            </button>
            <Button
              onClick={() => handleSubmit()}
              disabled={isLoading || !query.trim()}
            >
              {isLoading ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Send className="w-4 h-4" />
              )}
            </Button>
          </div>
        </div>

        {/* Suggested Queries */}
        {results.length === 0 && (
          <div className="mt-3">
            <p className="text-xs text-gray-500 mb-2 flex items-center gap-1">
              <HelpCircle className="w-3.5 h-3.5" />
              Try asking:
            </p>
            <div className="flex flex-wrap gap-2">
              {suggestedQueries.slice(0, 4).map((suggestion, index) => {
                const Icon = suggestion.icon;
                return (
                  <button
                    key={index}
                    onClick={() => handleSuggestedQuery(suggestion.query)}
                    className="flex items-center gap-2 px-1.5 py-0.5 text-xs bg-gray-100 dark:bg-gray-700 text-gray-700 dark:text-gray-300 rounded hover:bg-gray-200 dark:hover:bg-gray-600 transition-colors"
                  >
                    <Icon className="w-3.5 h-3.5" />
                    {suggestion.query}
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* History Panel */}
      {showHistory && history.length > 0 && (
        <div className="border-b border-gray-200 dark:border-gray-700 max-h-48 overflow-y-auto">
          <div className="p-2">
            <div className="flex items-center justify-between px-2 py-1">
              <span className="text-xs text-gray-500 font-medium">Recent Queries</span>
              <button
                onClick={() => setHistory([])}
                className="text-xs text-gray-500 hover:text-gray-700"
              >
                Clear
              </button>
            </div>
            {history.map(result => (
              <QueryHistoryItem
                key={result.id}
                result={result}
                onClick={() => handleSuggestedQuery(result.query)}
              />
            ))}
          </div>
        </div>
      )}

      {/* Results */}
      <div className="p-3 space-y-2 max-h-[600px] overflow-y-auto">
        {isLoading && (
          <div className="flex items-center justify-center py-6">
            <div className="flex items-center gap-3">
              <Loader2 className="w-4 h-4 animate-spin text-indigo-600" />
              <span className="text-gray-600">Analyzing your query...</span>
            </div>
          </div>
        )}

        {results.map(result => (
          <ResultCard
            key={result.id}
            result={result}
            onFeedback={(helpful) => console.log('Feedback:', result.id, helpful)}
            onCopy={() => navigator.clipboard.writeText(result.answer)}
            onRelatedQuery={handleSuggestedQuery}
          />
        ))}

        {!isLoading && results.length === 0 && (
          <div className="text-center py-6">
            <Sparkles className="w-5 h-5 mb-3 text-indigo-300" />
            <p className="text-gray-500 font-medium">Ask me anything about your production data</p>
            <p className="text-sm text-gray-400 mt-1">
              I can analyze defects, OEE, maintenance needs, and more
            </p>
          </div>
        )}
      </div>
    </div>
  );
}

export default NaturalLanguageQuery;
