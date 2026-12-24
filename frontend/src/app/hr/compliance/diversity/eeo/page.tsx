'use client';

import { DataGrid } from '@/components/data-grid';
import { Button } from '@/components/ui/button';
import { percentOf, percentText } from '@/lib/date-text';
import { useState, useEffect } from 'react';
import { Users, Download, TrendingUp, CheckCircle, AlertCircle } from 'lucide-react';
import {
  HrComplianceDocsService,
  EEOCategoryDto,
  PromotionDataDto,
  CompensationDataDto,
  EeoTrainingDataDto,
} from '@/services/hr-compliance-docs.service';
import { neutralizeCsvFormulas } from '@/lib/csv';
import { compactMoney, currencySign } from '@/lib/currency';

type EEOCategory = EEOCategoryDto;

interface HiringData {
  year: string;
  quarter: string;
  totalApplications: number;
  maleApplicants: number;
  femaleApplicants: number;
  diverseApplicants: number;
  totalHired: number;
  maleHired: number;
  femaleHired: number;
  diverseHired: number;
  selectionRate: number;
}

export default function Page() {
  const selectedYear = String(new Date().getFullYear());
  const [selectedCategory, setSelectedCategory] = useState('all');

  // Computed by GET /hr/diversity/breakdown?kind=eeo from employees,
  // promotions (last 12 months) and completed training.
  const [eeoCategories, setEeoCategories] = useState<EEOCategory[]>([]);

  const [promotionData, setPromotionData] = useState<PromotionDataDto>({
    totalPromotions: 0,
    malePromoted: 0,
    femalePromoted: 0,
    malePromotionRate: 0,
    femalePromotionRate: 0,
    targetFemalePromotionRate: 30,
  });

  const [compensationData, setCompensationData] = useState<CompensationDataDto>({
    avgMaleSalary: 0,
    avgFemaleSalary: 0,
    genderPayGap: 0,
    targetPayGap: 5,
    compliant: false,
  });

  const [trainingData, setTrainingData] = useState<EeoTrainingDataDto>({
    totalTrainingHours: 0,
    maleTrainingHours: 0,
    femaleTrainingHours: 0,
    avgMaleTraining: 0,
    avgFemaleTraining: 0,
    diversityTrainingCompleted: 0,
    diversityTrainingTarget: 0,
  });
  const [breakdownError, setBreakdownError] = useState<string | null>(null);

  const [hiringData2025, setHiringData2025] = useState<HiringData[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    HrComplianceDocsService.getDiversityBreakdown('eeo')
      .then((data) => {
        if (cancelled) return;
        setEeoCategories(data.eeoCategories ?? []);
        if (data.promotionData) setPromotionData(data.promotionData);
        if (data.compensationData) setCompensationData(data.compensationData);
        if (data.trainingData) setTrainingData(data.trainingData);
      })
      .catch((err) => {
        if (!cancelled) setBreakdownError(err instanceof Error ? err.message : 'Failed to load EEO figures');
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      setLoading(true);
      setLoadError(null);
      try {
        const rows = await HrComplianceDocsService.getDocuments('diversity');
        const mapped: HiringData[] = rows.map((row) => {
          const meta = (row.meta || {}) as any;
          return {
            year: meta.year ?? '',
            quarter: meta.quarter ?? '',
            totalApplications: meta.totalApplications ?? 0,
            maleApplicants: meta.maleApplicants ?? 0,
            femaleApplicants: meta.femaleApplicants ?? 0,
            diverseApplicants: meta.diverseApplicants ?? 0,
            totalHired: meta.totalHired ?? 0,
            maleHired: meta.maleHired ?? 0,
            femaleHired: meta.femaleHired ?? 0,
            diverseHired: meta.diverseHired ?? 0,
            selectionRate: meta.selectionRate ?? 0,
          };
        });
        if (!cancelled) setHiringData2025(mapped);
      } catch (err) {
        if (!cancelled) {
          setLoadError(err instanceof Error ? err.message : 'Failed to load EEO hiring data');
          setHiringData2025([]);
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    load();
    return () => {
      cancelled = true;
    };
  }, []);

  const handleDownloadEEO = () => {
    const escape = (v: string) => `"${(String(v) ?? '').replace(/"/g, '""')}"`;
    const catHeaders = ['Category', 'Total', 'Male', 'Female', 'Other', 'Female %', 'Target Female %', 'Target Met'];
    const catRows = eeoCategories.map(c => [
      c.category, String(c.total), String(c.male), String(c.female), String(c.other),
      percentOf(c.female, c.total) + '%', c.targetFemale + '%', c.targetMet ? 'Yes' : 'No'
    ]);
    const hiringHeaders = ['Year', 'Quarter', 'Total Applications', 'Male Applicants', 'Female Applicants', 'Diverse Applicants', 'Total Hired', 'Male Hired', 'Female Hired', 'Diverse Hired', 'Selection Rate'];
    const hiringRows = hiringData2025.map(d => [
      d.year, d.quarter, String(d.totalApplications), String(d.maleApplicants), String(d.femaleApplicants), String(d.diverseApplicants),
      String(d.totalHired), String(d.maleHired), String(d.femaleHired), String(d.diverseHired), String(d.selectionRate)
    ]);
    const lines: string[] = [
      'EEO-1 Report - ' + selectedYear,
      '',
      'Job Category Breakdown',
      catHeaders.map(escape).join(','),
      ...catRows.map(row => row.map(escape).join(',')),
      '',
      selectedYear + ' Hiring Statistics',
      hiringHeaders.map(escape).join(','),
      ...hiringRows.map(row => row.map(escape).join(',')),
      '',
      'Promotions & Advancement',
      escape('Total Promotions') + ',' + escape(String(promotionData.totalPromotions)),
      escape('Male Promoted') + ',' + escape(String(promotionData.malePromoted)) + ',' + escape(promotionData.malePromotionRate + '%'),
      escape('Female Promoted') + ',' + escape(String(promotionData.femalePromoted)) + ',' + escape(promotionData.femalePromotionRate + '%'),
      '',
      'Compensation Equity',
      escape('Avg Male Salary') + ',' + escape(currencySign() + ((Number(compensationData.avgMaleSalary) || 0) / 100000).toFixed(1) + 'L'),
      escape('Avg Female Salary') + ',' + escape(currencySign() + ((Number(compensationData.avgFemaleSalary) || 0) / 100000).toFixed(1) + 'L'),
      escape('Gender Pay Gap') + ',' + escape(compensationData.genderPayGap + '%'),
      '',
      'Training & Development',
      escape('Total Training Hours') + ',' + escape(String(trainingData.totalTrainingHours)),
      escape('Avg Male Training Hours') + ',' + escape(String(trainingData.avgMaleTraining)),
      escape('Avg Female Training Hours') + ',' + escape(String(trainingData.avgFemaleTraining)),
    ];
    const csv = lines.join('\n');
    const blob = new Blob([neutralizeCsvFormulas(csv)], { type: 'text/csv;charset=utf-8;' });
    const blobUrl = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = blobUrl;
    a.download = `eeo-1-report-${selectedYear}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(blobUrl);
  };

  const filteredCategories = selectedCategory === 'all'
    ? eeoCategories
    : eeoCategories.filter(c => (c.category ?? '').toLowerCase().includes(selectedCategory.toLowerCase()));

  const totalEmployees = eeoCategories.reduce((sum, cat) => sum + (Number(cat.total) || 0), 0);
  const totalMale = eeoCategories.reduce((sum, cat) => sum + (Number(cat.male) || 0), 0);
  const totalFemale = eeoCategories.reduce((sum, cat) => sum + (Number(cat.female) || 0), 0);
  const totalOther = eeoCategories.reduce((sum, cat) => sum + (Number(cat.other) || 0), 0);
  const femalePercentage = percentOf(totalFemale, totalEmployees);
  // The categories' own targets, weighted by the people in them.
  const overallFemaleTarget =
    totalEmployees > 0 ? Math.round(eeoCategories.reduce((sum, c) => sum + c.targetFemale * c.total, 0) / totalEmployees) : 0;
  const categoriesMeetingTarget = eeoCategories.filter(c => c.targetMet).length;

  return (
    <div className="p-3">
      <div className="mb-2">
        <h1 className="text-xl font-semibold text-gray-900 flex items-center gap-2">
          Equal Employment Opportunity (EEO) Reports
        </h1>
        <p className="text-sm text-gray-600 mt-1">EEO compliance tracking and reporting</p>
      </div>

      {loading && (
        <div className="mb-2 flex items-center gap-2 rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-sm text-blue-700">
          <div className="h-4 w-4 animate-spin rounded-full border-2 border-blue-300 border-t-blue-600" />
          Loading EEO hiring data…
        </div>
      )}
      {breakdownError && (
        <div className="mb-2 flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
          <AlertCircle className="h-4 w-4" />
          {breakdownError}
        </div>
      )}
      {loadError && !loading && (
        <div className="mb-2 flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
          <AlertCircle className="h-4 w-4" />
          {loadError}
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-4 gap-2 mb-2">
        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs font-semibold text-gray-600">Total Workforce</p>
              <p className="text-xl font-semibold text-gray-900 mt-1">{totalEmployees}</p>
            </div>
            <Users className="h-4 w-4 text-gray-400" />
          </div>
        </div>

        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs font-semibold text-gray-600">Female %</p>
              <p className="text-xl font-semibold text-gray-900 mt-1">{femalePercentage}%</p>
              <p className="text-xs text-gray-600 mt-1">{totalFemale} employees</p>
            </div>
            <TrendingUp className="h-4 w-4 text-gray-400" />
          </div>
        </div>

        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs font-semibold text-gray-600">Categories Meeting Target</p>
              <p className="text-xl font-semibold text-gray-900 mt-1">{categoriesMeetingTarget}/{eeoCategories.length}</p>
            </div>
            <CheckCircle className="h-4 w-4 text-gray-400" />
          </div>
        </div>

        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs font-semibold text-gray-600">Pay Gap</p>
              <p className="text-xl font-semibold text-gray-900 mt-1">{compensationData.genderPayGap}%</p>
              <p className="text-xs text-gray-600 mt-1">Target: &lt;{compensationData.targetPayGap}%</p>
            </div>
            <CheckCircle className="h-4 w-4 text-gray-400" />
          </div>
        </div>
      </div>

      <div className="bg-white rounded-lg border border-gray-200 p-3 mb-2">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
          <div className="self-end text-sm text-gray-600">
            Current workforce; promotions over the last 12 months; completed training hours.
          </div>

          <div className="flex items-end">
            <Button onClick={handleDownloadEEO} className="w-full">
              <Download />
              Download EEO-1 Report
            </Button>
          </div>
        </div>
      </div>

      <div className="bg-white rounded-lg border border-gray-200 p-3 mb-2">
        <div className="flex items-center justify-between mb-2">
          <h2 className="text-base font-semibold text-gray-900">EEO Job Categories Breakdown</h2>
        </div>
        <div className="overflow-x-auto">
          <DataGrid>
            <thead>
              <tr className="bg-gray-50">
                <th>Job Category</th>
                <th className="text-center">Total</th>
                <th className="text-center">Male</th>
                <th className="text-center">Female</th>
                <th className="text-center">Other</th>
                <th className="text-center">Female %</th>
                <th className="text-center">Target</th>
                <th className="text-center">Status</th>
              </tr>
            </thead>
            <tbody>
              {filteredCategories.map((cat, index) => {
                const femalePercent = percentOf(cat.female, cat.total);
                return (
                  <tr key={index}>
                    <td className="font-medium text-gray-900">{cat.category}</td>
                    <td className="text-center font-semibold text-gray-900">{cat.total}</td>
                    <td className="text-center text-blue-700 font-semibold">{cat.male}</td>
                    <td className="text-center text-pink-700 font-semibold">{cat.female}</td>
                    <td className="text-center text-purple-700 font-semibold">{cat.other}</td>
                    <td className="text-center font-semibold text-gray-900">{femalePercent}%</td>
                    <td className="text-center text-gray-600">{cat.targetFemale}%</td>
                    <td className="text-center">
                      {cat.targetMet ? (
                        <span className="px-2 py-1 text-xs font-medium rounded bg-green-100 text-green-700 flex items-center justify-center gap-1">
                          <CheckCircle className="h-3 w-3" />
                          Met
                        </span>
                      ) : (
                        <span className="px-2 py-1 text-xs font-medium rounded bg-orange-100 text-orange-700 flex items-center justify-center gap-1">
                          <AlertCircle className="h-3 w-3" />
                          Below
                        </span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
            <tfoot>
              <tr className="bg-blue-50 border-t-2 border-blue-200 font-semibold">
                <td className="text-gray-900">TOTAL</td>
                <td className="text-center text-gray-900">{totalEmployees}</td>
                <td className="text-center text-blue-700">{totalMale}</td>
                <td className="text-center text-pink-700">{totalFemale}</td>
                <td className="text-center text-purple-700">{totalOther}</td>
                <td className="text-center text-gray-900">{femalePercentage}%</td>
                <td className="text-center text-gray-600">{overallFemaleTarget}%</td>
                <td></td>
              </tr>
            </tfoot>
          </DataGrid>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-2 mb-2">
        <div className="bg-white rounded-lg border border-gray-200 p-3">
          <h2 className="text-base font-semibold text-gray-900 mb-2">{selectedYear} Hiring Statistics</h2>
          <div className="space-y-2">
            {hiringData2025.map((data, index) => (
              <div key={index}>
                <div className="grid grid-cols-2 gap-2 mb-2">
                  <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
                    <p className="text-xs text-gray-600 font-medium mb-1">Total Applications</p>
                    <p className="text-xl font-semibold text-gray-900">{data.totalApplications}</p>
                  </div>
                  <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
                    <p className="text-xs text-gray-600 font-medium mb-1">Total Hired</p>
                    <p className="text-xl font-semibold text-gray-900">{data.totalHired}</p>
                  </div>
                </div>
                <div className="bg-gray-50 rounded-lg p-3 border border-gray-200">
                  <p className="text-xs text-gray-600 font-medium mb-2">Hiring Breakdown</p>
                  <div className="grid grid-cols-3 gap-2">
                    <div>
                      <p className="text-xs text-gray-600 mb-1">Male Hired</p>
                      <p className="text-base font-semibold text-blue-700">{data.maleHired}</p>
                      <p className="text-xs text-blue-600">{percentText(data.maleHired, data.totalHired, 1)}%</p>
                    </div>
                    <div>
                      <p className="text-xs text-gray-600 mb-1">Female Hired</p>
                      <p className="text-base font-semibold text-pink-700">{data.femaleHired}</p>
                      <p className="text-xs text-pink-600">{percentText(data.femaleHired, data.totalHired, 1)}%</p>
                    </div>
                    <div>
                      <p className="text-xs text-gray-600 mb-1">Diverse Hired</p>
                      <p className="text-base font-semibold text-green-700">{data.diverseHired}</p>
                      <p className="text-xs text-green-600">{percentText(data.diverseHired, data.totalHired, 1)}%</p>
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="bg-white rounded-lg border border-gray-200 p-3">
          <h2 className="text-base font-semibold text-gray-900 mb-2">Promotions & Advancement</h2>
          <div className="space-y-2">
            <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
              <p className="text-xs text-gray-600 font-medium mb-2">Promotions (last 12 months)</p>
              <p className="text-xl font-semibold text-gray-900">{promotionData.totalPromotions}</p>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
                <p className="text-xs text-gray-600 font-medium mb-1">Male Promoted</p>
                <p className="text-xl font-semibold text-gray-900">{promotionData.malePromoted}</p>
                <p className="text-xs text-gray-600 mt-1">{promotionData.malePromotionRate}%</p>
              </div>
              <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
                <p className="text-xs text-gray-600 font-medium mb-1">Female Promoted</p>
                <p className="text-xl font-semibold text-gray-900">{promotionData.femalePromoted}</p>
                <p className="text-xs text-gray-600 mt-1">{promotionData.femalePromotionRate}%</p>
              </div>
            </div>
            <div className="bg-yellow-50 rounded-lg p-3 border border-yellow-200">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-xs text-yellow-600 font-medium">Target Achievement</p>
                  <p className="text-sm text-yellow-900 mt-1">Female promotion target: {promotionData.targetFemalePromotionRate}%</p>
                </div>
                {promotionData.femalePromotionRate >= promotionData.targetFemalePromotionRate ? (
                  <CheckCircle className="h-4 w-4 text-green-600" />
                ) : (
                  <AlertCircle className="h-4 w-4 text-orange-600" />
                )}
              </div>
            </div>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-2">
        <div className="bg-white rounded-lg border border-gray-200 p-3">
          <h2 className="text-base font-semibold text-gray-900 mb-2">Compensation Equity</h2>
          <div className="space-y-2">
            <div className="grid grid-cols-2 gap-2">
              <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
                <p className="text-xs text-gray-600 font-medium mb-1">Avg Male Salary</p>
                <p className="text-xl font-semibold text-gray-900">{compactMoney(Number(compensationData.avgMaleSalary) || 0)}</p>
              </div>
              <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
                <p className="text-xs text-gray-600 font-medium mb-1">Avg Female Salary</p>
                <p className="text-xl font-semibold text-gray-900">{compactMoney(Number(compensationData.avgFemaleSalary) || 0)}</p>
              </div>
            </div>
            <div className={`rounded-lg p-3 border ${compensationData.compliant ? 'bg-green-50 border-green-200' : 'bg-red-50 border-red-200'}`}>
              <div className="flex items-center justify-between">
                <div>
                  <p className={`text-xs uppercase font-medium mb-1 ${compensationData.compliant ? 'text-green-600' : 'text-red-600'}`}>Gender Pay Gap</p>
                  <p className={`text-xl font-semibold ${compensationData.compliant ? 'text-green-900' : 'text-red-900'}`}>{compensationData.genderPayGap}%</p>
                  <p className={`text-xs mt-1 ${compensationData.compliant ? 'text-green-700' : 'text-red-700'}`}>Target: &lt;{compensationData.targetPayGap}%</p>
                </div>
                {compensationData.compliant ? (
                  <CheckCircle className="h-5 w-5 text-green-600" />
                ) : (
                  <AlertCircle className="h-5 w-5 text-red-600" />
                )}
              </div>
            </div>
            <p className="text-xs text-gray-600 bg-gray-50 p-3 rounded">
              Pay gap calculated as percentage difference between male and female average salaries for equivalent roles and experience levels.
            </p>
          </div>
        </div>

        <div className="bg-white rounded-lg border border-gray-200 p-3">
          <h2 className="text-base font-semibold text-gray-900 mb-2">Training & Development</h2>
          <div className="space-y-2">
            <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
              <p className="text-xs text-gray-600 font-medium mb-1">Completed Training Hours</p>
              <p className="text-xl font-semibold text-gray-900">{(trainingData.totalTrainingHours ?? 0).toLocaleString()}</p>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
                <p className="text-xs text-gray-600 font-medium mb-1">Avg Male Training</p>
                <p className="text-xl font-semibold text-gray-900">{trainingData.avgMaleTraining} hrs</p>
              </div>
              <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
                <p className="text-xs text-gray-600 font-medium mb-1">Avg Female Training</p>
                <p className="text-xl font-semibold text-gray-900">{trainingData.avgFemaleTraining} hrs</p>
              </div>
            </div>
            <div className="bg-green-50 rounded-lg p-3 border border-green-200">
              <p className="text-xs text-green-600 font-medium mb-2">Diversity Training Progress</p>
              <div className="flex items-center gap-3">
                <div className="flex-1 bg-gray-200 rounded-full h-3">
                  <div
                    className="bg-green-600 h-3 rounded-full"
                    style={{ width: `${(trainingData.diversityTrainingCompleted / trainingData.diversityTrainingTarget) * 100}%` }}
                  />
                </div>
                <span className="text-sm font-semibold text-green-900">
                  {trainingData.diversityTrainingCompleted}/{trainingData.diversityTrainingTarget}
                </span>
              </div>
              <p className="text-xs text-green-700 mt-2">
                {percentText(trainingData.diversityTrainingCompleted, trainingData.diversityTrainingTarget, 1)}% employees completed
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
