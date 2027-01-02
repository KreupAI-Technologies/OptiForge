'use client';

import { DataGrid } from '@/components/data-grid';
import { Button } from '@/components/ui/button';
import React, { useState, useEffect } from 'react';
import { Users, ArrowRight, AlertCircle, Lightbulb } from 'lucide-react';
import { HrPagesService } from '@/services/hr-pages.service';
import { TrainingDevelopmentService, TrainingSchedule } from '@/services/training-development.service';
import { HrTrainingService } from '@/services/hr-training.service';
import {
  Radar,
  RadarChart,
  PolarGrid,
  PolarAngleAxis,
  PolarRadiusAxis,
  ResponsiveContainer,
  Legend,
  Tooltip
} from 'recharts';
import { ListSelect } from '@/components/ui/ListSelect';

interface SkillGap {
  id: number | string;
  skill: string;
  dept: string;
  expected: number;
  actual: number;
  gap: number;
  impact: string;
  employees: number;
}

interface Recommendation {
  id: string;
  title: string;
  provider: string;
  duration: string;
  type: string;
}

export default function GapAnalysisPage() {
  const [selectedDept, setSelectedDept] = useState('');
  const [allGaps, setSkillGaps] = useState<SkillGap[]>([]);
  const [recommendations, setRecommendations] = useState<Recommendation[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const skillGaps = React.useMemo(() => allGaps.filter((g) => !selectedDept || g.dept === selectedDept), [allGaps, selectedDept]);

  // Radar chart data derived from fetched skill gaps (expected vs actual).
  const gapData = React.useMemo(
    () =>
      skillGaps.slice(0, 8).map((g) => ({
        subject: g.skill,
        A: g.expected,
        B: g.actual,
        fullMark: 5,
      })),
    [skillGaps],
  );

  const [enrollFor, setEnrollFor] = useState<{ title: string } | null>(null);
  const [schedules, setSchedules] = useState<TrainingSchedule[]>([]);
  const [enrollForm, setEnrollForm] = useState({ scheduleId: '', employeeName: '', employeeCode: '', department: '' });
  const [enrolling, setEnrolling] = useState(false);
  const [enrollError, setEnrollError] = useState<string | null>(null);
  const [enrollMessage, setEnrollMessage] = useState<string | null>(null);

  const openEnroll = async (rec: { title: string }) => {
    setEnrollFor(rec);
    setEnrollError(null);
    setEnrollMessage(null);
    setEnrollForm({ scheduleId: '', employeeName: '', employeeCode: '', department: '' });
    try {
      const { data } = await TrainingDevelopmentService.getTrainingSchedules();
      setSchedules(data);
    } catch (err) {
      setEnrollError(err instanceof Error ? err.message : 'Failed to load training schedules');
      setSchedules([]);
    }
  };

  const handleEnroll = async () => {
    if (!enrollForm.scheduleId) {
      setEnrollError('Please select a training schedule.');
      return;
    }
    setEnrolling(true);
    setEnrollError(null);
    try {
      const batch = schedules.find((x) => x.id === enrollForm.scheduleId);
      if (!batch?.programId) throw new Error('That schedule is not linked to a program');
      const res = await HrTrainingService.enrol(batch.programId, {
        scheduleId: enrollForm.scheduleId,
        employeeName: enrollForm.employeeName,
        employeeCode: enrollForm.employeeCode || undefined,
        department: enrollForm.department || undefined,
      });
      setEnrollMessage(
        res.outcome === 'waitlisted'
          ? `The batch is full; ${enrollForm.employeeName} is on the waitlist at position ${res.waitlist.position}.`
          : `${enrollForm.employeeName}'s enrolment is awaiting approval.`,
      );
      setEnrollFor(null);
    } catch (err) {
      setEnrollError(err instanceof Error ? err.message : 'Failed to enroll employee');
    } finally {
      setEnrolling(false);
    }
  };

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      setIsLoading(true);
      setLoadError(null);
      try {
        const [raw, programsRes] = await Promise.all([
          HrPagesService.get('/hr/skill-gaps') as Promise<any[]>,
          TrainingDevelopmentService.getTrainingPrograms().catch(() => ({ data: [] as any[] })),
        ]);
        const mapped: SkillGap[] = (Array.isArray(raw) ? raw : []).map((r) => ({
          id: r.id ?? '',
          skill: r.skill?.name ?? r.name ?? '',
          dept: r.departmentName ?? r.roleName ?? '',
          expected: Number(r.requiredProficiencyLevel ?? 0),
          actual: Number(r.currentAverageProficiency ?? 0),
          gap: Number(r.requiredProficiencyLevel ?? 0) - Number(r.currentAverageProficiency ?? 0),
          impact: r.priority ?? 'Low',
          employees: Math.max(0, Number(r.employeesRequired ?? 0) - Number(r.employeesWithSkill ?? 0)),
        }));
        const programList = Array.isArray((programsRes as any)?.data)
          ? (programsRes as any).data
          : Array.isArray(programsRes)
            ? (programsRes as any)
            : [];
        const recs: Recommendation[] = programList.slice(0, 5).map((p: any) => ({
          id: String(p.id ?? ''),
          title: p.programName ?? p.title ?? '',
          provider: p.externalVendor ?? p.instructorName ?? 'Internal',
          duration: p.durationHours ? `${p.durationHours} hrs` : (p.durationDays ? `${p.durationDays} days` : ''),
          type: p.isExternal ? 'External' : 'Internal',
        }));
        if (!cancelled) {
          setSkillGaps(mapped);
          setRecommendations(recs);
        }
      } catch (err) {
        if (!cancelled) {
          setLoadError(err instanceof Error ? err.message : 'Failed to load skill gaps');
          setSkillGaps([]);
        }
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    };
    load();
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <div className="p-3 space-y-2">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <h1 className="text-xl font-semibold text-gray-900 flex items-center gap-2">
            Skill Gap Analysis
          </h1>
          <p className="text-gray-500 mt-1">Identify and bridge competency gaps across the organization</p>
        </div>
        <div className="flex gap-3">
          <ListSelect list="departments" keepEmpty
            className="h-8 text-gray-700 block w-full rounded border border-gray-300 px-2 text-sm"
            value={selectedDept}
            onChange={(e) => setSelectedDept(e.target.value)}
          >
            <option value="">All Departments</option>
          </ListSelect>
        </div>
      </div>

      {isLoading && (
        <div className="mb-2 flex items-center gap-2 rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-sm text-blue-700">
          <div className="h-4 w-4 animate-spin rounded-full border-2 border-blue-300 border-t-blue-600" />
          Loading skill gaps…
        </div>
      )}
      {loadError && !isLoading && (
        <div className="mb-2 flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
          <AlertCircle className="h-4 w-4" />
          {loadError}
        </div>
      )}
      {enrollMessage && (
        <div className="mb-2 rounded-lg border border-green-200 bg-green-50 px-3 py-2 text-sm text-green-700">
          {enrollMessage}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-2">
        {/* Radar Chart */}
        <div className="bg-white rounded-lg border border-gray-200 p-3 flex flex-col">
          <h2 className="text-base font-semibold text-gray-900 mb-2">Target vs Actual Proficiency ({selectedDept || 'All departments'})</h2>
          <p className="text-sm text-gray-500 mb-2">Comparing required skill levels against current employee assessments.</p>
          <div className="flex-1 min-h-[300px]">
            {gapData.length === 0 ? (
              <p className="py-6 text-center text-sm text-gray-500">{isLoading ? 'Loading...' : 'No skill assessments to compare yet.'}</p>
            ) : (
            <ResponsiveContainer width="100%" height="100%">
              <RadarChart cx="50%" cy="50%" outerRadius="80%" data={gapData}>
                <PolarGrid stroke="#e5e7eb" />
                <PolarAngleAxis dataKey="subject" tick={{ fill: 'var(--chart-5)', fontSize: 12 }} />
                <PolarRadiusAxis angle={30} domain={[0, 5]} tick={{ fill: 'var(--chart-5)', fontSize: 10 }} />
                <Radar name="Target Level" dataKey="A" stroke="var(--chart-3)" fill="var(--chart-3)" fillOpacity={0.2} />
                <Radar name="Actual Level" dataKey="B" stroke="var(--chart-6)" fill="var(--chart-6)" fillOpacity={0.2} />
                <Legend />
                <Tooltip
                  contentStyle={{ backgroundColor: '#fff', borderRadius: '8px', border: '1px solid #e5e7eb' }}
                  itemStyle={{ fontSize: '12px' }}
                />
              </RadarChart>
            </ResponsiveContainer>
            )}
          </div>
          <div className="mt-3 flex gap-2 text-xs text-gray-500 justify-center">
            <div className="flex items-center gap-1">
              <span className="w-3 h-3 rounded-full bg-purple-500/20 border border-purple-500"></span>
              <span>Target</span>
            </div>
            <div className="flex items-center gap-1">
              <span className="w-3 h-3 rounded-full bg-red-500/20 border border-red-500"></span>
              <span>Actual</span>
            </div>
          </div>
        </div>

        {/* Top Recommendations */}
        <div className="bg-white rounded-lg border border-gray-200 p-3">
          <h2 className="text-base font-semibold text-gray-900 mb-2">Recommended Training</h2>
          <p className="text-sm text-gray-500 mb-2">Suggested programs to bridge top skill gaps.</p>

          <div className="space-y-2">
            {recommendations.map((rec) => (
              <div key={rec.id} className="p-3 border border-gray-200 rounded-lg hover:border-purple-300 hover:bg-purple-50 transition-colors group">
                <div className="flex justify-between items-start mb-2">
                  <div>
                    <h3 className="text-sm font-semibold text-gray-900 group-hover:text-purple-700">{rec.title}</h3>
                    <p className="text-xs text-gray-500">{rec.provider} • {rec.duration}</p>
                  </div>
                  <span className={`text-xs px-1.5 py-0.5 rounded ${rec.type === 'Internal' ? 'bg-green-100 text-green-700' : 'bg-blue-100 text-blue-700'
                    }`}>
                    {rec.type}
                  </span>
                </div>
                <button onClick={() => openEnroll(rec)} className="flex items-center text-xs font-medium text-purple-600 mt-2 hover:text-purple-800">
                  Enroll Employees <ArrowRight className="w-3 h-3 ml-1" />
                </button>
              </div>
            ))}
            {recommendations.length === 0 && (
              <p className="text-sm text-gray-500">No training programs available to recommend.</p>
            )}
          </div>

          {skillGaps.length > 0 && (() => {
            const largest = [...skillGaps].sort((a, b) => b.gap - a.gap)[0];
            return (
              <div className="mt-3 p-3 bg-amber-50 rounded-lg border border-amber-100">
                <div className="flex gap-3">
                  <Lightbulb className="w-4 h-4 text-amber-600 flex-shrink-0" />
                  <div>
                    <h4 className="text-sm font-medium text-amber-900">Insight</h4>
                    <p className="text-xs text-amber-700 mt-1">
                      The largest gap is in <strong>{largest.skill}</strong> (gap {largest.gap}), affecting {largest.employees} employee(s). Prioritise training budget to close this gap.
                    </p>
                  </div>
                </div>
              </div>
            );
          })()}
        </div>
      </div>

      {/* Gap Matrix Table */}
      <div className="bg-white rounded-lg border border-gray-200 overflow-hidden">
        <div className="p-3 border-b border-gray-200">
          <h2 className="text-base font-semibold text-gray-900">Critical Skill Gaps</h2>
        </div>
        <div className="overflow-x-auto">
          <DataGrid emptyText={null}>
            <thead className="font-semibold text-gray-500">
              <tr>
                <th>Skill</th>
                <th>Department</th>
                <th className="text-center">Expected</th>
                <th className="text-center">Actual</th>
                <th className="text-center">Gap</th>
                <th className="text-center">Affected Employees</th>
                <th>Impact</th>
              </tr>
            </thead>
            <tbody>
              {skillGaps.map((gap) => (
                <tr key={gap.id}>
                  <td className="font-medium text-gray-900">{gap.skill}</td>
                  <td>{gap.dept}</td>
                  <td className="text-center">{gap.expected}</td>
                  <td className="text-center text-red-600 font-medium">{gap.actual}</td>
                  <td className="text-center">
                    <span className="inline-flex items-center text-red-700 bg-red-50 px-2 py-1 rounded-md text-xs font-semibold">
                      {gap.gap}
                    </span>
                  </td>
                  <td className="text-center text-gray-900">
                    <div className="flex items-center justify-center gap-2">
                      <Users className="w-4 h-4 text-gray-400" />
                      {gap.employees}
                    </div>
                  </td>
                  <td>
                    <span className={`inline-flex items-center rounded px-1.5 py-0.5 text-xs font-medium ${['Critical', 'High'].includes(gap.impact) ? 'bg-red-100 text-red-700' :
                        gap.impact === 'Medium' ? 'bg-amber-100 text-amber-700' :
                          'bg-green-100 text-green-700'
                      }`}>
                      {gap.impact}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </DataGrid>
        </div>
      </div>

      {enrollFor && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-gray-950/40 p-3" onClick={() => setEnrollFor(null)}>
          <div className="bg-white rounded-lg max-w-lg w-full p-3 max-h-[85vh] overflow-y-auto" onClick={(e) => e.stopPropagation()}>
            <h2 className="text-base font-semibold text-gray-900 mb-1">Enroll Employees</h2>
            <p className="text-sm text-gray-500 mb-2">{enrollFor.title}</p>
            {enrollError && (
              <div className="mb-2 flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
                <AlertCircle className="h-4 w-4" />
                {enrollError}
              </div>
            )}
            <div className="space-y-3">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Training Schedule</label>
                <select value={enrollForm.scheduleId} onChange={(e) => setEnrollForm({ ...enrollForm, scheduleId: e.target.value })} className="h-8 w-full rounded border border-gray-300 px-2 text-sm">
                  <option value="">Select a schedule…</option>
                  {schedules.map((s) => (
                    <option key={s.id} value={s.id}>{s.batchName} ({s.scheduleCode})</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Employee Name</label>
                <input type="text" value={enrollForm.employeeName} onChange={(e) => setEnrollForm({ ...enrollForm, employeeName: e.target.value })} className="h-8 w-full rounded border border-gray-300 px-2 text-sm" />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Employee Code</label>
                <input type="text" value={enrollForm.employeeCode} onChange={(e) => setEnrollForm({ ...enrollForm, employeeCode: e.target.value })} className="h-8 w-full rounded border border-gray-300 px-2 text-sm" />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Department</label>
                <input type="text" value={enrollForm.department} onChange={(e) => setEnrollForm({ ...enrollForm, department: e.target.value })} className="h-8 w-full rounded border border-gray-300 px-2 text-sm" />
              </div>
            </div>
            <div className="flex justify-end gap-2 mt-3">
              <Button variant="outline" onClick={() => setEnrollFor(null)}>Cancel</Button>
              <Button onClick={handleEnroll} disabled={enrolling}>{enrolling ? 'Enrolling…' : 'Enroll'}</Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
