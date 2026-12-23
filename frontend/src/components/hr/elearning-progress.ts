/**
 * E-learning progress figures from the company's enrolment rows
 * (/hr/elearning-progress) and course catalogue (/hr/elearning-courses).
 */
import type { CourseProgress, ElearningCourse } from '@/services/hr-training.service';

export interface CourseRow {
  id: string;
  name: string;
  enrolled: number;
  completed: number;
  avgProgress: number;
  hours: number;
  certification: boolean;
}

export interface Achievement {
  id: string;
  employeeName: string;
  course: string;
  date: string;
}

export interface ElearningSummary {
  totalHours: number;
  enrolments: number;
  completed: number;
  inProgress: number;
  certificationsEarned: number;
  completionRate: number | null;
  weekly: { week: string; enrolments: number; completions: number }[];
  courses: CourseRow[];
  achievements: Achievement[];
}

const DAY = 86_400_000;

function isCompleted(p: CourseProgress): boolean {
  return (p.status ?? '').toLowerCase() === 'completed';
}

function dayOf(value?: string | null): number | null {
  if (!value) return null;
  const t = Date.parse(value);
  return Number.isNaN(t) ? null : t;
}

/** Monday 00:00 UTC of the week holding `t`. */
function weekStart(t: number): number {
  const d = new Date(t);
  const day = (d.getUTCDay() + 6) % 7;
  return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()) - day * DAY;
}

export function summariseElearning(
  progress: CourseProgress[],
  courses: ElearningCourse[],
  now: Date = new Date(),
  weeks = 6,
): ElearningSummary {
  const courseById = new Map(courses.map((c) => [c.id, c]));
  const minutes = progress.reduce((sum, p) => sum + Number(p.timeSpentMinutes ?? 0), 0);
  const completedRows = progress.filter(isCompleted);
  const inProgress = progress.filter((p) => (p.status ?? '').toLowerCase() === 'in_progress').length;
  const certified = completedRows.filter((p) => courseById.get(p.courseId ?? '')?.certification);

  const thisWeek = weekStart(now.getTime());
  const weekly = Array.from({ length: weeks }, (_, i) => {
    const start = thisWeek - (weeks - 1 - i) * 7 * DAY;
    const label = new Date(start).toISOString().slice(5, 10);
    return { start, week: label, enrolments: 0, completions: 0 };
  });
  const bucket = (t: number | null) =>
    t === null ? undefined : weekly.find((w) => t >= w.start && t < w.start + 7 * DAY);
  for (const p of progress) {
    const e = bucket(dayOf(p.enrollmentDate));
    if (e) e.enrolments += 1;
    if (isCompleted(p)) {
      const c = bucket(dayOf(p.updatedAt));
      if (c) c.completions += 1;
    }
  }

  const byCourse = new Map<string, CourseProgress[]>();
  for (const p of progress) {
    const key = p.courseId ?? '';
    byCourse.set(key, [...(byCourse.get(key) ?? []), p]);
  }
  const courseRows: CourseRow[] = [...byCourse.entries()].map(([id, rows]) => {
    const course = courseById.get(id);
    return {
      id,
      name: course?.title ?? course?.code ?? 'Unknown course',
      enrolled: rows.length,
      completed: rows.filter(isCompleted).length,
      avgProgress: Math.round(rows.reduce((s, r) => s + Number(r.progressPct ?? 0), 0) / (rows.length || 1)),
      hours: Math.round((rows.reduce((s, r) => s + Number(r.timeSpentMinutes ?? 0), 0) / 60) * 10) / 10,
      certification: Boolean(course?.certification),
    };
  });
  courseRows.sort((a, b) => b.enrolled - a.enrolled || (a.name ?? '').localeCompare(b.name ?? ''));

  const achievements = certified
    .map((p) => ({
      id: p.id,
      employeeName: p.employeeName ?? '',
      course: courseById.get(p.courseId ?? '')?.title ?? '',
      date: (p.updatedAt ?? '').slice(0, 10),
    }))
    .sort((a, b) => (b.date ?? '').localeCompare(a.date ?? ''))
    .slice(0, 5);

  return {
    totalHours: Math.round((minutes / 60) * 10) / 10,
    enrolments: progress.length,
    completed: completedRows.length,
    inProgress,
    certificationsEarned: certified.length,
    completionRate: progress.length ? Math.round((completedRows.length / progress.length) * 100) : null,
    weekly: weekly.map(({ week, enrolments, completions }) => ({ week, enrolments, completions })),
    courses: courseRows,
    achievements,
  };
}
