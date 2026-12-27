'use client';

import { Button } from '@/components/ui/button';
import { dateText, percentText } from '@/lib/date-text';
import { useState, useEffect } from 'react';
import { downloadCaseStudyPdf } from '@/lib/crm/document-pdf';
import { useRouter } from 'next/navigation';
import { crmService } from '@/services/crm.service';
import {
  Award,
  Banknote,
  Calendar,
  Users,
  Building2,
  Eye,
  FileText,
  Search,
  Trophy,
  Star,
  CheckCircle,
  Clock,
  Target,
} from 'lucide-react';
import { useToast } from '@/components/ui';
import { compactMoney, sharedCurrency } from '@/lib/currency';
import CrmDataState from '@/components/crm/CrmDataState';
import {
  averageDays,
  countBy,
  inClosePeriod,
  opportunityRow,
  type ClosePeriod,
  type OpportunityRow,
} from '@/lib/crm/opportunity-stages';

export default function WonOpportunitiesPage() {
  const router = useRouter();
  const { addToast } = useToast();
  const [opportunities, setOpportunities] = useState<OpportunityRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const data = await crmService.opportunityViews.getWon();
        if (active) setOpportunities((data?.opportunities ?? []).map(opportunityRow));
      } catch (e) {
        if (active) setError(e instanceof Error ? e.message : 'Could not load the won opportunities');
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, []);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedPeriod, setSelectedPeriod] = useState<ClosePeriod>('all');
  const [sortBy, setSortBy] = useState('closeDate');

  // The figures follow the period picked; the list also follows the search.
  const closed = opportunities.filter((opp) => inClosePeriod(opp.closeDate, selectedPeriod));

  // Calculate statistics
  const totalRevenue = closed.reduce((sum, opp) => sum + opp.value, 0);
  const stats = {
    totalWon: closed.length,
    totalRevenue,
    avgDealSize: totalRevenue / (closed.length || 1),
    avgDaysToClose: averageDays(closed.map((opp) => opp.daysToClose)),
  };

  const topWinReasons = countBy(closed.map((opp) => opp.winReason)).slice(0, 5);

  // Top performers
  const performerStats = closed.reduce((acc, opp) => {
    if (!opp.owner) return acc;
    if (!acc[opp.owner]) {
      acc[opp.owner] = { count: 0, value: 0 };
    }
    acc[opp.owner].count += 1;
    acc[opp.owner].value += opp.value;
    return acc;
  }, {} as Record<string, { count: number; value: number }>);

  const topPerformers = Object.entries(performerStats)
    .map(([name, stats]) => ({ name, ...stats }))
    .sort((a, b) => b.value - a.value)
    .slice(0, 3);

  const filteredOpportunities = closed
    .filter((opp) => {
      const matchesSearch =
        (opp.name ?? '').toLowerCase().includes(searchQuery.toLowerCase()) ||
        (opp.accountName ?? '').toLowerCase().includes(searchQuery.toLowerCase());
      return matchesSearch;
    })
    .sort((a, b) => {
      switch (sortBy) {
        case 'value':
          return b.value - a.value;
        case 'closeDate':
          return new Date(b.closeDate).getTime() - new Date(a.closeDate).getTime();
        case 'daysToClose':
          return (a.daysToClose ?? Infinity) - (b.daysToClose ?? Infinity);
        default:
          return 0;
      }
    });

  // Handler for Case Study button
  const handleGenerateCaseStudy = (opp: OpportunityRow) => {
    downloadCaseStudyPdf({ ...opp, competitorName: opp.competitor });
    addToast({ title: 'Case Study Draft', message: `Downloaded a draft for "${opp.name}" from the deal record.`, variant: 'success' });
  };

  return (
    <div className="p-3">
      {/* Statistics Cards */}
      <div className="grid grid-cols-1 md:grid-cols-5 gap-2 mb-2">
        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-gray-600">Total Won</p>
              <p className="text-xl font-semibold text-gray-900 mt-1">{stats.totalWon}</p>
            </div>
            <Trophy className="h-4 w-4 text-gray-400" />
          </div>
        </div>

        <div className="rounded-lg md:col-span-2 px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-gray-600">Total Revenue</p>
              <p className="text-xl font-semibold text-gray-900 mt-1">
                {compactMoney(Number(stats.totalRevenue) || 0, sharedCurrency(closed))}
              </p>
            </div>
            <Banknote className="h-4 w-4 text-gray-400" />
          </div>
        </div>

        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-gray-600">Avg Deal Size</p>
              <p className="text-xl font-semibold text-gray-900 mt-1">
                {compactMoney(Number(stats.avgDealSize) || 0, sharedCurrency(closed))}
              </p>
            </div>
            <Target className="h-4 w-4 text-gray-400" />
          </div>
        </div>

        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-gray-600">Avg Days to Close</p>
              <p className="text-xl font-semibold text-gray-900 mt-1">{stats.avgDaysToClose ?? '—'}</p>
            </div>
            <Clock className="h-4 w-4 text-gray-400" />
          </div>
        </div>
      </div>

      {/* Top Performers & Win Reasons */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-2 mb-2">
        {/* Top Performers */}
        <div className="bg-white rounded-lg border border-gray-200 p-3">
          <div className="flex items-center mb-2">
            <Star className="h-4 w-4 text-yellow-500 mr-2" />
            <h2 className="text-base font-semibold text-gray-900">Top Performers</h2>
          </div>
          <div className="space-y-2">
            {topPerformers.map((performer, index) => (
              <div
                key={performer.name}
                className="flex items-center justify-between p-3 bg-gray-50 rounded-lg"
              >
                <div className="flex items-center space-x-3">
                  <div
                    className={`w-8 h-8 rounded-full flex items-center justify-center font-semibold text-white ${
                      index === 0
                        ? 'bg-yellow-500'
                        : index === 1
                        ? 'bg-gray-400'
                        : 'bg-orange-400'
                    }`}
                  >
                    {index + 1}
                  </div>
                  <div>
                    <p className="font-semibold text-gray-900">{performer.name}</p>
                    <p className="text-sm text-gray-500">{performer.count} deals</p>
                  </div>
                </div>
                <div className="text-right">
                  <p className="text-base font-semibold text-green-600">
                    {compactMoney(Number(performer.value) || 0)}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Top Win Reasons */}
        <div className="bg-white rounded-lg border border-gray-200 p-3">
          <div className="flex items-center mb-2">
            <CheckCircle className="h-4 w-4 text-green-500 mr-2" />
            <h2 className="text-base font-semibold text-gray-900">Top Win Reasons</h2>
          </div>
          <div className="space-y-2">
            {topWinReasons.map(([reason, count], index) => (
              <div key={reason} className="flex items-center justify-between">
                <div className="flex-1">
                  <p className="text-sm font-medium text-gray-900">{reason}</p>
                  <div className="mt-1 bg-gray-200 rounded-full h-2">
                    <div
                      className="bg-green-500 h-2 rounded-full"
                      style={{
                        width: `${(count / (closed.length || 1)) * 100}%`,
                      }}
                    ></div>
                  </div>
                </div>
                <span className="ml-4 text-sm font-semibold text-gray-700">
                  {count} ({percentText(count, closed.length, 0)}%)
                </span>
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
                placeholder="Search won opportunities..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="h-8 w-full pl-8 rounded border border-gray-300 px-2 text-sm"
              />
            </div>
          </div>
          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value)}
            className="h-8 rounded border border-gray-300 px-2 text-sm"
          >
            <option value="closeDate">Sort by: Close Date</option>
            <option value="value">Sort by: Value</option>
            <option value="daysToClose">Sort by: Days to Close</option>
          </select>
          <select
            value={selectedPeriod}
            onChange={(e) => setSelectedPeriod(e.target.value as ClosePeriod)}
            className="h-8 rounded border border-gray-300 px-2 text-sm"
          >
            <option value="all">All Time</option>
            <option value="thisMonth">This Month</option>
            <option value="lastMonth">Last Month</option>
            <option value="thisQuarter">This Quarter</option>
            <option value="thisYear">This Year</option>
          </select>
        </div>
      </div>

      {/* Won Opportunities List */}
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
                  <CheckCircle className="h-4 w-4 text-green-600 flex-shrink-0" />
                  <h3 className="text-sm font-semibold text-gray-900">{opp.name}</h3>
                  <span className="px-1.5 py-0.5 bg-green-100 text-green-700 text-xs font-semibold rounded">
                    WON
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-2 mb-2">
                  <div className="flex items-center text-gray-600">
                    <Building2 className="h-4 w-4 mr-2" />
                    <span className="font-medium">{opp.accountName}</span>
                  </div>
                  <div className="flex items-center text-gray-600">
                    <Users className="h-4 w-4 mr-2" />
                    <span>{opp.contactName || '—'}</span>
                  </div>
                  <div className="flex items-center text-gray-600">
                    <Calendar className="h-4 w-4 mr-2" />
                    <span>Closed: {dateText(opp.closeDate)}</span>
                  </div>
                  <div className="flex items-center text-gray-600">
                    <Clock className="h-4 w-4 mr-2" />
                    <span>{opp.daysToClose === null ? 'Days to close not known' : `${opp.daysToClose} days to close`}</span>
                  </div>
                </div>

                <div className="flex flex-wrap gap-2 mb-2">
                  {(opp.products ?? []).map((product) => (
                    <span
                      key={product}
                      className="px-2 py-1 bg-blue-50 text-blue-700 text-xs font-medium rounded"
                    >
                      {product}
                    </span>
                  ))}
                </div>

                <div className="flex items-center space-x-3 text-sm">
                  <div>
                    <span className="text-gray-500">Owner: </span>
                    <span className="font-semibold text-gray-900">{opp.owner || '—'}</span>
                  </div>
                  <div>
                    <span className="text-gray-500">Source: </span>
                    <span className="font-semibold text-gray-900">{opp.source || '—'}</span>
                  </div>
                  <div>
                    <span className="text-gray-500">Beat: </span>
                    <span className="font-semibold text-gray-900">{opp.competitor || 'Not recorded'}</span>
                  </div>
                </div>
              </div>

              {/* Right Side - Value Info */}
              <div className="ml-6 text-right">
                <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
                  <p className="text-sm font-medium text-gray-600 mb-1">Deal Value</p>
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
                    variant="outline"
                    onClick={() => handleGenerateCaseStudy(opp)}
                    className="w-full"
                  >
                    <FileText />
                    <span>Case Study</span>
                  </Button>
                </div>
              </div>
            </div>

            {/* Win Reason Badge */}
            <div className="mt-3 pt-3 border-t border-gray-200">
              <div className="flex items-center space-x-2">
                <Award className="h-4 w-4 text-green-600" />
                <span className="text-sm font-medium text-gray-500">Win Reason:</span>
                <span className="text-sm font-semibold text-gray-900">{opp.winReason || 'Not recorded'}</span>
              </div>
            </div>
          </div>
        ))}
      </div>

      <CrmDataState loading={loading} error={error} />
      {!loading && !error && filteredOpportunities.length === 0 && (
        <div className="text-center py-6 bg-white rounded-lg border border-gray-200">
          <Trophy className="mx-auto h-5 w-5 text-gray-400 mb-3" />
          <p className="text-gray-600">No won opportunities found matching your criteria</p>
        </div>
      )}
    </div>
  );
}
