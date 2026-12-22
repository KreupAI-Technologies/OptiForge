'use client';

import { percentText } from '@/lib/date-text';
import { useState, useEffect } from 'react';
import { Users, TrendingUp, BarChart3, PieChart, AlertCircle } from 'lucide-react';
import {
  HrComplianceDocsService,
  DiversityMetricDto,
  LeadershipMetricsDto,
  HiringMetricsDto,
  DepartmentDiversityDto,
} from '@/services/hr-compliance-docs.service';

type DiversityMetric = DiversityMetricDto;

type DepartmentDiversity = DepartmentDiversityDto;

export default function Page() {
  const [selectedCategory, setSelectedCategory] = useState('all');
  const [departmentDiversity, setDepartmentDiversity] = useState<DepartmentDiversity[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [genderMetrics, setGenderMetrics] = useState<DiversityMetric[]>([]);
  const [ageMetrics, setAgeMetrics] = useState<DiversityMetric[]>([]);
  const [disabilityMetrics, setDisabilityMetrics] = useState<DiversityMetric[]>([]);
  const [educationMetrics, setEducationMetrics] = useState<DiversityMetric[]>([]);
  const [ethnicityMetrics, setEthnicityMetrics] = useState<DiversityMetric[]>([]);
  const [leadershipMetrics, setLeadershipMetrics] = useState<LeadershipMetricsDto>({
    totalLeadership: 0,
    maleLeaders: 0,
    femaleLeaders: 0,
    malePercentage: 0,
    femalePercentage: 0,
    targetFemaleLeadership: 30,
  });
  const [hiringMetrics, setHiringMetrics] = useState<HiringMetricsDto>({
    year: new Date().getFullYear(),
    totalHired2025: 0,
    maleHired: 0,
    femaleHired: 0,
    maleHiredPercentage: 0,
    femaleHiredPercentage: 0,
    diverseHires: 0,
    diverseHiresPercentage: 0,
  });

  // Every figure comes from GET /hr/diversity/breakdown?kind=metrics.
  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    HrComplianceDocsService.getDiversityBreakdown('metrics')
      .then((data) => {
        if (cancelled) return;
        setDepartmentDiversity(data.departmentMetrics ?? []);
        setGenderMetrics(data.genderMetrics ?? []);
        setAgeMetrics(data.ageMetrics ?? []);
        setDisabilityMetrics(data.disabilityMetrics ?? []);
        setEducationMetrics(data.educationMetrics ?? []);
        setEthnicityMetrics(data.ethnicityMetrics ?? []);
        if (data.leadershipMetrics) setLeadershipMetrics(data.leadershipMetrics);
        if (data.hiringMetrics) setHiringMetrics(data.hiringMetrics);
      })
      .catch((err) => {
        if (!cancelled) setLoadError(err instanceof Error ? err.message : 'Failed to load diversity metrics');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const totalEmployees = genderMetrics.reduce((sum, m) => sum + (Number(m.total) || 0), 0);
  const targetFemalePercentage = 30;
  const currentFemalePercentage = genderMetrics.find((m) => m.subcategory === 'Female')?.percentage ?? 0;

  const allMetrics = [...genderMetrics, ...ageMetrics, ...disabilityMetrics, ...educationMetrics, ...ethnicityMetrics];

  const filteredMetrics = selectedCategory === 'all'
    ? allMetrics
    : allMetrics.filter(m => (m.category ?? '').toLowerCase() === selectedCategory.toLowerCase());

  return (
    <div className="w-full h-full px-3 py-2">
      <div className="mb-3">
        <h1 className="text-2xl font-bold text-gray-900 flex items-center gap-2">
          <BarChart3 className="h-6 w-6 text-purple-600" />
          Diversity Metrics Dashboard
        </h1>
        <p className="text-sm text-gray-600 mt-1">Comprehensive workforce diversity analytics and insights</p>
      </div>

      {loading && (
        <div className="mb-3 flex items-center gap-2 rounded-lg border border-blue-200 bg-blue-50 px-4 py-3 text-sm text-blue-700">
          <div className="h-4 w-4 animate-spin rounded-full border-2 border-blue-300 border-t-blue-600" />
          Loading diversity metrics…
        </div>
      )}
      {loadError && !loading && (
        <div className="mb-3 flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          <AlertCircle className="h-4 w-4" />
          {loadError}
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-4 gap-2 mb-3">
        <div className="bg-gradient-to-br from-blue-50 to-blue-100 rounded-lg shadow-sm border border-blue-200 p-3">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs font-semibold text-blue-600 uppercase tracking-wide">Total Employees</p>
              <p className="text-3xl font-bold text-blue-900 mt-1">{totalEmployees}</p>
            </div>
            <Users className="h-10 w-10 text-blue-600 opacity-60" />
          </div>
        </div>

        <div className="bg-gradient-to-br from-pink-50 to-pink-100 rounded-lg shadow-sm border border-pink-200 p-3">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs font-semibold text-pink-600 uppercase tracking-wide">Female %</p>
              <p className="text-3xl font-bold text-pink-900 mt-1">{currentFemalePercentage}%</p>
              <p className="text-xs text-pink-700 mt-1">Target: {targetFemalePercentage}%</p>
            </div>
            <TrendingUp className="h-10 w-10 text-pink-600 opacity-60" />
          </div>
        </div>

        <div className="bg-gradient-to-br from-purple-50 to-purple-100 rounded-lg shadow-sm border border-purple-200 p-3">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs font-semibold text-purple-600 uppercase tracking-wide">Women in Leadership</p>
              <p className="text-3xl font-bold text-purple-900 mt-1">{leadershipMetrics.femalePercentage}%</p>
              <p className="text-xs text-purple-700 mt-1">{leadershipMetrics.femaleLeaders} of {leadershipMetrics.totalLeadership} leaders</p>
            </div>
            <Users className="h-10 w-10 text-purple-600 opacity-60" />
          </div>
        </div>

        <div className="bg-gradient-to-br from-green-50 to-green-100 rounded-lg shadow-sm border border-green-200 p-3">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs font-semibold text-green-600 uppercase tracking-wide">Diverse Hires {hiringMetrics.year}</p>
              <p className="text-3xl font-bold text-green-900 mt-1">{hiringMetrics.diverseHiresPercentage}%</p>
              <p className="text-xs text-green-700 mt-1">{hiringMetrics.diverseHires} of {hiringMetrics.totalHired2025}</p>
            </div>
            <TrendingUp className="h-10 w-10 text-green-600 opacity-60" />
          </div>
        </div>
      </div>

      <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-3 mb-3">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Category</label>
            <select value={selectedCategory} onChange={(e) => setSelectedCategory(e.target.value)} className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-purple-500">
              <option value="all">All Categories</option>
              <option value="gender">Gender</option>
              <option value="age">Age</option>
              <option value="disability">Disability</option>
              <option value="education">Education</option>
              <option value="ethnicity">Ethnicity</option>
            </select>
          </div>

          <div className="text-sm text-gray-600 self-end">
            Shares are of current employees; trends compare with the workforce of 12 months ago. Disability and ethnicity are not recorded on employee records.
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-3 mb-3">
        <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-3">
          <div className="flex items-center gap-2 mb-2">
            <PieChart className="h-5 w-5 text-purple-600" />
            <h2 className="text-lg font-bold text-gray-900">Diversity Breakdown</h2>
          </div>
          <div className="space-y-3">
            {filteredMetrics.map((metric, index) => (
              <div key={index} className="border-b border-gray-100 pb-3 last:border-b-0">
                <div className="flex items-center justify-between mb-2">
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-medium text-gray-900">{metric.subcategory}</span>
                    <span className="text-xs text-gray-500">({metric.category})</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-bold text-gray-900">{metric.percentage}%</span>
                    {metric.trend === 'up' && (
                      <span className="text-xs text-green-600 flex items-center gap-1">
                        <TrendingUp className="h-3 w-3" />
                        +{metric.trendValue}%
                      </span>
                    )}
                    {metric.trend === 'down' && (
                      <span className="text-xs text-red-600 flex items-center gap-1">
                        <TrendingUp className="h-3 w-3 rotate-180" />
                        -{metric.trendValue}%
                      </span>
                    )}
                    {metric.trend === 'stable' && (
                      <span className="text-xs text-gray-500">stable</span>
                    )}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <div className="flex-1 bg-gray-200 rounded-full h-2">
                    <div
                      className="bg-purple-600 h-2 rounded-full"
                      style={{ width: `${metric.percentage}%` }}
                    />
                  </div>
                  <span className="text-xs text-gray-600 w-16 text-right">{metric.total} emp</span>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-3">
          <div className="flex items-center gap-2 mb-2">
            <Users className="h-5 w-5 text-purple-600" />
            <h2 className="text-lg font-bold text-gray-900">{hiringMetrics.year} Hiring Diversity</h2>
          </div>
          <div className="space-y-2">
            <div className="bg-blue-50 rounded-lg p-3 border border-blue-200">
              <p className="text-xs text-blue-600 uppercase font-medium mb-2">Total Hires</p>
              <p className="text-3xl font-bold text-blue-900">{hiringMetrics.totalHired2025}</p>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div className="bg-purple-50 rounded-lg p-3 border border-purple-200">
                <p className="text-xs text-purple-600 uppercase font-medium mb-1">Male Hires</p>
                <p className="text-2xl font-bold text-purple-900">{hiringMetrics.maleHired}</p>
                <p className="text-xs text-purple-700 mt-1">{hiringMetrics.maleHiredPercentage}%</p>
              </div>
              <div className="bg-pink-50 rounded-lg p-3 border border-pink-200">
                <p className="text-xs text-pink-600 uppercase font-medium mb-1">Female Hires</p>
                <p className="text-2xl font-bold text-pink-900">{hiringMetrics.femaleHired}</p>
                <p className="text-xs text-pink-700 mt-1">{hiringMetrics.femaleHiredPercentage}%</p>
              </div>
            </div>
            <div className="bg-green-50 rounded-lg p-3 border border-green-200">
              <p className="text-xs text-green-600 uppercase font-medium mb-1">Diverse Background Hires</p>
              <div className="flex items-center justify-between">
                <p className="text-2xl font-bold text-green-900">{hiringMetrics.diverseHires}</p>
                <p className="text-sm text-green-700">{hiringMetrics.diverseHiresPercentage}%</p>
              </div>
              <p className="text-xs text-green-600 mt-2">Female and other-gender hires this year</p>
            </div>
          </div>
        </div>
      </div>

      <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-3 mb-3">
        <div className="flex items-center gap-2 mb-2">
          <BarChart3 className="h-5 w-5 text-purple-600" />
          <h2 className="text-lg font-bold text-gray-900">Department-wise Gender Distribution</h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead>
              <tr className="bg-gray-50 border-b border-gray-200">
                <th className="px-4 py-3 text-left text-xs font-semibold text-gray-600 uppercase">Department</th>
                <th className="px-4 py-3 text-center text-xs font-semibold text-gray-600 uppercase">Total</th>
                <th className="px-4 py-3 text-center text-xs font-semibold text-gray-600 uppercase">Male</th>
                <th className="px-4 py-3 text-center text-xs font-semibold text-gray-600 uppercase">Female</th>
                <th className="px-4 py-3 text-center text-xs font-semibold text-gray-600 uppercase">Other</th>
                <th className="px-4 py-3 text-left text-xs font-semibold text-gray-600 uppercase">Distribution</th>
              </tr>
            </thead>
            <tbody>
              {departmentDiversity.map((dept, index) => (
                <tr key={index} className="border-b border-gray-100 hover:bg-gray-50">
                  <td className="px-4 py-3 text-sm font-medium text-gray-900">{dept.department}</td>
                  <td className="px-4 py-3 text-sm text-center font-bold text-gray-900">{dept.totalEmployees}</td>
                  <td className="px-4 py-3 text-sm text-center">
                    <div className="flex flex-col items-center">
                      <span className="font-bold text-blue-700">{dept.male}</span>
                      <span className="text-xs text-blue-600">{Number(dept.malePercentage ?? 0).toFixed(1)}%</span>
                    </div>
                  </td>
                  <td className="px-4 py-3 text-sm text-center">
                    <div className="flex flex-col items-center">
                      <span className="font-bold text-pink-700">{dept.female}</span>
                      <span className="text-xs text-pink-600">{Number(dept.femalePercentage ?? 0).toFixed(1)}%</span>
                    </div>
                  </td>
                  <td className="px-4 py-3 text-sm text-center">
                    <div className="flex flex-col items-center">
                      <span className="font-bold text-purple-700">{dept.other}</span>
                      <span className="text-xs text-purple-600">{Number(dept.otherPercentage ?? 0).toFixed(1)}%</span>
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-1">
                      <div className="flex-1 flex h-4 rounded-full overflow-hidden">
                        <div className="bg-blue-500" style={{ width: `${dept.malePercentage}%` }} title={`Male: ${Number(dept.malePercentage ?? 0).toFixed(1)}%`} />
                        <div className="bg-pink-500" style={{ width: `${dept.femalePercentage}%` }} title={`Female: ${Number(dept.femalePercentage ?? 0).toFixed(1)}%`} />
                        <div className="bg-purple-500" style={{ width: `${dept.otherPercentage}%` }} title={`Other: ${Number(dept.otherPercentage ?? 0).toFixed(1)}%`} />
                      </div>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className="bg-gradient-to-br from-purple-50 to-purple-100 rounded-lg shadow-sm border border-purple-200 p-3">
        <div className="flex items-center gap-2 mb-2">
          <Users className="h-5 w-5 text-purple-600" />
          <h2 className="text-lg font-bold text-purple-900">Leadership Diversity</h2>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
          <div className="bg-white rounded-lg p-3">
            <p className="text-xs text-gray-600 uppercase font-medium mb-1">Total Leaders</p>
            <p className="text-3xl font-bold text-gray-900">{leadershipMetrics.totalLeadership}</p>
            <p className="text-xs text-gray-600 mt-2">Directors, Managers, Team Leads</p>
          </div>
          <div className="bg-white rounded-lg p-3">
            <p className="text-xs text-gray-600 uppercase font-medium mb-1">Women in Leadership</p>
            <p className="text-3xl font-bold text-pink-700">{leadershipMetrics.femaleLeaders}</p>
            <p className="text-xs text-pink-600 mt-2">{leadershipMetrics.femalePercentage}% of leadership</p>
          </div>
          <div className="bg-white rounded-lg p-3">
            <p className="text-xs text-gray-600 uppercase font-medium mb-1">Target Achievement</p>
            <p className="text-3xl font-bold text-orange-700">{percentText(leadershipMetrics.femalePercentage, leadershipMetrics.targetFemaleLeadership, 1)}%</p>
            <p className="text-xs text-orange-600 mt-2">Target: {leadershipMetrics.targetFemaleLeadership}%</p>
          </div>
        </div>
      </div>
    </div>
  );
}
