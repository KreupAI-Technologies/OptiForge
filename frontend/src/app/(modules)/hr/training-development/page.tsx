'use client';

import { percentOf, percentText } from '@/lib/date-text';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  GraduationCap, BookOpen, Award, Users, Calendar, BarChart3,
  Plus, Search, Clock, CheckCircle, XCircle,
  FileText, DollarSign, TrendingUp, Briefcase, Star, Video,
  ClipboardList, UserCheck, Building2, Target, Zap, BookMarked,
} from 'lucide-react';
import { HrPagesService } from '@/services/hr-pages.service';
import {
  HrTrainingService,
  num,
  type Certification,
  type CourseProgress,
  type ElearningCourse,
  type TrainingBatch,
  type TrainingBudget,
  type TrainingEnrollment,
  type TrainingProgram,
  type WaitlistEntry,
} from '@/services/hr-training.service';
import {
  BatchList,
  BudgetPanel,
  certState,
  CertificationsPanel,
  CoursesPanel,
  EnrolDialog,
  EnrolForm,
  EnrolmentTable,
  ProgramCatalog,
  ProgramForm,
  WaitlistTable,
} from '@/components/hr/training/TrainingPanels';

// ============================================================================
// Backend-derived aggregate types
// ============================================================================

interface SkillMatrixRow {
  employee: string;
  skills: Record<string, number>;
}

interface SkillGapRow {
  id: string;
  code?: string;
  name: string;
  priority?: string;
  requiredProficiencyLevel?: number;
  currentAverageProficiency?: number;
  gapPercentage?: number;
  recommendation?: string;
  skill?: { name?: string };
}

type TrainingEnrollmentRow = TrainingEnrollment;
type TrainingProgramRow = TrainingProgram;

type MainTab = 'programs' | 'enrollment' | 'skills' | 'effectiveness' | 'elearning' | 'budget' | 'reports';
type ProgramsSubTab = 'catalog' | 'create' | 'schedule' | 'external';
type EnrollmentSubTab = 'enroll' | 'my_trainings' | 'attendance' | 'waitlist';
type SkillsSubTab = 'matrix' | 'assessment' | 'gap_analysis' | 'certifications';
type EffectivenessSubTab = 'feedback' | 'assessments' | 'impact';
type ELearningSubTab = 'library' | 'my_courses' | 'progress' | 'certifications';
type BudgetSubTab = 'allocation' | 'tracking' | 'costs';
type ReportsSubTab = 'summary' | 'employee' | 'department' | 'hours';

// ============================================================================
// Dashboard (computed from the live records)
// ============================================================================

