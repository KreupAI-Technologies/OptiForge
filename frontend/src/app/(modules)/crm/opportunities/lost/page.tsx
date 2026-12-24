'use client';

import { Button } from '@/components/ui/button';
import { dateText, percentText } from '@/lib/date-text';
import { useState, useEffect } from 'react';
import { analyseLoss } from '@/components/crm/loss-analysis';
import { useRouter } from 'next/navigation';
import { crmService } from '@/services/crm.service';
import { leadService } from '@/services/lead.service';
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
  AlertCircle,
  FileText,
  MessageSquare,
  Info,
} from 'lucide-react';
import { useToast } from '@/components/ui';
import { compactMoney, sharedCurrency } from '@/lib/currency';

interface LostOpportunity {
  id: string;
  name: string;
  accountName: string;
  contactName: string;
  value: number;
  lostDate: string;
  daysInPipeline: number;
  owner: string;
  products: string[];
  source: string;
  stage: string;
  lostReason: string;
  lostToCompetitor: string;
  competitorPrice?: number;
  ourPrice: number;
  feedback?: string;
  createdDate: string;
  followUpDate?: string;
  canReopen: boolean; currency?: string;
}

export default function LostOpportunitiesPage() {
  const router = useRouter();
  const { addToast } = useToast();
  const [opportunities, setOpportunities] = useState<LostOpportunity[]>([]);
  const [reopeningId, setReopeningId] = useState<string | null>(null);
  const [analysing, setAnalysing] = useState<LostOpportunity | null>(null);

  // Lost opportunities are leads with status "lost"; reopening puts the lead back to qualified.
  const handleReopen = async (opp: LostOpportunity) => {
    if (!window.confirm(`Reopen "${opp.name}"? It goes back into the pipeline as qualified.`)) return;
    setReopeningId(opp.id);
    try {
      await leadService.updateLead(opp.id, { status: 'qualified' });
      setOpportunities((prev) => prev.filter((o) => o.id !== opp.id));
      addToast({ title: 'Opportunity reopened', message: `${opp.name} is back in the pipeline as qualified.`, variant: 'success' });
    } catch (e) {
      addToast({ title: 'Could not reopen', message: e instanceof Error ? e.message : 'Update failed', variant: 'error' });
    } finally {
      setReopeningId(null);
    }
  };

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const data = await crmService.opportunityViews.getLost();
        if (!active) return;
        const rows = Array.isArray(data?.opportunities) ? data.opportunities : [];
        setOpportunities(
          rows.map((o: any) => ({
            id: String(o?.id ?? ''),
            name: o?.name ?? '',
            accountName: o?.account ?? '',
            contactName: o?.contact ?? '',
            value: Number(o?.value ?? 0),
            lostDate: o?.expectedCloseDate ?? '',
            daysInPipeline: 0,
            owner: o?.owner ?? '',
            products: [],
            source: o?.source ?? '',
            stage: o?.stage ?? '',
            lostReason: '',
            lostToCompetitor: '',
            ourPrice: Number(o?.value ?? 0),
            createdDate: '',
            canReopen: true, currency: o?.currency,
          })),
        );
      } catch {
        if (active) setOpportunities([]);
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
  const stats = {
    totalLost: opportunities.length,
    totalValue: opportunities.reduce((sum, opp) => sum + (Number(opp.value) || 0), 0),
    avgDealSize: opportunities.reduce((sum, opp) => sum + (Number(opp.value) || 0), 0) / (opportunities.length || 1),
    avgDaysInPipeline: Math.round(
      opportunities.reduce((sum, opp) => sum + (Number(opp.daysInPipeline) || 0), 0) / (opportunities.length || 1)
    ),
    canReopenCount: opportunities.filter((opp) => opp.canReopen).length,
    priceLosses: opportunities.filter((opp) => opp.lostReason === 'Price too high').length,
  };

  // Loss reasons breakdown
  const lossReasonCounts = opportunities.reduce((acc, opp) => {
    acc[opp.lostReason] = (acc[opp.lostReason] || 0) + 1;
    return acc;
  }, {} as Record<string, number>);

  const topLossReasons = Object.entries(lossReasonCounts)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5);

  // Competitor analysis
  const competitorWins = opportunities.reduce((acc, opp) => {
    if (opp.lostToCompetitor && opp.lostToCompetitor !== 'N/A - Project on hold') {
      acc[opp.lostToCompetitor] = (acc[opp.lostToCompetitor] || 0) + 1;
    }
    return acc;
  }, {} as Record<string, number>);

  const topCompetitors = Object.entries(competitorWins)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5);

  const filteredOpportunities = opportunities
    .filter((opp) => {
      const matchesSearch =
        (opp.name ?? '').toLowerCase().includes(searchQuery.toLowerCase()) ||
        (opp.accountName ?? '').toLowerCase().includes(searchQuery.toLowerCase());
      const matchesReason =
        lostReasonFilter === 'all' || opp.lostReason === lostReasonFilter;
      return matchesSearch && matchesReason;
    })
    .sort((a, b) => {
      switch (sortBy) {
        case 'value':
          return b.value - a.value;
        case 'lostDate':
          return new Date(b.lostDate).getTime() - new Date(a.lostDate).getTime();
        case 'daysInPipeline':
          return b.daysInPipeline - a.daysInPipeline;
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
  const handleAnalyzeLoss = (opp: LostOpportunity) => {
    setAnalysing(opp);
  };

  return (
    <div className="p-3">
      {/* Statistics Cards */}
      <div className="grid grid-cols-1 md:grid-cols-6 gap-2 mb-2">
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
              <p className="text-xl font-semibold text-gray-900 mt-1">{stats.avgDaysInPipeline}</p>
            </div>
            <Clock className="h-4 w-4 text-gray-400" />
          </div>
        </div>

        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-gray-600">Can Reopen</p>
              <p className="text-xl font-semibold text-gray-900 mt-1">{stats.canReopenCount}</p>
            </div>
            <RotateCcw className="h-4 w-4 text-gray-400" />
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
            {Object.keys(lossReasonCounts).map((reason) => (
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
                  {opp.canReopen && (
                    <span className="px-1.5 py-0.5 bg-green-100 text-green-700 text-xs font-semibold rounded flex items-center">
                      <RotateCcw className="h-3 w-3 mr-1" />
                      Can Reopen
                    </span>
                  )}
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
                    <span>Lost: {dateText(opp.lostDate)}</span>
                  </div>
                  <div className="flex items-center text-gray-600">
                    <Clock className="h-4 w-4 mr-2" />
                    <span>{opp.daysInPipeline} days in pipeline</span>
                  </div>
                </div>

                {/* Loss Reason */}
                <div className="mb-2">
                  <span
                    className={`px-1.5 py-0.5 text-xs font-semibold rounded border ${getLostReasonColor(
                      opp.lostReason
                    )}`}
                  >
                    {opp.lostReason}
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
                    <span className="text-gray-500">Stage: </span>
                    <span className="font-semibold text-gray-900">{opp.stage}</span>
                  </div>
                  <div>
                    <span className="text-gray-500">Owner: </span>
                    <span className="font-semibold text-gray-900">{opp.owner}</span>
                  </div>
                  <div>
                    <span className="text-gray-500">Lost to: </span>
                    <span className="font-semibold text-red-700">{opp.lostToCompetitor}</span>
                  </div>
                  {opp.followUpDate && (
                    <div>
                      <span className="text-gray-500">Follow-up: </span>
                      <span className="font-semibold text-green-700">
                        {dateText(opp.followUpDate)}
                      </span>
                    </div>
                  )}
                </div>

                {/* Price Comparison */}
                {opp.competitorPrice && (
                  <div className="mb-2 p-3 bg-amber-50 border border-amber-200 rounded-lg">
                    <div className="flex items-center justify-between">
                      <div>
                        <p className="text-sm text-gray-600">Our Price</p>
                        <p className="text-base font-semibold text-gray-900">
                          {compactMoney(Number(opp.ourPrice) || 0, opp.currency)}
                        </p>
                      </div>
                      <AlertCircle className="h-4 w-4 text-amber-600" />
                      <div>
                        <p className="text-sm text-gray-600">Competitor Price</p>
                        <p className="text-base font-semibold text-red-700">
                          {compactMoney(Number(opp.competitorPrice) || 0, opp.currency)}
                        </p>
                      </div>
                      <div>
                        <p className="text-sm text-gray-600">Difference</p>
                        <p className="text-base font-semibold text-amber-700">
                          {compactMoney(opp.ourPrice - opp.competitorPrice, opp.currency)} (
                          {percentText(opp.ourPrice - opp.competitorPrice, opp.ourPrice, 1)}
                          %)
                        </p>
                      </div>
                    </div>
                  </div>
                )}

                {/* Feedback */}
                {opp.feedback && (
                  <div className="mt-3 p-3 bg-blue-50 border border-blue-200 rounded">
                    <div className="flex items-start">
                      <MessageSquare className="h-4 w-4 text-blue-600 mr-2 mt-0.5 flex-shrink-0" />
                      <div>
                        <p className="text-sm font-medium text-blue-900 mb-1">Customer Feedback</p>
                        <p className="text-sm text-gray-700">"{opp.feedback}"</p>
                      </div>
                    </div>
                  </div>
                )}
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
                  {opp.canReopen && (
                    <Button
                      type="button"
                      onClick={() => handleReopen(opp)}
                      disabled={reopeningId === opp.id}
                      className="w-full"
                    >
                      <RotateCcw />
                      <span>Reopen</span>
                    </Button>
                  )}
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

      {filteredOpportunities.length === 0 && (
        <div className="text-center py-6 bg-white rounded-lg border border-gray-200">
          <Info className="h-5 w-5 text-gray-400 mb-3" />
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
                <div><dt className="text-gray-500">Reason</dt><dd className="font-medium">{analysing.lostReason || '—'}</dd></div>
                <div><dt className="text-gray-500">Lost to</dt><dd className="font-medium">{analysing.lostToCompetitor || '—'}</dd></div>
                <div>
                  <dt className="text-gray-500">Price gap vs competitor</dt>
                  <dd className="font-medium">{a.priceGap === null ? 'competitor price not recorded' : `${fmt(a.priceGap)} (${a.priceGapPercent}%)`}</dd>
                </div>
                <div>
                  <dt className="text-gray-500">Days in pipeline</dt>
                  <dd className="font-medium">
                    {analysing.daysInPipeline}
                    {a.avgDaysInPipeline !== null && ` (other losses avg ${a.avgDaysInPipeline})`}
                  </dd>
                </div>
              </dl>
              <div className="mt-3 space-y-2 rounded-lg bg-gray-50 p-3 text-sm text-gray-700">
                <p>
                  <strong>{a.sameReason.count}</strong> lost deals ({a.sameReason.share}%) give the reason &quot;{analysing.lostReason || '—'}&quot;, worth {fmt(a.sameReason.value)} in total.
                </p>
                {a.sameCompetitor && (
                  <p>
                    <strong>{a.sameCompetitor.count}</strong> lost to {analysing.lostToCompetitor}, worth {fmt(a.sameCompetitor.value)}
                    {a.sameCompetitor.avgPriceGapPercent !== null && `; on average we were ${a.sameCompetitor.avgPriceGapPercent}% above their price`}.
                  </p>
                )}
                <p><strong>{a.sameSource}</strong> lost deals came from the same source ({analysing.source || '—'}).</p>
                {analysing.feedback && <p className="italic">Customer feedback: {analysing.feedback}</p>}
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
