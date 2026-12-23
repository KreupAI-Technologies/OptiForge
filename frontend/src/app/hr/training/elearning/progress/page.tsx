'use client';
import { DataGrid } from '@/components/data-grid';
import { Button } from '@/components/ui/button';
import { exportToCsv } from '@/lib/export';
import Link from 'next/link';

import React, { useEffect, useMemo, useState } from 'react';
import { Clock, BookOpen, Award, AlertCircle, Download } from 'lucide-react';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
} from 'recharts';
import {
  HrTrainingService,
  type CourseProgress,
  type ElearningCourse,
} from '@/services/hr-training.service';
import { summariseElearning } from '@/components/hr/elearning-progress';

export default function ProgressPage() {
  const [progress, setProgress] = useState<CourseProgress[]>([]);
  const [courses, setCourses] = useState<ElearningCourse[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      setIsLoading(true);
      setLoadError(null);
      try {
        const [rows, catalogue] = await Promise.all([
          HrTrainingService.courseProgress(),
          HrTrainingService.courses(),
        ]);
        if (!cancelled) {
          setProgress(rows);
          setCourses(catalogue);
        }
      } catch (err) {
        if (!cancelled) setLoadError(err instanceof Error ? err.message : 'Failed to load course progress');
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    };
    load();
    return () => {
      cancelled = true;
    };
  }, []);

  const summary = useMemo(() => summariseElearning(progress, courses), [progress, courses]);

  return (
    <div className="p-3 space-y-2">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <h1 className="text-xl font-semibold text-gray-900 flex items-center gap-2">
            Course Progress
          </h1>
          <p className="text-gray-500 mt-1">E-learning enrolments, time spent and completions across the company</p>
        </div>
        <Button
          variant="outline"
          type="button"
          onClick={() => exportToCsv('elearning-progress', summary.courses)}
        >
          <Download />
          Export Report
        </Button>
      </div>

      {isLoading && (
        <div className="flex items-center gap-2 rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-sm text-blue-700">
          <div className="h-4 w-4 animate-spin rounded-full border-2 border-blue-300 border-t-blue-600" />
          Loading course progress…
        </div>
      )}
      {loadError && !isLoading && (
        <div className="flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
          <AlertCircle className="h-4 w-4" />
          {loadError}
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
        <div className="bg-white p-3 rounded-lg border border-gray-200 flex items-center justify-between">
          <div>
            <p className="text-sm font-medium text-gray-500">Total Hours Learned</p>
            <h2 className="text-base font-semibold text-gray-900 mt-2">{summary.totalHours}h</h2>
            <span className="text-xs text-gray-500 mt-2 inline-block">
              {summary.enrolments} enrolments, {summary.inProgress} in progress
            </span>
          </div>
          <div className="flex-shrink-0 text-gray-400">
            <Clock className="h-4 w-4" />
          </div>
        </div>

        <div className="bg-white p-3 rounded-lg border border-gray-200 flex items-center justify-between">
          <div>
            <p className="text-sm font-medium text-gray-500">Courses Completed</p>
            <h2 className="text-base font-semibold text-gray-900 mt-2">{summary.completed}</h2>
            <span className="text-xs text-blue-600 bg-blue-50 px-1.5 py-0.5 rounded font-medium inline-flex items-center mt-2">
              {summary.certificationsEarned} with certification
            </span>
          </div>
          <div className="flex-shrink-0 text-gray-400">
            <BookOpen className="h-4 w-4" />
          </div>
        </div>

        <div className="bg-white p-3 rounded-lg border border-gray-200 flex items-center justify-between">
          <div>
            <p className="text-sm font-medium text-gray-500">Completion Rate</p>
            <h2 className="text-base font-semibold text-gray-900 mt-2">
              {summary.completionRate === null ? '—' : `${summary.completionRate}%`}
            </h2>
            <span className="text-xs text-gray-500 mt-2 inline-block">Completed vs all enrolments</span>
          </div>
          <div className="flex-shrink-0 text-gray-400">
            <Award className="h-4 w-4" />
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-2">
        <div className="lg:col-span-2 bg-white rounded-lg border border-gray-200 p-3">
          <h2 className="text-base font-semibold text-gray-900 mb-2">Weekly Activity (week starting)</h2>
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={summary.weekly} margin={{ top: 10, right: 30, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e5e7eb" />
                <XAxis dataKey="week" axisLine={false} tickLine={false} tick={{ fill: 'var(--chart-5)' }} dy={10} />
                <YAxis allowDecimals={false} axisLine={false} tickLine={false} tick={{ fill: 'var(--chart-5)' }} />
                <Tooltip cursor={{ fill: '#f3f4f6' }} contentStyle={{ borderRadius: '8px', border: '1px solid #e5e7eb' }} />
                <Legend />
                <Bar dataKey="enrolments" name="Enrolments" fill="var(--chart-3)" radius={[4, 4, 0, 0]} />
                <Bar dataKey="completions" name="Completions" fill="var(--chart-4)" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="bg-white rounded-lg border border-gray-200 p-3">
          <h2 className="text-base font-semibold text-gray-900 mb-2">Latest Certified Completions</h2>
          {(summary.achievements ?? []).length === 0 ? (
            <p className="text-sm text-gray-500">No certified course has been completed yet.</p>
          ) : (
            <div className="space-y-2">
              {(summary.achievements ?? []).map((a) => (
                <div key={a.id} className="p-3 border border-green-200 bg-green-50 rounded-lg">
                  <h3 className="text-sm font-semibold text-green-900">{a.course}</h3>
                  <p className="text-xs text-green-700">
                    {a.employeeName || 'Employee'}{a.date ? `, completed ${a.date}` : ''}
                  </p>
                </div>
              ))}
            </div>
          )}
          <Link
            href="/hr/training/elearning/certifications"
            className="block text-center w-full mt-3 py-2 text-sm font-medium text-gray-600 hover:text-gray-900 border border-gray-300 rounded-lg hover:bg-gray-50 transition-colors"
          >
            View All Certifications
          </Link>
        </div>
      </div>

      <div className="bg-white rounded-lg border border-gray-200">
        <div className="p-3 border-b border-gray-200">
          <h2 className="text-base font-semibold text-gray-900">Progress by Course</h2>
        </div>
        <div className="overflow-x-auto">
          <DataGrid>
            <thead className="font-semibold text-gray-500">
              <tr>
                <th>Course</th>
                <th>Enrolled</th>
                <th>Average Progress</th>
                <th>Completed</th>
                <th>Hours</th>
                <th>Certificate</th>
              </tr>
            </thead>
            <tbody>
              {(summary.courses ?? []).length === 0 && !isLoading && (
                <tr>
                  <td colSpan={6} className="text-center text-gray-500">
                    Nobody is enrolled in an e-learning course yet.
                  </td>
                </tr>
              )}
              {(summary.courses ?? []).map((course) => (
                <tr key={course.id}>
                  <td className="font-medium text-gray-900">{course.name}</td>
                  <td>{course.enrolled}</td>
                  <td className="w-48">
                    <div className="flex items-center gap-2">
                      <div className="flex-1 h-2 bg-gray-100 rounded-full overflow-hidden">
                        <div
                          className={`h-full rounded-full ${course.avgProgress === 100 ? 'bg-green-500' : 'bg-purple-600'}`}
                          style={{ width: `${course.avgProgress}%` }}
                        />
                      </div>
                      <span className="text-xs w-8 text-right">{course.avgProgress}%</span>
                    </div>
                  </td>
                  <td>{course.completed}</td>
                  <td>{course.hours}</td>
                  <td>{course.certification ? 'Yes' : 'No'}</td>
                </tr>
              ))}
            </tbody>
          </DataGrid>
        </div>
      </div>
    </div>
  );
}
