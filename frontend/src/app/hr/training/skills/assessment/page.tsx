'use client';

import { DataGrid } from '@/components/data-grid';
import { Button } from '@/components/ui/button';
import React, { useState, useEffect } from 'react';
import {
  ClipboardCheck,
  Search,
  Plus,
  TrendingUp,
  AlertCircle,
  CheckCircle2,
} from 'lucide-react';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Cell
} from 'recharts';
import { HrPagesService } from '@/services/hr-pages.service';
import { rowMatches } from '@/lib/row-search';

interface Assessment {
  id: number | string;
  employee: string;
  role: string;
  skill: string;
  score: number;
  date: string;
  status: string;
  reviewer: string;
}

export default function AssessmentPage() {
  const [searchTerm, setSearchTerm] = useState('');
  const [showNewAssessmentModal, setShowNewAssessmentModal] = useState(false);
  const [selectedRole, setSelectedRole] = useState('All Roles');
  const [assessments, setAssessments] = useState<Assessment[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [form, setForm] = useState({
    employeeName: '',
    category: 'Technical',
    skillName: '',
    score: 3,
    feedback: '',
  });

  const load = async () => {
    setIsLoading(true);
    setLoadError(null);
    try {
      const raw = (await HrPagesService.skillAssessments()) as any[];
      const statusMap: Record<string, string> = {
        completed: 'Completed',
        in_review: 'In Review',
        'in-review': 'In Review',
        pending: 'In Review',
        needs_improvement: 'Needs Improvement',
        'needs-improvement': 'Needs Improvement',
      };
      const mapped: Assessment[] = (Array.isArray(raw) ? raw : []).map((r) => ({
        id: r.id ?? '',
        employee: r.employeeName ?? '',
        role: r.category ?? '',
        skill: r.skillName ?? r.skillCode ?? '',
        score: Number(r.score ?? 0),
        date: r.assessmentDate ?? '',
        status: statusMap[String(r.status ?? '').toLowerCase()] ?? (r.status ?? 'In Review'),
        reviewer: r.assessor ?? 'Pending',
      }));
      setAssessments(mapped);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Failed to load assessments');
      setAssessments([]);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleSubmitAssessment = async () => {
    if (!form.employeeName || !form.skillName) {
      setSubmitError('Please provide an employee and a skill.');
      return;
    }
    setSubmitting(true);
    setSubmitError(null);
    try {
      await HrPagesService.createSkillAssessment({
        employeeName: form.employeeName,
        category: form.category,
        skillName: form.skillName,
        score: form.score,
        feedback: form.feedback,
        assessmentDate: new Date().toISOString().split('T')[0],
        status: 'pending',
      });
      setShowNewAssessmentModal(false);
      setForm({ employeeName: '', category: 'Technical', skillName: '', score: 3, feedback: '' });
      await load();
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'Failed to save assessment.');
    } finally {
      setSubmitting(false);
    }
  };

  const total = assessments.length;
  const pendingReviews = assessments.filter((a) => a.status !== 'Completed').length;
  const avgScore = total > 0
    ? (assessments.reduce((sum, a) => sum + (Number(a.score) || 0), 0) / total).toFixed(1)
    : '0.0';
  const certifiedPros = assessments.filter((a) => a.status === 'Completed' && a.score >= 4).length;

  const assessmentStats = [
    { title: 'Total Assessments', value: String(total), change: '', icon: ClipboardCheck, color: 'text-blue-600', bg: 'bg-blue-100' },
    { title: 'Pending Reviews', value: String(pendingReviews), change: '', icon: AlertCircle, color: 'text-amber-600', bg: 'bg-amber-100' },
    { title: 'Avg. Skill Score', value: avgScore, change: '', icon: TrendingUp, color: 'text-green-600', bg: 'bg-green-100' },
    { title: 'Certified Pros', value: String(certifiedPros), change: '', icon: CheckCircle2, color: 'text-purple-600', bg: 'bg-purple-100' },
  ];

  const skillDistribution = [
    { name: 'Beginner', value: assessments.filter((a) => a.score < 2).length, color: 'var(--chart-5)' },
    { name: 'Intermediate', value: assessments.filter((a) => a.score >= 2 && a.score < 3.5).length, color: 'var(--chart-1)' },
    { name: 'Advanced', value: assessments.filter((a) => a.score >= 3.5 && a.score < 4.5).length, color: 'var(--chart-3)' },
    { name: 'Expert', value: assessments.filter((a) => a.score >= 4.5).length, color: 'var(--chart-3)' },
  ];

  const getScoreColor = (score: number) => {
    if (score >= 4.5) return 'text-green-600 bg-green-50';
    if (score >= 3.5) return 'text-blue-600 bg-blue-50';
    if (score >= 2.5) return 'text-amber-600 bg-amber-50';
    return 'text-red-600 bg-red-50';
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'Completed': return 'text-green-700 bg-green-50 ring-green-600/20';
      case 'In Review': return 'text-blue-700 bg-blue-50 ring-blue-600/20';
      case 'Needs Improvement': return 'text-red-700 bg-red-50 ring-red-600/20';
      default: return 'text-gray-600 bg-gray-50 ring-gray-500/10';
    }
  };

  return (
    <div className="p-3 space-y-2">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <h1 className="text-xl font-semibold text-gray-900 flex items-center gap-2">
            <ClipboardCheck className="h-5 w-5 text-purple-600" />
            Skill Assessment
          </h1>
          <p className="text-gray-500 mt-1">Manage and track employee skill evaluations</p>
        </div>
        <div className="flex gap-3">
          <Button
            onClick={() => setShowNewAssessmentModal(true)}
          >
            <Plus />
            New Assessment
          </Button>
        </div>
      </div>

      {isLoading && (
        <div className="flex items-center gap-2 rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-sm text-blue-700">
          <div className="h-4 w-4 animate-spin rounded-full border-2 border-blue-300 border-t-blue-600" />
          Loading assessments…
        </div>
      )}
      {loadError && !isLoading && (
        <div className="flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
          <AlertCircle className="h-4 w-4" />
          {loadError}
        </div>
      )}

      {/* Stats Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-2">
        {assessmentStats.map((stat, index) => (
          <div key={index} className="bg-white p-3 rounded-lg border border-gray-200">
            <div className="flex items-center justify-between mb-2">
              <div className="flex-shrink-0 text-gray-400">
                <stat.icon className="h-4 w-4" />
              </div>
              {stat.change && (
                <span className={`text-xs font-semibold px-1.5 py-0.5 rounded ${(stat.change ?? '').startsWith('+') ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-700'
                  }`}>
                  {stat.change}
                </span>
              )}
            </div>
            <h3 className="text-gray-500 text-sm font-medium">{stat.title}</h3>
            <p className="text-xl font-semibold text-gray-900 mt-1">{stat.value}</p>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-3">
        {/* Main Table Section */}
        <div className="lg:col-span-2 bg-white rounded-lg border border-gray-200">
          <div className="p-3 border-b border-gray-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <h2 className="text-base font-semibold text-gray-900">Recent Assessments</h2>
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
              <input
                type="text"
                placeholder="Search employees..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="h-8 pl-8 w-full sm:w-64 rounded border border-gray-300 px-2 text-sm"
              />
            </div>
          </div>
          <div className="overflow-x-auto">
            <DataGrid search={false}>
              <thead className="font-semibold text-gray-500">
                <tr>
                  <th>Employee</th>
                  <th>Skill Evaluated</th>
                  <th>Score</th>
                  <th>Status</th>
                  <th className="text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {assessments.filter((r) => rowMatches(r, searchTerm)).map((assessment) => (
                  <tr key={assessment.id}>
                    <td>
                      <div className="flex items-center gap-3">
                        <div className="h-8 w-8 rounded-full bg-purple-100 flex items-center justify-center text-purple-600 font-semibold text-xs ring-2 ring-white">
                          {(assessment.employee ?? '').split(' ').map(n => n[0]).join('')}
                        </div>
                        <div>
                          <p className="font-semibold text-gray-900">{assessment.employee}</p>
                          <p className="text-xs text-gray-500">{assessment.role}</p>
                        </div>
                      </div>
                    </td>
                    <td>
                      <span className="font-medium text-gray-900">{assessment.skill}</span>
                      <p className="text-xs text-gray-500">Evaluator: {assessment.reviewer}</p>
                    </td>
                    <td>
                      <span className={`inline-flex items-center px-1.5 py-0.5 rounded text-xs font-medium ${getScoreColor(assessment.score)}`}>
                        {assessment.score} / 5.0
                      </span>
                    </td>
                    <td>
                      <span className={`inline-flex items-center rounded-md px-2 py-1 text-xs font-medium ring-1 ring-inset ${getStatusColor(assessment.status)}`}>
                        {assessment.status}
                      </span>
                    </td>
                    <td className="text-right">
                    </td>
                  </tr>
                ))}
              </tbody>
            </DataGrid>
          </div>
        </div>

        {/* Skill Distribution Chart */}
        <div className="bg-white rounded-lg border border-gray-200 p-3">
          <h2 className="text-base font-semibold text-gray-900 mb-2">Proficiency Distribution</h2>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={skillDistribution} layout="vertical" margin={{ top: 5, right: 30, left: 40, bottom: 5 }}>
                <CartesianGrid strokeDasharray="3 3" horizontal={true} vertical={false} stroke="#e5e7eb" />
                <XAxis type="number" hide />
                <YAxis
                  dataKey="name"
                  type="category"
                  axisLine={false}
                  tickLine={false}
                  width={80}
                  tick={{ fontSize: 12, fill: 'var(--chart-5)' }}
                />
                <Tooltip
                  cursor={{ fill: 'transparent' }}
                  contentStyle={{
                    backgroundColor: '#fff',
                    borderRadius: '8px',
                    border: '1px solid #e5e7eb',
                    boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.1)'
                  }}
                />
                <Bar dataKey="value" radius={[0, 4, 4, 0]} barSize={32}>
                  {skillDistribution.map((entry, index) => (
                    <Cell key={`cell-${index}`} fill={entry.color} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
          <div className="mt-3 space-y-2">
            <h3 className="text-sm font-semibold text-gray-900">Recommended Actions</h3>
            <div className="p-3 bg-purple-50 rounded-lg border border-purple-100 flex items-start gap-3">
              <AlertCircle className="w-4 h-4 text-purple-600 flex-shrink-0 mt-0.5" />
              <div>
                <p className="text-sm font-medium text-purple-900">Upskill Intermediate Level</p>
                <p className="text-xs text-purple-700 mt-1">35% of workforce is at intermediate level. Schedule advanced workshops.</p>
              </div>
            </div>
            <div className="p-3 bg-blue-50 rounded-lg border border-blue-100 flex items-start gap-3">
              <CheckCircle2 className="w-4 h-4 text-blue-600 flex-shrink-0 mt-0.5" />
              <div>
                <p className="text-sm font-medium text-blue-900">Mentorship Program</p>
                <p className="text-xs text-blue-700 mt-1">Pair Experts (20%) with Beginners (15%) to accelerate learning.</p>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* New Assessment Modal (Mock) */}
      {showNewAssessmentModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-gray-950/40">
          <div className="bg-white rounded-lg w-full max-w-lg p-3 m-4">
            <div className="flex justify-between items-center mb-2">
              <h2 className="text-base font-semibold text-gray-900">New Skill Assessment</h2>
              <button
                onClick={() => setShowNewAssessmentModal(false)}
                className="text-gray-400 hover:text-gray-600"
              >
                &times;
              </button>
            </div>

            <div className="space-y-2">
              {submitError && (
                <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
                  {submitError}
                </div>
              )}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Employee</label>
                <input
                  type="text"
                  value={form.employeeName}
                  onChange={(e) => setForm({ ...form, employeeName: e.target.value })}
                  className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                  placeholder="Employee name"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Skill Category</label>
                <select
                  value={form.category}
                  onChange={(e) => setForm({ ...form, category: e.target.value })}
                  className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                >
                  <option>Technical</option>
                  <option>Soft Skills</option>
                  <option>Leadership</option>
                </select>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Specific Skill</label>
                <input
                  type="text"
                  value={form.skillName}
                  onChange={(e) => setForm({ ...form, skillName: e.target.value })}
                  className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                  placeholder="e.g. React.js"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Proficiency Score (1-5): {form.score}</label>
                <input
                  type="range"
                  min="1"
                  max="5"
                  step="0.5"
                  value={form.score}
                  onChange={(e) => setForm({ ...form, score: Number(e.target.value) })}
                  className="w-full accent-purple-600"
                />
                <div className="flex justify-between text-xs text-gray-500">
                  <span>1 (Novice)</span>
                  <span>5 (Expert)</span>
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Notes</label>
                <textarea
                  rows={3}
                  value={form.feedback}
                  onChange={(e) => setForm({ ...form, feedback: e.target.value })}
                  className="py-1.5 w-full rounded border border-gray-300 px-2 text-sm"
                ></textarea>
              </div>
            </div>

            <div className="mt-3 flex justify-end gap-3">
              <Button
                variant="outline"
                onClick={() => setShowNewAssessmentModal(false)}
                disabled={submitting}
              >
                Cancel
              </Button>
              <Button
                onClick={handleSubmitAssessment}
                disabled={submitting}
              >
                {submitting ? 'Saving…' : 'Submit Assessment'}
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