function TrainingDashboardView({
  programs,
  batches,
  enrollments,
  budgets,
  courses,
  progress,
}: {
  programs: TrainingProgram[];
  batches: TrainingBatch[];
  enrollments: TrainingEnrollment[];
  budgets: TrainingBudget[];
  courses: ElearningCourse[];
  progress: CourseProgress[];
}) {
  const today = new Date().toISOString().slice(0, 10);
  const upcoming = batches.filter((b) => (b.startDate ?? '') >= today && b.status !== 'cancelled').sort((a, b) => String(a.startDate).localeCompare(String(b.startDate)));
  const allocated = budgets.reduce((s, b) => s + num(b.allocatedAmount), 0);
  const used = budgets.reduce((s, b) => s + num(b.utilizedAmount), 0);
  const tiles = [
    { icon: GraduationCap, tone: 'text-blue-400', value: programs.length, label: 'Total Programs', sub: `${programs.filter((p) => p.status === 'active').length} open for enrolment` },
    { icon: Calendar, tone: 'text-yellow-400', value: upcoming.length, label: 'Upcoming Batches', sub: `${enrollments.filter((e) => e.status === 'completed').length} completions` },
    { icon: Users, tone: 'text-green-400', value: enrollments.length, label: 'Enrolments', sub: `${enrollments.filter((e) => e.status === 'pending').length} awaiting approval` },
    { icon: DollarSign, tone: 'text-purple-400', value: `${allocated ? percentOf(used, allocated) : 0}%`, label: 'Budget Utilised', sub: `₹${(allocated - used).toLocaleString('en-IN')} left` },
  ];
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        {tiles.map((t) => (
          <div key={t.label} className="bg-gray-800 rounded-lg p-4 border border-gray-700">
            <div className="flex items-center justify-between mb-2">
              <t.icon className={`h-5 w-5 ${t.tone}`} />
              <span className="text-2xl font-bold text-white">{t.value}</span>
            </div>
            <p className="text-sm text-gray-400">{t.label}</p>
            <p className="text-xs text-gray-500 mt-1">{t.sub}</p>
          </div>
        ))}
      </div>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="bg-gray-800 rounded-lg p-4 border border-gray-700">
          <h3 className="text-sm font-semibold text-white mb-3">E-Learning</h3>
          <div className="grid grid-cols-3 gap-2 text-center">
            <div><p className="text-xl font-bold text-white">{courses.length}</p><p className="text-xs text-gray-400">Courses</p></div>
            <div><p className="text-xl font-bold text-white">{progress.filter((p) => p.status !== 'completed').length}</p><p className="text-xs text-gray-400">In progress</p></div>
            <div><p className="text-xl font-bold text-white">{progress.filter((p) => p.status === 'completed').length}</p><p className="text-xs text-gray-400">Completed</p></div>
          </div>
        </div>
        <div className="bg-gray-800 rounded-lg p-4 border border-gray-700">
          <h3 className="text-sm font-semibold text-white mb-3">Next batches</h3>
          {upcoming.length === 0 ? (
            <p className="text-sm text-gray-400">No batch scheduled ahead.</p>
          ) : (
            <ul className="space-y-1 text-sm">
              {upcoming.slice(0, 4).map((b) => (
                <li key={b.id} className="flex justify-between text-gray-300">
                  <span>{b.title} · {programs.find((p) => p.id === b.programId)?.title ?? ''}</span>
                  <span className="text-gray-500">{b.startDate}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}


// ============================================================================
// Shared status helpers for backend-derived sections
// ============================================================================

function LoadingBanner({ label }: { label: string }) {
  return (
    <div className="flex items-center gap-2 text-sm text-gray-400 py-8 justify-center">
      <div className="h-4 w-4 animate-spin rounded-full border-2 border-gray-600 border-t-blue-400" />
      {label}
    </div>
  );
}

function ErrorBanner({ message }: { message: string }) {
  return (
    <div className="bg-gray-800 rounded-lg p-4 border border-red-900 text-red-300 text-sm text-center py-6">
      {message}
    </div>
  );
}

function EmptyBanner({ icon: Icon, title, subtitle }: { icon: any; title: string; subtitle?: string }) {
  return (
    <div className="bg-gray-800 rounded-lg p-4 border border-gray-700">
      <div className="text-center py-8 text-gray-400">
        <Icon className="h-12 w-12 mx-auto mb-4 opacity-50" />
        <p>{title}</p>
        {subtitle && <p className="text-sm mt-2">{subtitle}</p>}
      </div>
    </div>
  );
}

// ============================================================================
// Skill Matrix (real — /hr/user-skills/matrix)
// ============================================================================

function SkillMatrixSection({
  rows,
  loading,
  error,
}: {
  rows: SkillMatrixRow[];
  loading: boolean;
  error: string | null;
}) {
  const skillNames = Array.from(
    new Set(rows.flatMap((r) => Object.keys(r.skills || {}))),
  ).sort();

  const levelColor = (lvl: number) => {
    if (lvl >= 4) return 'bg-green-900 text-green-300';
    if (lvl === 3) return 'bg-blue-900 text-blue-300';
    if (lvl === 2) return 'bg-yellow-900 text-yellow-300';
    if (lvl >= 1) return 'bg-orange-900 text-orange-300';
    return 'bg-gray-700 text-gray-400';
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h3 className="text-lg font-semibold text-white">Skill Matrix</h3>
      </div>
      {loading && <LoadingBanner label="Loading skill matrix…" />}
      {error && !loading && <ErrorBanner message={error} />}
      {!loading && !error && rows.length === 0 && (
        <EmptyBanner
          icon={Target}
          title="No skill data yet"
          subtitle="Assign skills to employees to populate the matrix."
        />
      )}
      {!loading && !error && rows.length > 0 && (
        <div className="bg-gray-800 rounded-lg border border-gray-700 overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-gray-900">
              <tr>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-400 uppercase sticky left-0 bg-gray-900">
                  Employee
                </th>
                {skillNames.map((s) => (
                  <th key={s} className="px-3 py-3 text-center text-xs font-medium text-gray-400 uppercase whitespace-nowrap">
                    {s}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-700">
              {rows.map((row) => (
                <tr key={row.employee} className="hover:bg-gray-750">
                  <td className="px-4 py-3 text-white font-medium sticky left-0 bg-gray-800 whitespace-nowrap">
                    {row.employee}
                  </td>
                  {skillNames.map((s) => {
                    const lvl = row.skills?.[s];
                    return (
                      <td key={s} className="px-3 py-3 text-center">
                        {lvl != null ? (
                          <span className={`inline-block px-2 py-1 rounded text-xs ${levelColor(lvl)}`}>
                            {lvl}
                          </span>
                        ) : (
                          <span className="text-gray-600">–</span>
                        )}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

// ============================================================================
// Skill Gap Analysis (real — /hr/skill-gaps)
// ============================================================================

function SkillGapSection({
  gaps,
  loading,
  error,
}: {
  gaps: SkillGapRow[];
  loading: boolean;
  error: string | null;
}) {
  const priorityColor = (p?: string) => {
    switch ((p || '').toLowerCase()) {
      case 'critical': return 'bg-red-900 text-red-300';
      case 'high': return 'bg-orange-900 text-orange-300';
      case 'medium': return 'bg-yellow-900 text-yellow-300';
      case 'low': return 'bg-blue-900 text-blue-300';
      default: return 'bg-gray-700 text-gray-300';
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h3 className="text-lg font-semibold text-white">Skill Gap Analysis</h3>
      </div>
      {loading && <LoadingBanner label="Loading skill gaps…" />}
      {error && !loading && <ErrorBanner message={error} />}
      {!loading && !error && gaps.length === 0 && (
        <EmptyBanner
          icon={TrendingUp}
          title="No skill gaps identified"
          subtitle="Recorded skill gaps and recommendations will appear here."
        />
      )}
      {!loading && !error && gaps.length > 0 && (
        <div className="space-y-3">
          {gaps.map((g) => (
            <div key={g.id} className="bg-gray-800 rounded-lg p-4 border border-gray-700">
              <div className="flex items-start justify-between mb-2">
                <div>
                  <h4 className="text-white font-medium">{g.skill?.name || g.name}</h4>
                  {g.code && <p className="text-xs text-gray-500">{g.code}</p>}
                </div>
                <span className={`px-2 py-1 rounded text-xs ${priorityColor(g.priority)}`}>
                  {g.priority || 'Medium'}
                </span>
              </div>
              <div className="grid grid-cols-3 gap-4 text-sm mb-2">
                <div>
                  <p className="text-xs text-gray-400">Required Level</p>
                  <p className="text-white">{g.requiredProficiencyLevel ?? '-'}</p>
                </div>
                <div>
                  <p className="text-xs text-gray-400">Current Avg</p>
                  <p className="text-white">{g.currentAverageProficiency ?? '-'}</p>
                </div>
                <div>
                  <p className="text-xs text-gray-400">Gap</p>
                  <p className="text-yellow-400">{Number(g.gapPercentage ?? 0).toFixed(1)}%</p>
                </div>
              </div>
              {g.gapPercentage != null && (
                <div className="h-2 bg-gray-700 rounded-full overflow-hidden mb-2">
                  <div
                    className="h-full bg-yellow-500 rounded-full"
                    style={{ width: `${Math.min(100, Number(g.gapPercentage))}%` }}
                  />
                </div>
              )}
              {g.recommendation && (
                <p className="text-sm text-gray-400 mt-2">{g.recommendation}</p>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

// ============================================================================
// Training Effectiveness (real aggregate — /hr/training-enrollments)
// ============================================================================

function EffectivenessSection({
  enrollments,
  loading,
  error,
}: {
  enrollments: TrainingEnrollmentRow[];
  loading: boolean;
  error: string | null;
}) {
  const total = enrollments.length;
  const completed = enrollments.filter((e) => (e.status || '').toLowerCase() === 'completed').length;
  const certified = enrollments.filter((e) => e.certification).length;
  const avgProgress = total ? enrollments.reduce((s, e) => s + Number(e.progress || 0), 0) / total : 0;
  const avgAttendance = total ? enrollments.reduce((s, e) => s + Number(e.attendance || 0), 0) / total : 0;
  const completionRate = total ? (completed / total) * 100 : 0;

  return (
    <div className="space-y-4">
      <h3 className="text-lg font-semibold text-white">Training Effectiveness</h3>
      {loading && <LoadingBanner label="Loading effectiveness metrics…" />}
      {error && !loading && <ErrorBanner message={error} />}
      {!loading && !error && total === 0 && (
        <EmptyBanner
          icon={Zap}
          title="No enrollment data yet"
          subtitle="Effectiveness metrics are derived from training enrollments."
        />
      )}
      {!loading && !error && total > 0 && (
        <>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <div className="bg-gray-800 rounded-lg p-4 border border-gray-700">
              <p className="text-2xl font-bold text-white">{completionRate.toFixed(0)}%</p>
              <p className="text-sm text-gray-400">Completion Rate</p>
              <p className="text-xs text-gray-500 mt-1">{completed}/{total} completed</p>
            </div>
            <div className="bg-gray-800 rounded-lg p-4 border border-gray-700">
              <p className="text-2xl font-bold text-white">{avgProgress.toFixed(0)}%</p>
              <p className="text-sm text-gray-400">Avg. Progress</p>
            </div>
            <div className="bg-gray-800 rounded-lg p-4 border border-gray-700">
              <p className="text-2xl font-bold text-white">{avgAttendance.toFixed(0)}%</p>
              <p className="text-sm text-gray-400">Avg. Attendance</p>
            </div>
            <div className="bg-gray-800 rounded-lg p-4 border border-gray-700">
              <p className="text-2xl font-bold text-white">{certified}</p>
              <p className="text-sm text-gray-400">Certifications Earned</p>
            </div>
          </div>
          <div className="bg-gray-800 rounded-lg border border-gray-700 overflow-hidden">
            <table className="w-full text-sm">
              <thead className="bg-gray-900">
                <tr>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-400 uppercase">Employee</th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-400 uppercase">Program</th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-400 uppercase">Progress</th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-400 uppercase">Attendance</th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-400 uppercase">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-700">
                {enrollments.map((e) => (
                  <tr key={e.id} className="hover:bg-gray-750">
                    <td className="px-4 py-3 text-white">{e.employeeName || '-'}</td>
                    <td className="px-4 py-3 text-gray-300">{e.programTitle || '-'}</td>
                    <td className="px-4 py-3 text-gray-300">{Number(e.progress || 0)}%</td>
                    <td className="px-4 py-3 text-gray-300">{Number(e.attendance || 0)}%</td>
                    <td className="px-4 py-3 text-gray-300 capitalize">{e.status || '-'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
}

// ============================================================================
// Training Budget tracking/costs (real aggregate — /hr/training-programs)
// ============================================================================

function ProgramCostSection({
  programs,
  loading,
  error,
  subTab,
}: {
  programs: TrainingProgramRow[];
  loading: boolean;
  error: string | null;
  subTab: 'tracking' | 'costs';
}) {
  const totalCost = programs.reduce((s, p) => s + Number(p.cost || 0), 0);
  const byCategory: Record<string, number> = {};
  programs.forEach((p) => {
    const c = p.category || 'Uncategorised';
    byCategory[c] = (byCategory[c] || 0) + Number(p.cost || 0);
  });

  return (
    <div className="space-y-4">
      <h3 className="text-lg font-semibold text-white">
        {subTab === 'tracking' ? 'Budget Tracking' : 'Training Costs'}
      </h3>
      {loading && <LoadingBanner label="Loading training cost data…" />}
      {error && !loading && <ErrorBanner message={error} />}
      {!loading && !error && programs.length === 0 && (
        <EmptyBanner
          icon={DollarSign}
          title="No training cost data yet"
          subtitle="Costs are derived from training program records."
        />
      )}
      {!loading && !error && programs.length > 0 && subTab === 'tracking' && (
        <>
          <div className="bg-gray-800 rounded-lg p-4 border border-gray-700">
            <p className="text-sm text-gray-400">Total Programme Cost</p>
            <p className="text-2xl font-bold text-white">₹{(totalCost / 100000).toFixed(2)}L</p>
          </div>
          <div className="bg-gray-800 rounded-lg p-4 border border-gray-700">
            <p className="text-sm text-gray-400 mb-3">By Category</p>
            <div className="space-y-3">
              {Object.entries(byCategory).map(([cat, amt]) => (
                <div key={cat}>
                  <div className="flex justify-between text-xs mb-1">
                    <span className="text-gray-300">{cat}</span>
                    <span className="text-white">₹{(amt / 100000).toFixed(2)}L</span>
                  </div>
                  <div className="h-2 bg-gray-700 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-blue-500 rounded-full"
                      style={{ width: `${totalCost ? (amt / totalCost) * 100 : 0}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>
        </>
      )}
      {!loading && !error && programs.length > 0 && subTab === 'costs' && (
        <div className="bg-gray-800 rounded-lg border border-gray-700 overflow-hidden">
          <table className="w-full text-sm">
            <thead className="bg-gray-900">
              <tr>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-400 uppercase">Program</th>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-400 uppercase">Category</th>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-400 uppercase">Enrolled</th>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-400 uppercase">Cost</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-700">
              {programs.map((p) => (
                <tr key={p.id} className="hover:bg-gray-750">
                  <td className="px-4 py-3 text-white">{p.title || '-'}</td>
                  <td className="px-4 py-3 text-gray-300">{p.category || '-'}</td>
                  <td className="px-4 py-3 text-gray-300">{p.enrolled ?? 0}{p.capacity ? `/${p.capacity}` : ''}</td>
                  <td className="px-4 py-3 text-gray-300">₹{Number(p.cost || 0).toLocaleString()}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

// ============================================================================
// Training Reports (real aggregate — enrollments + programs)
// ============================================================================

function ReportsSection({
  enrollments,
  programs,
  loading,
  error,
  subTab,
}: {
  enrollments: TrainingEnrollmentRow[];
  programs: TrainingProgramRow[];
  loading: boolean;
  error: string | null;
  subTab: string;
}) {
  const total = enrollments.length;
  const completed = enrollments.filter((e) => (e.status || '').toLowerCase() === 'completed').length;
  const totalHours = enrollments.reduce((s, e) => s + Number(e.duration || 0), 0);

  // group by employee
  const byEmployee: Record<string, { trainings: number; hours: number; completed: number }> = {};
  enrollments.forEach((e) => {
    const k = e.employeeName || 'Unknown';
    byEmployee[k] = byEmployee[k] || { trainings: 0, hours: 0, completed: 0 };
    byEmployee[k].trainings += 1;
    byEmployee[k].hours += Number(e.duration || 0);
    if ((e.status || '').toLowerCase() === 'completed') byEmployee[k].completed += 1;
  });

  // group by category
  const byCategory: Record<string, number> = {};
  enrollments.forEach((e) => {
    const c = e.category || 'Uncategorised';
    byCategory[c] = (byCategory[c] || 0) + 1;
  });

  return (
    <div className="space-y-4">
      <h3 className="text-lg font-semibold text-white capitalize">
        {subTab === 'summary' ? 'Training Summary' : subTab === 'employee' ? 'Employee Training' : subTab === 'hours' ? 'Training Hours' : 'Department Training'}
      </h3>
      {loading && <LoadingBanner label="Loading training reports…" />}
      {error && !loading && <ErrorBanner message={error} />}
      {!loading && !error && total === 0 && (
        <EmptyBanner
          icon={BarChart3}
          title="No training report data yet"
          subtitle="Reports aggregate over training enrollment records."
        />
      )}
      {!loading && !error && total > 0 && (
        <>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <div className="bg-gray-800 rounded-lg p-4 border border-gray-700">
              <p className="text-2xl font-bold text-white">{programs.length}</p>
              <p className="text-sm text-gray-400">Programs</p>
            </div>
            <div className="bg-gray-800 rounded-lg p-4 border border-gray-700">
              <p className="text-2xl font-bold text-white">{total}</p>
              <p className="text-sm text-gray-400">Enrollments</p>
            </div>
            <div className="bg-gray-800 rounded-lg p-4 border border-gray-700">
              <p className="text-2xl font-bold text-white">{total ? percentText(completed, total, 0) : 0}%</p>
              <p className="text-sm text-gray-400">Completion Rate</p>
            </div>
            <div className="bg-gray-800 rounded-lg p-4 border border-gray-700">
              <p className="text-2xl font-bold text-white">{totalHours.toFixed(0)}h</p>
              <p className="text-sm text-gray-400">Total Hours</p>
            </div>
          </div>

          {(subTab === 'summary' || subTab === 'department') && (
            <div className="bg-gray-800 rounded-lg p-4 border border-gray-700">
              <p className="text-sm text-gray-400 mb-3">Enrollments by Category</p>
              <div className="space-y-3">
                {Object.entries(byCategory).map(([cat, count]) => (
                  <div key={cat}>
                    <div className="flex justify-between text-xs mb-1">
                      <span className="text-gray-300">{cat}</span>
                      <span className="text-white">{count}</span>
                    </div>
                    <div className="h-2 bg-gray-700 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-green-500 rounded-full"
                        style={{ width: `${total ? (count / total) * 100 : 0}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {(subTab === 'employee' || subTab === 'hours') && (
            <div className="bg-gray-800 rounded-lg border border-gray-700 overflow-hidden">
              <table className="w-full text-sm">
                <thead className="bg-gray-900">
                  <tr>
                    <th className="px-4 py-3 text-left text-xs font-medium text-gray-400 uppercase">Employee</th>
                    <th className="px-4 py-3 text-left text-xs font-medium text-gray-400 uppercase">Trainings</th>
                    <th className="px-4 py-3 text-left text-xs font-medium text-gray-400 uppercase">Completed</th>
                    <th className="px-4 py-3 text-left text-xs font-medium text-gray-400 uppercase">Hours</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-700">
                  {Object.entries(byEmployee).map(([emp, v]) => (
                    <tr key={emp} className="hover:bg-gray-750">
                      <td className="px-4 py-3 text-white">{emp}</td>
                      <td className="px-4 py-3 text-gray-300">{v.trainings}</td>
                      <td className="px-4 py-3 text-gray-300">{v.completed}</td>
                      <td className="px-4 py-3 text-gray-300">{Number(v.hours ?? 0).toFixed(0)}h</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}
    </div>
  );
}

// ============================================================================
// Main Page Component
// ============================================================================

export default function TrainingDevelopmentPage() {
  const [mainTab, setMainTab] = useState<MainTab>('programs');
  const [programsSubTab, setProgramsSubTab] = useState<ProgramsSubTab>('catalog');
  const [enrollmentSubTab, setEnrollmentSubTab] = useState<EnrollmentSubTab>('my_trainings');
  const [skillsSubTab, setSkillsSubTab] = useState<SkillsSubTab>('certifications');
  const [effectivenessSubTab, setEffectivenessSubTab] = useState<EffectivenessSubTab>('feedback');
  const [elearningSubTab, setElearningSubTab] = useState<ELearningSubTab>('library');
  const [budgetSubTab, setBudgetSubTab] = useState<BudgetSubTab>('allocation');
  const [reportsSubTab, setReportsSubTab] = useState<ReportsSubTab>('summary');

  const [programs, setPrograms] = useState<TrainingProgram[]>([]);
  const [batches, setBatches] = useState<TrainingBatch[]>([]);
  const [enrollments, setEnrollments] = useState<TrainingEnrollment[]>([]);
  const [waitlist, setWaitlist] = useState<WaitlistEntry[]>([]);
  const [certifications, setCertifications] = useState<Certification[]>([]);
  const [courses, setCourses] = useState<ElearningCourse[]>([]);
  const [courseProgress, setCourseProgress] = useState<CourseProgress[]>([]);
  const [budgets, setBudgets] = useState<TrainingBudget[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [enrolFor, setEnrolFor] = useState<TrainingProgram | null>(null);
  const [search, setSearch] = useState('');

  const [skillMatrixRows, setSkillMatrixRows] = useState<SkillMatrixRow[]>([]);
  const [skillMatrixLoading, setSkillMatrixLoading] = useState(false);
  const [skillMatrixError, setSkillMatrixError] = useState<string | null>(null);
  const [skillGaps, setSkillGaps] = useState<SkillGapRow[]>([]);
  const [skillGapsLoading, setSkillGapsLoading] = useState(false);
  const [skillGapsError, setSkillGapsError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    setLoadError(null);
    const results = await Promise.allSettled([
      HrTrainingService.programs().then(setPrograms),
      HrTrainingService.batches().then(setBatches),
      HrTrainingService.enrollments().then(setEnrollments),
      HrTrainingService.waitlist().then(setWaitlist),
      HrTrainingService.certifications().then(setCertifications),
      HrTrainingService.courses().then(setCourses),
      HrTrainingService.courseProgress().then(setCourseProgress),
      HrTrainingService.budgets().then(setBudgets),
    ]);
    const failed = results.find((r): r is PromiseRejectedResult => r.status === 'rejected');
    if (failed) setLoadError(failed.reason instanceof Error ? failed.reason.message : 'Some training data failed to load');
    setLoading(false);
  }, []);

  const loadSkillMatrix = async () => {
    setSkillMatrixLoading(true);
    setSkillMatrixError(null);
    try {
      const rows = await HrPagesService.get<SkillMatrixRow[]>('/hr/user-skills/matrix');
      setSkillMatrixRows(Array.isArray(rows) ? rows : []);
    } catch (err) {
      setSkillMatrixError(err instanceof Error ? err.message : 'Failed to load skill matrix');
    } finally {
      setSkillMatrixLoading(false);
    }
  };

  const loadSkillGaps = async () => {
    setSkillGapsLoading(true);
    setSkillGapsError(null);
    try {
      const rows = await HrPagesService.get<SkillGapRow[]>('/hr/skill-gaps');
      setSkillGaps(Array.isArray(rows) ? rows : []);
    } catch (err) {
      setSkillGapsError(err instanceof Error ? err.message : 'Failed to load skill gaps');
    } finally {
      setSkillGapsLoading(false);
    }
  };

  useEffect(() => {
    refresh();
    loadSkillMatrix();
    loadSkillGaps();
  }, [refresh]);

  // The header search narrows every list on the page.
  const q = search.trim().toLowerCase();
  const match = (...parts: unknown[]) => !q || parts.join(' ').toLowerCase().includes(q);
  const fPrograms = useMemo(() => programs.filter((p) => match(p.title, p.code, p.category, p.description)), [programs, q]); // eslint-disable-line react-hooks/exhaustive-deps
  const fEnrollments = useMemo(() => enrollments.filter((e) => match(e.employeeName, e.employeeCode, e.programTitle)), [enrollments, q]); // eslint-disable-line react-hooks/exhaustive-deps
  const fCertifications = certifications.filter((c) => match(c.name, c.employeeName, c.issuer));

  const mainTabs = [
    { id: 'programs' as MainTab, label: 'Training Programs', icon: GraduationCap },
    { id: 'enrollment' as MainTab, label: 'Enrollment & Attendance', icon: UserCheck },
    { id: 'skills' as MainTab, label: 'Skill Development', icon: Target },
    { id: 'effectiveness' as MainTab, label: 'Training Effectiveness', icon: TrendingUp },
    { id: 'elearning' as MainTab, label: 'E-Learning', icon: Video },
    { id: 'budget' as MainTab, label: 'Training Budget', icon: DollarSign },
    { id: 'reports' as MainTab, label: 'Training Reports', icon: BarChart3 },
  ];

  const subTabs: Record<MainTab, { id: string; label: string; icon: any }[]> = {
    programs: [
      { id: 'catalog', label: 'Program Catalog', icon: BookOpen },
      { id: 'create', label: 'Create Program', icon: Plus },
      { id: 'schedule', label: 'Program Schedule', icon: Calendar },
      { id: 'external', label: 'External Training', icon: Briefcase },
    ],
    enrollment: [
      { id: 'enroll', label: 'Enroll in Training', icon: Plus },
      { id: 'my_trainings', label: 'Enrolments', icon: BookMarked },
      { id: 'attendance', label: 'Training Attendance', icon: ClipboardList },
      { id: 'waitlist', label: 'Waiting List', icon: Clock },
    ],
    skills: [
      { id: 'matrix', label: 'Skill Matrix', icon: Target },
      { id: 'gap_analysis', label: 'Skill Gap Analysis', icon: TrendingUp },
      { id: 'certifications', label: 'Certification Tracking', icon: Award },
    ],
    effectiveness: [
      { id: 'feedback', label: 'Training Outcomes', icon: Star },
    ],
    elearning: [
      { id: 'library', label: 'Course Library', icon: BookOpen },
      { id: 'progress', label: 'Course Progress', icon: TrendingUp },
      { id: 'certifications', label: 'Certifications', icon: Award },
    ],
    budget: [
      { id: 'allocation', label: 'Budget Allocation', icon: DollarSign },
      { id: 'tracking', label: 'Budget Tracking', icon: TrendingUp },
      { id: 'costs', label: 'Training Costs', icon: FileText },
    ],
    reports: [
      { id: 'summary', label: 'Training Summary', icon: BarChart3 },
      { id: 'employee', label: 'Employee Training', icon: Users },
      { id: 'department', label: 'Department Training', icon: Building2 },
      { id: 'hours', label: 'Training Hours', icon: Clock },
    ],
  };

  const currentSub: Record<MainTab, string> = {
    programs: programsSubTab,
    enrollment: enrollmentSubTab,
    skills: skillsSubTab,
    effectiveness: effectivenessSubTab,
    elearning: elearningSubTab,
    budget: budgetSubTab,
    reports: reportsSubTab,
  };

  const setCurrentSubTab = (tab: string) => {
    switch (mainTab) {
      case 'programs': setProgramsSubTab(tab as ProgramsSubTab); break;
      case 'enrollment': setEnrollmentSubTab(tab as EnrollmentSubTab); break;
      case 'skills': setSkillsSubTab(tab as SkillsSubTab); break;
      case 'effectiveness': setEffectivenessSubTab(tab as EffectivenessSubTab); break;
      case 'elearning': setElearningSubTab(tab as ELearningSubTab); break;
      case 'budget': setBudgetSubTab(tab as BudgetSubTab); break;
      case 'reports': setReportsSubTab(tab as ReportsSubTab); break;
    }
  };

  const renderContent = () => {
    switch (mainTab) {
      case 'programs':
        if (programsSubTab === 'create') return <ProgramForm onSaved={refresh} />;
        if (programsSubTab === 'schedule') return <BatchList programs={programs} batches={batches} enrollments={enrollments} onChanged={refresh} />;
        return (
          <ProgramCatalog
            programs={programsSubTab === 'external' ? fPrograms.filter((p) => p.mode === 'external') : fPrograms}
            batches={batches}
            onChanged={refresh}
            onEnrol={setEnrolFor}
            onAdd={() => setProgramsSubTab('create')}
          />
        );
      case 'enrollment':
        if (enrollmentSubTab === 'enroll') return <EnrolForm programs={programs} batches={batches} onDone={refresh} />;
        if (enrollmentSubTab === 'waitlist') return <WaitlistTable entries={waitlist} programs={programs} />;
        if (enrollmentSubTab === 'attendance')
          return <EnrolmentTable title="Training Attendance" enrollments={fEnrollments.filter((e) => ['approved', 'in_progress'].includes(e.status))} onChanged={refresh} />;
        return <EnrolmentTable title="Enrolments" enrollments={fEnrollments} onChanged={refresh} />;
      case 'skills':
        if (skillsSubTab === 'matrix') return <SkillMatrixSection rows={skillMatrixRows} loading={skillMatrixLoading} error={skillMatrixError} />;
        if (skillsSubTab === 'gap_analysis') return <SkillGapSection gaps={skillGaps} loading={skillGapsLoading} error={skillGapsError} />;
        return <CertificationsPanel certifications={fCertifications} onChanged={refresh} />;
      case 'effectiveness':
        return <EffectivenessSection enrollments={fEnrollments} loading={loading} error={loadError} />;
      case 'elearning':
        if (elearningSubTab === 'certifications') return <CertificationsPanel certifications={fCertifications} onChanged={refresh} />;
        return <CoursesPanel courses={courses} progress={courseProgress} view={elearningSubTab === 'library' ? 'library' : 'progress'} onChanged={refresh} />;
      case 'budget':
        if (budgetSubTab === 'tracking' || budgetSubTab === 'costs') {
          return <ProgramCostSection programs={fPrograms} loading={loading} error={loadError} subTab={budgetSubTab} />;
        }
        return <BudgetPanel budgets={budgets} onChanged={refresh} />;
      case 'reports':
        return <ReportsSection enrollments={fEnrollments} programs={fPrograms} loading={loading} error={loadError} subTab={reportsSubTab} />;
      default:
        return null;
    }
  };

  const renewalsDue = certifications.filter((c) => ['expiring', 'expired'].includes(certState(c))).length;

  return (
    <div className="min-h-screen bg-gray-900 p-6">
      <div className="max-w-7xl mx-auto space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold text-white">Training & Development</h1>
            <p className="text-gray-400">Programs, batches, enrolment, attendance, certification and budgets</p>
          </div>
          <div className="relative">
            <Search className="h-4 w-4 absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
            <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search programs, people, certificates…" className="pl-9 pr-4 py-2 bg-gray-800 text-white rounded-lg border border-gray-700 text-sm w-72" />
          </div>
        </div>

        {loadError && <div className="rounded-lg border border-red-900 bg-red-900/30 px-4 py-2 text-sm text-red-300">{loadError}</div>}
        {notice && (
          <div className="rounded-lg border border-green-900 bg-green-900/30 px-4 py-2 text-sm text-green-300 flex justify-between">
            <span><CheckCircle className="h-4 w-4 inline mr-1" />{notice}</span>
            <button onClick={() => setNotice(null)} aria-label="Dismiss"><XCircle className="h-4 w-4" /></button>
          </div>
        )}
        {renewalsDue > 0 && (
          <div className="rounded-lg border border-yellow-900 bg-yellow-900/20 px-4 py-2 text-sm text-yellow-300">
            <Zap className="h-4 w-4 inline mr-1" />
            {renewalsDue} certification(s) expired or due for renewal within 60 days.
          </div>
        )}

        <TrainingDashboardView programs={programs} batches={batches} enrollments={enrollments} budgets={budgets} courses={courses} progress={courseProgress} />

        <div className="border-b border-gray-700">
          <div className="flex gap-1 overflow-x-auto">
            {mainTabs.map((tab) => (
              <button
                key={tab.id}
                onClick={() => setMainTab(tab.id)}
                className={`flex items-center gap-2 px-4 py-3 text-sm font-medium border-b-2 transition-colors whitespace-nowrap ${
                  mainTab === tab.id ? 'border-blue-500 text-blue-400' : 'border-transparent text-gray-400 hover:text-gray-300'
                }`}
              >
                <tab.icon className="h-4 w-4" />
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          {subTabs[mainTab].map((tab) => (
            <button
              key={tab.id}
              onClick={() => setCurrentSubTab(tab.id)}
              className={`flex items-center gap-2 px-3 py-2 text-sm rounded-lg transition-colors ${
                currentSub[mainTab] === tab.id ? 'bg-blue-600 text-white' : 'bg-gray-800 text-gray-400 hover:bg-gray-700 hover:text-gray-300'
              }`}
            >
              <tab.icon className="h-4 w-4" />
              {tab.label}
            </button>
          ))}
        </div>

        <div className="mt-6">{loading ? <LoadingBanner label="Loading training data…" /> : renderContent()}</div>
      </div>

      {enrolFor && (
        <EnrolDialog
          program={enrolFor}
          batches={batches}
          onClose={() => setEnrolFor(null)}
          onDone={(m) => {
            setNotice(m);
            refresh();
          }}
        />
      )}
    </div>
  );
}
