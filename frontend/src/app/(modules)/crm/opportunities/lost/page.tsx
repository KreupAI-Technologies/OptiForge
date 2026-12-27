'use client';

import { Button } from '@/components/ui/button';
import { dateText, percentText } from '@/lib/date-text';
import { useState, useEffect } from 'react';
import { analyseLoss } from '@/components/crm/loss-analysis';
import { useRouter } from 'next/navigation';
import { crmService } from '@/services/crm.service';
import {
  XCircle,
  TrendingDown,
  AlertTriangle,
  Eye,
  RotateCcw,
  Search,
  Calendar,
  Building2,
  Users,
  Banknote,
  Clock,
  Target,
  FileText,
  Info,
} from 'lucide-react';
import { useToast } from '@/components/ui';
import { compactMoney, sharedCurrency } from '@/lib/currency';
import CrmDataState from '@/components/crm/CrmDataState';
import {
  averageDays,
  countBy,
  opportunityRow,
  type OpportunityRow,
} from '@/lib/crm/opportunity-stages';

export default function LostOpportunitiesPage() {
  const router = useRouter();
  const { addToast } = useToast();
  const [opportunities, setOpportunities] = useState<OpportunityRow[]>([]);
  const [reopeningId, setReopeningId] = useState<string | null>(null);
  const [analysing, setAnalysing] = useState<OpportunityRow | null>(null);

  const handleReopen = async (opp: OpportunityRow) => {
    if (!window.confirm(`Reopen "${opp.name}"? It goes back into the pipeline at Qualification.`)) return;
    setReopeningId(opp.id);
    try {
      await crmService.opportunities.update(opp.id, { stage: 'qualification', lossReason: null } as any);
      setOpportunities((prev) => prev.filter((o) => o.id !== opp.id));
      addToast({ title: 'Opportunity reopened', message: `${opp.name} is back in the pipeline at Qualification.`, variant: 'success' });
    } catch (e) {
      addToast({ title: 'Could not reopen', message: e instanceof Error ? e.message : 'Update failed', variant: 'error' });
    } finally {
      setReopeningId(null);
    }
  };
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const data = await crmService.opportunityViews.getLost();
        if (active) setOpportunities((data?.opportunities ?? []).map(opportunityRow));
      } catch (e) {
        if (active) setError(e instanceof Error ? e.message : 'Could not load the lost opportunities');
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, []);
  const [searchQuery, setSearchQuery] = useState('');
  const [lostReasonFilter, setLostReasonFilter] = useState('all');
  const [sortBy, setSortBy] = useState('lostDate');

  // Calculate statistics
  const totalValue = opportunities.reduce((sum, opp) => sum + opp.value, 0);
  const stats = {
    totalLost: opportunities.length,
    totalValue,
    avgDealSize: totalValue / (opportunities.length || 1),
    avgDaysInPipeline: averageDays(opportunities.map((opp) => opp.daysToClose)),
  };

  const topLossReasons = countBy(opportunities.map((opp) => opp.lossReason)).slice(0, 5);
  const topCompetitors = countBy(opportunities.map((opp) => opp.competitor)).slice(0, 5);

  const filteredOpportunities = opportunities
    .filter((opp) => {
      const matchesSearch =
        (opp.name ?? '').toLowerCase().includes(searchQuery.toLowerCase()) ||
        (opp.accountName ?? '').toLowerCase().includes(searchQuery.toLowerCase());
      const matchesReason =
        lostReasonFilter === 'all' || opp.lossReason === lostReasonFilter;
      return matchesSearch && matchesReason;
    })
    .sort((a, b) => {
      switch (sortBy) {
        case 'value':
          return b.value - a.value;
        case 'lostDate':
          return new Date(b.closeDate).getTime() - new Date(a.closeDate).getTime();
        case 'daysInPipeline':
          return (b.daysToClose ?? 0) - (a.daysToClose ?? 0);
        default:
          return 0;
      }
    });

  const getLostReasonColor = (reason: string) => {
    switch (reason) {
      case 'Price too high':
        return 'bg-red-100 text-red-700 border-red-200';
      case 'Timeline too long':
        return 'bg-orange-100 text-orange-700 border-orange-200';
      case 'Lost in tender':
        return 'bg-purple-100 text-purple-700 border-purple-200';
      case 'Project cancelled':
        return 'bg-gray-100 text-gray-700 border-gray-200';
      case 'Better design from competitor':
        return 'bg-blue-100 text-blue-700 border-blue-200';
      default:
        return 'bg-yellow-100 text-yellow-700 border-yellow-200';
    }
  };

  // Handler for Analysis button
  const handleAnalyzeLoss = (opp: OpportunityRow) => {
    setAnalysing(opp);
  };

  return (
    <div className="p-3">
      {/* Statistics Cards */}
      <div className="grid grid-cols-1 md:grid-cols-5 gap-2 mb-2">
        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-gray-600">Total Lost</p>
              <p className="text-xl font-semibold text-gray-900 mt-1">{stats.totalLost}</p>
            </div>
            <XCircle className="h-4 w-4 text-gray-400" />
          </div>
        </div>

        <div className="rounded-lg md:col-span-2 px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-gray-600">Lost Value</p>
              <p className="text-xl font-semibold text-gray-900 mt-1">
                {compactMoney(Number(stats.totalValue) || 0, sharedCurrency(opportunities))}
              </p>
            </div>
            <TrendingDown className="h-4 w-4 text-gray-400" />
          </div>
        </div>

        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-gray-600">Avg Deal Size</p>
              <p className="text-xl font-semibold text-gray-900 mt-1">
                {compactMoney(Number(stats.avgDealSize) || 0, sharedCurrency(opportunities))}
              </p>
            </div>
            <Banknote className="h-4 w-4 text-gray-400" />
          </div>
        </div>

        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-gray-600">Avg Days</p>
              <p className="text-xl font-semibold text-gray-900 mt-1">{stats.avgDaysInPipeline ?? '—'}</p>
            </div>
            <Clock className="h-4 w-4 text-gray-400" />
          </div>
        </div>
      </div>

      {/* Loss Reasons & Competitors */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-2 mb-2">
        {/* Top Loss Reasons */}
        <div className="bg-white rounded-lg border border-gray-200 p-3">
          <div className="flex items-center mb-2">
            <AlertTriangle className="h-4 w-4 text-red-500 mr-2" />
            <h2 className="text-base font-semibold text-gray-900">Top Loss Reasons</h2>
          </div>
          <div className="space-y-2">
            {topLossReasons.map(([reason, count]) => (
              <div key={reason} className="flex items-center justify-between">
                <div className="flex-1">
                  <p className="text-sm font-medium text-gray-900">{reason}</p>
                  <div className="mt-1 bg-gray-200 rounded-full h-2">
                    <div
                      className="bg-red-500 h-2 rounded-full"
                      style={{
                        width: `${(count / (opportunities.length || 1)) * 100}%`,
                      }}
                    ></div>
                  </div>
                </div>
                <span className="ml-4 text-sm font-semibold text-gray-700">
                  {count} ({percentText(count, opportunities.length, 0)}%)
                </span>
              </div>
            ))}
          </div>
        </div>

        {/* Top Competitors */}
        <div className="bg-white rounded-lg border border-gray-200 p-3">
          <div className="flex items-center mb-2">
            <Target className="h-4 w-4 text-orange-500 mr-2" />
            <h2 className="text-base font-semibold text-gray-900">Lost to Competitors</h2>
          </div>
          <div className="space-y-2">
            {topCompetitors.map(([competitor, count], index) => (
              <div
                key={competitor}
                className="flex items-center justify-between p-3 bg-gray-50 rounded-lg"
              >
                <div className="flex items-center space-x-3">
                  <div className="w-8 h-8 rounded-full bg-red-100 flex items-center justify-center font-semibold text-red-700">
                    {index + 1}
                  </div>
                  <div>
                    <p className="font-semibold text-gray-900">{competitor}</p>
                    <p className="text-sm text-gray-500">{count} wins against us</p>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Search and Filters */}
      <div className="bg-white rounded-lg border border-gray-200 p-3 mb-3">
        <div className="flex items-center space-x-3">
          <div className="flex-1">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
              <input
                type="text"
                placeholder="Search lost opportunities..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="h-8 w-full pl-8 rounded border border-gray-300 px-2 text-sm"
              />
            </div>
          </div>
          <select
            value={lostReasonFilter}
            onChange={(e) => setLostReasonFilter(e.target.value)}
            className="h-8 rounded border border-gray-300 px-2 text-sm"
          >
            <option value="all">All Reasons</option>
            {countBy(opportunities.map((opp) => opp.lossReason)).map(([reason]) => (
              <option key={reason} value={reason}>
                {reason}
              </option>
            ))}
          </select>
          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value)}
            className="h-8 rounded border border-gray-300 px-2 text-sm"
          >
            <option value="lostDate">Sort by: Lost Date</option>
            <option value="value">Sort by: Value</option>
            <option value="daysInPipeline">Sort by: Days in Pipeline</option>
          </select>
        </div>
      </div>

      {/* Lost Opportunities List */}
      <div className="space-y-2">
        {filteredOpportunities.map((opp) => (
          <div
            key={opp.id}
            className="bg-white rounded-lg border-2 border-gray-200 p-3"
          >
            <div className="flex items-start justify-between">
              {/* Left Side */}
              <div className="flex-1">
                <div className="flex items-center space-x-3 mb-2">
                  <XCircle className="h-4 w-4 text-red-600 flex-shrink-0" />
                  <h3 className="text-sm font-semibold text-gray-900">{opp.name}</h3>
                  <span className="px-1.5 py-0.5 bg-red-100 text-red-700 text-xs font-semibold rounded">
                    LOST
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-2 mb-2">
                  <div className="flex items-center text-gray-600">
                    <Building2 className="h-4 w-4 mr-2" />
                    <span className="font-medium">{opp.accountName}</span>
                  </div>
                  <div className="flex items-center text-gray-600">
                    <Users className="h-4 w-4 mr-2" />
                    <span>{opp.contactName}</span>
                  </div>
                  <div className="flex items-center text-gray-600">
                    <Calendar className="h-4 w-4 mr-2" />
                    <span>Lost: {dateText(opp.closeDate)}</span>
                  </div>
                  <div className="flex items-center text-gray-600">
                    <Clock className="h-4 w-4 mr-2" />
                    <span>{opp.daysToClose === null ? 'Days in pipeline not known' : `${opp.daysToClose} days in pipeline`}</span>
                  </div>
                </div>

                {/* Loss Reason */}
                <div className="mb-2">
                  <span
                    className={`px-1.5 py-0.5 text-xs font-semibold rounded border ${getLostReasonColor(
                      opp.lossReason
                    )}`}
                  >
                    {opp.lossReason || 'Reason not recorded'}
                  </span>
                </div>

                <div className="flex flex-wrap gap-2 mb-2">
                  {(opp.products ?? []).map((product) => (
                    <span
                      key={product}
                      className="px-2 py-1 bg-gray-100 text-gray-700 text-xs font-medium rounded"
                    >
                      {product}
                    </span>
                  ))}
                </div>

                <div className="grid grid-cols-2 gap-2 text-sm mb-2">
                  <div>
                    <span className="text-gray-500">Owner: </span>
                    <span className="font-semibold text-gray-900">{opp.owner}</span>
                  </div>
                  <div>
                    <span className="text-gray-500">Lost to: </span>
                    <span className="font-semibold text-red-700">{opp.competitor || 'Not recorded'}</span>
                  </div>
                </div>
              </div>

              {/* Right Side - Value Info */}
              <div className="ml-6 text-right">
                <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
                  <p className="text-sm font-medium text-gray-600 mb-1">Lost Value</p>
                  <p className="text-xl font-semibold text-gray-900 mb-2">
                    {compactMoney(Number(opp.value) || 0, opp.currency)}
                  </p>
                </div>
                <div className="mt-3 space-y-2">
                  <Button
                    onClick={() => router.push(`/crm/opportunities/view/${opp.id}`)}
                    className="w-full"
                  >
                    <Eye />
                    <span>View Details</span>
                  </Button>
                                      <Button
                      type="button"
                      onClick={() => handleReopen(opp)}
                      disabled={reopeningId === opp.id}
                      className="w-full"
                    >
                      <RotateCcw />
                      <span>Reopen</span>
                    </Button>
                  <Button
                    variant="outline"
                    onClick={() => handleAnalyzeLoss(opp)}
                    className="w-full"
                  >
                    <FileText />
                    <span>Analysis</span>
                  </Button>
                </div>
              </div>
            </div>
          </div>
        ))}
      </div>

      <CrmDataState loading={loading} error={error} />
      {!loading && !error && filteredOpportunities.length === 0 && (
        <div className="text-center py-6 bg-white rounded-lg border border-gray-200">
          <Info className="mx-auto h-5 w-5 text-gray-400 mb-3" />
          <p className="text-gray-600">No lost opportunities found matching your criteria</p>
        </div>
      )}
      {analysing && (() => {
        const a = analyseLoss(analysing, opportunities);
        const fmt = (n: number) => n.toLocaleString();
        return (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-gray-950/40 p-3" role="dialog" aria-modal="true">
            <div className="w-full max-w-lg rounded-lg bg-white p-3">
              <div className="mb-2 flex items-start justify-between">
                <div>
                  <h3 className="text-sm font-semibold text-gray-900">Loss analysis</h3>
                  <p className="text-sm text-gray-600">{analysing.name} · {analysing.accountName}</p>
                </div>
                <button onClick={() => setAnalysing(null)} className="text-gray-500 hover:text-gray-800" aria-label="Close">✕</button>
              </div>
              <dl className="grid grid-cols-2 gap-2 text-sm">
                <div><dt className="text-gray-500">Reason</dt><dd className="font-medium">{analysing.lossReason || '—'}</dd></div>
                <div><dt className="text-gray-500">Lost to</dt><dd className="font-medium">{analysing.competitor || '—'}</dd></div>
                <div>
                  <dt className="text-gray-500">Days in pipeline</dt>
                  <dd className="font-medium">
                    {analysing.daysToClose ?? '—'}
                    {a.avgDaysInPipeline !== null && ` (other losses avg ${a.avgDaysInPipeline})`}
                  </dd>
                </div>
              </dl>
              <div className="mt-3 space-y-2 rounded-lg bg-gray-50 p-3 text-sm text-gray-700">
                <p>
                  <strong>{a.sameReason.count}</strong> lost deals ({a.sameReason.share}%) give the reason &quot;{analysing.lossReason || '—'}&quot;, worth {fmt(a.sameReason.value)} in total.
                </p>
                {a.sameCompetitor && (
                  <p>
                    <strong>{a.sameCompetitor.count}</strong> lost to {analysing.competitor}, worth {fmt(a.sameCompetitor.value)}.
                  </p>
                )}
                <p><strong>{a.sameSource}</strong> lost deals came from the same source ({analysing.source || '—'}).</p>
              </div>
              <div className="mt-3 flex justify-end gap-2">
                <Button variant="outline" size="sm" onClick={() => router.push(`/crm/opportunities/view/${analysing.id}`)}>Open deal</Button>
                <Button size="sm" onClick={() => setAnalysing(null)}>Close</Button>
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
}
