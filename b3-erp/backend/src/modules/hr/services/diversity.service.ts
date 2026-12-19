import { BadRequestException, Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import { Employee, Gender } from '../entities/employee.entity';
import { EmployeeMovement } from '../entities/employee-movement.entity';
import { TrainingEnrollment } from '../entities/training-enrollment.entity';
import { TrainingSchedule } from '../entities/training-schedule.entity';
import { TrainingProgram } from '../entities/training-program.entity';
import { TrainingAttendance } from '../entities/training-attendance.entity';
import { PoshCommitteeMember } from '../entities/posh-committee-member.entity';
import {
  POSH_TOPIC,
  employedAt,
  hiringStats,
  promotionStats,
  sexOf,
  trainingStats,
  trendOf,
  type Sex,
} from './diversity-calc';
import { Designation, DesignationLevel } from '../entities/designation.entity';
import {
  CompensationDataDto,
  DiversityKind,
  DiversityMetricDto,
  EEOCategoryDto,
  EeoBreakdownDto,
  EeoTrainingDataDto,
  HiringMetricsDto,
  LeadershipMetricsDto,
  MetricsBreakdownDto,
  PoshBreakdownDto,
  PromotionDataDto,
} from '../dto/diversity-breakdown.dto';

/**
 * Aggregates workforce diversity / EEO / POSH figures for the
 * /hr/compliance/diversity/* pages, all from the company's own records:
 * hr_employees (gender, dateOfBirth, education, salary, designation level,
 * joining/relieving dates), employee movements (promotions), training
 * enrollments and schedules, and the POSH committee roster. Trends compare a
 * share with the workforce of 12 months ago. Demographics the schema does not
 * capture (disability, ethnicity) are returned empty, not invented.
 */
@Injectable()
export class DiversityService {
  constructor(
    @InjectRepository(Employee)
    private readonly employeeRepo: Repository<Employee>,
    @InjectRepository(EmployeeMovement)
    private readonly movementRepo: Repository<EmployeeMovement>,
    @InjectRepository(TrainingEnrollment)
    private readonly enrollmentRepo: Repository<TrainingEnrollment>,
    @InjectRepository(TrainingSchedule)
    private readonly scheduleRepo: Repository<TrainingSchedule>,
    @InjectRepository(TrainingAttendance)
    private readonly attendanceRepo: Repository<TrainingAttendance>,
    @InjectRepository(TrainingProgram)
    private readonly programRepo: Repository<TrainingProgram>,
    @InjectRepository(PoshCommitteeMember)
    private readonly committeeRepo: Repository<PoshCommitteeMember>,
  ) {}

  // --- Stable reference config (schema has no column for these) -------------

  /** Female-representation target (%) per EEO job category. */
  private static readonly EEO_FEMALE_TARGETS: Record<string, number> = {
    'Executive/Senior Officials': 30,
    Managers: 30,
    Professionals: 35,
    Technicians: 25,
    'Sales Workers': 40,
    'Administrative Support': 50,
    'Craft Workers': 10,
    Operatives: 10,
  };

  /** Canonical EEO category order for a stable table. */
  private static readonly EEO_CATEGORY_ORDER: string[] = [
    'Executive/Senior Officials',
    'Managers',
    'Professionals',
    'Technicians',
    'Sales Workers',
    'Administrative Support',
    'Craft Workers',
    'Operatives',
  ];





  // --- Public entry point ---------------------------------------------------

  async getBreakdown(
    kind: DiversityKind,
  ): Promise<EeoBreakdownDto | MetricsBreakdownDto | PoshBreakdownDto> {
    switch (kind) {
      case 'eeo':
        return this.buildEeo();
      case 'metrics':
        return this.buildMetrics();
      case 'posh':
        return this.buildPosh();
      default:
        throw new BadRequestException(
          `Unknown diversity kind "${String(kind)}". Expected eeo | metrics | posh.`,
        );
    }
  }

  // --- Shared employee load -------------------------------------------------

  private async loadActiveEmployees(): Promise<Employee[]> {
    // Join designation so we can bucket into EEO categories / leadership.
    return this.employeeRepo.find({
      where: { isExited: false },
      relations: ['designation'],
    });
  }

  private static round1(n: number): number {
    return Math.round(n * 10) / 10;
  }

  /** Map a designation level to an EEO-1 job category. */
  private static eeoCategoryForLevel(level?: DesignationLevel | null): string {
    switch (level) {
      case DesignationLevel.CXO:
      case DesignationLevel.SVP:
      case DesignationLevel.VP:
      case DesignationLevel.DIRECTOR:
        return 'Executive/Senior Officials';
      case DesignationLevel.SENIOR_MANAGER:
      case DesignationLevel.MANAGER:
        return 'Managers';
      case DesignationLevel.LEAD:
      case DesignationLevel.SENIOR:
        return 'Professionals';
      case DesignationLevel.INTERMEDIATE:
        return 'Technicians';
      case DesignationLevel.JUNIOR:
        return 'Administrative Support';
      case DesignationLevel.ENTRY:
        return 'Operatives';
      default:
        return 'Professionals';
    }
  }

  private static isLeadershipLevel(level?: DesignationLevel | null): boolean {
    return (
      level === DesignationLevel.LEAD ||
      level === DesignationLevel.MANAGER ||
      level === DesignationLevel.SENIOR_MANAGER ||
      level === DesignationLevel.DIRECTOR ||
      level === DesignationLevel.VP ||
      level === DesignationLevel.SVP ||
      level === DesignationLevel.CXO
    );
  }

  // --- EEO ------------------------------------------------------------------

  private async buildEeo(): Promise<EeoBreakdownDto> {
    const employees = await this.loadActiveEmployees();

    // Aggregate job category × gender from live data.
    const byCategory = new Map<string, { male: number; female: number; other: number }>();
    for (const cat of DiversityService.EEO_CATEGORY_ORDER) {
      byCategory.set(cat, { male: 0, female: 0, other: 0 });
    }
    for (const emp of employees) {
      const cat = DiversityService.eeoCategoryForLevel(emp.designation?.level);
      const bucket =
        byCategory.get(cat) ??
        byCategory.set(cat, { male: 0, female: 0, other: 0 }).get(cat)!;
      if (emp.gender === Gender.FEMALE) bucket.female += 1;
      else if (emp.gender === Gender.OTHER) bucket.other += 1;
      else bucket.male += 1; // Male or unspecified
    }

    const eeoCategories: EEOCategoryDto[] = DiversityService.EEO_CATEGORY_ORDER.map(
      (category) => {
        const b = byCategory.get(category)!;
        const total = b.male + b.female + b.other;
        const targetFemale = DiversityService.EEO_FEMALE_TARGETS[category] ?? 30;
        const femalePct = total > 0 ? (b.female / total) * 100 : 0;
        return {
          category,
          male: b.male,
          female: b.female,
          other: b.other,
          total,
          targetFemale,
          targetMet: femalePct >= targetFemale,
        };
      },
    );

    // Compensation equity — LIVE from grossSalary (fallback ctc/basicSalary).
    const salaryOf = (e: Employee): number => {
      const val = e.grossSalary ?? e.ctc ?? e.basicSalary ?? null;
      return val != null ? Number(val) : 0;
    };
    const maleSalaries = employees
      .filter((e) => e.gender !== Gender.FEMALE && e.gender !== Gender.OTHER)
      .map(salaryOf)
      .filter((v) => v > 0);
    const femaleSalaries = employees
      .filter((e) => e.gender === Gender.FEMALE)
      .map(salaryOf)
      .filter((v) => v > 0);
    const avg = (xs: number[]): number =>
      xs.length ? Math.round(xs.reduce((a, b) => a + b, 0) / xs.length) : 0;
    const avgMaleSalary = avg(maleSalaries);
    const avgFemaleSalary = avg(femaleSalaries);
    const genderPayGap =
      avgMaleSalary > 0
        ? DiversityService.round1(
            ((avgMaleSalary - avgFemaleSalary) / avgMaleSalary) * 100,
          )
        : 0;
    const targetPayGap = 5.0;
    // Pay gap only when both groups have salaries recorded; zeros otherwise.
    const measured = avgMaleSalary > 0 && avgFemaleSalary > 0;
    const compensationData: CompensationDataDto = {
      avgMaleSalary,
      avgFemaleSalary,
      genderPayGap: measured ? genderPayGap : 0,
      targetPayGap,
      compliant: measured && genderPayGap <= targetPayGap,
    };

    // Promotions in the last 12 months (approved / implemented movements).
    const sexByCode = new Map<string, Sex>();
    const sexById = new Map<string, Sex>();
    for (const e of employees) {
      if (e.employeeCode) sexByCode.set(e.employeeCode, sexOf(e.gender));
      sexById.set(e.id, sexOf(e.gender));
    }
    const yearAgo = new Date(Date.now() - 365 * 86_400_000);
    const movements = await this.movementRepo.find({
      select: ['employeeCode', 'type', 'status', 'effectiveDate'],
    });
    const promotionData: PromotionDataDto = {
      ...promotionStats(movements, sexByCode, yearAgo),
      targetFemalePromotionRate: 30.0,
    };

    // Completed training hours of current employees, by sex.
    const enrollments = employees.length
      ? await this.enrollmentRepo.find({
          where: { employeeId: In(employees.map((e) => e.id)) },
          select: ['employeeId', 'status', 'duration', 'category', 'programTitle'],
        })
      : [];
    const activeFemale = employees.filter((e) => sexOf(e.gender) === 'female').length;
    const trainingData: EeoTrainingDataDto = trainingStats(
      enrollments,
      sexById,
      employees.length - activeFemale,
      activeFemale,
    );

    return { eeoCategories, promotionData, compensationData, trainingData };
  }

  // --- Metrics --------------------------------------------------------------

  private async buildMetrics(): Promise<MetricsBreakdownDto> {
    const all = await this.employeeRepo.find({ relations: ['designation', 'department'] });
    const now = new Date();
    const yearAgo = new Date(now.getTime() - 365 * 86_400_000);
    const employees = employedAt(all, now);
    const before = employedAt(all, yearAgo);

    /** Counts per bucket now, with the share change against a year ago. */
    const metric = (
      category: string,
      buckets: string[],
      classify: (e: Employee, at: Date) => string | null,
      denominator?: (pop: Employee[], at: Date) => number,
    ): DiversityMetricDto[] => {
      const count = (pop: Employee[], at: Date) => {
        const m = new Map<string, number>(buckets.map((b) => [b, 0]));
        for (const e of pop) {
          const k = classify(e, at);
          if (k != null && m.has(k)) m.set(k, m.get(k)! + 1);
        }
        return m;
      };
      const nowC = count(employees, now);
      const thenC = count(before, yearAgo);
      const nowD = denominator ? denominator(employees, now) : employees.length;
      const thenD = denominator ? denominator(before, yearAgo) : before.length;
      return buckets.map((b) => {
        const total = nowC.get(b) ?? 0;
        const percentage = nowD > 0 ? DiversityService.round1((total / nowD) * 100) : 0;
        const thenPct = thenD > 0 ? ((thenC.get(b) ?? 0) / thenD) * 100 : null;
        return { category, subcategory: b, total, percentage, ...trendOf(percentage, thenPct) };
      });
    };

    const genderMetrics = metric('Gender', ['Male', 'Female', 'Other'], (e) =>
      e.gender === Gender.FEMALE ? 'Female' : e.gender === Gender.OTHER ? 'Other' : 'Male',
    );

    const ageBands = [
      { key: '18-25 years', min: 18, max: 25 },
      { key: '26-35 years', min: 26, max: 35 },
      { key: '36-45 years', min: 36, max: 45 },
      { key: '46-55 years', min: 46, max: 55 },
      { key: '56+ years', min: 56, max: 200 },
    ];
    const ageMetrics = metric(
      'Age',
      ageBands.map((b) => b.key),
      (e, at) => {
        if (!e.dateOfBirth) return null;
        const dob = new Date(e.dateOfBirth).getTime();
        if (Number.isNaN(dob)) return null;
        const age = Math.floor((at.getTime() - dob) / (365.25 * 86_400_000));
        return ageBands.find((b) => age >= b.min && age <= b.max)?.key ?? null;
      },
    );

    // Education: highest qualification from education[].degree; shares are of
    // employees with a recognised degree recorded.
    const eduBuckets = [
      { key: 'Post Graduate', match: /post\s*grad|master|m\.?tech|m\.?sc|m\.?a|mba|phd|doctor/i },
      { key: 'Graduate', match: /grad|bachelor|b\.?tech|b\.?e|b\.?sc|b\.?a|b\.?com|degree/i },
      { key: 'Diploma', match: /diploma/i },
      { key: 'High School', match: /high\s*school|hsc|ssc|12th|10th|secondary/i },
    ];
    const eduOf = (e: Employee): string | null => {
      const degrees = Array.isArray(e.education)
        ? e.education.map((d) => d?.degree ?? '').filter(Boolean)
        : [];
      return eduBuckets.find((b) => degrees.some((deg) => b.match.test(deg)))?.key ?? null;
    };
    const educationMetrics = metric(
      'Education',
      eduBuckets.map((b) => b.key),
      eduOf,
      (pop) => pop.filter((e) => eduOf(e) != null).length,
    );

    let totalLeadership = 0;
    let femaleLeaders = 0;
    for (const e of employees) {
      if (!DiversityService.isLeadershipLevel(e.designation?.level)) continue;
      totalLeadership += 1;
      if (e.gender === Gender.FEMALE) femaleLeaders += 1;
    }
    const maleLeaders = totalLeadership - femaleLeaders;
    const leadershipMetrics: LeadershipMetricsDto = {
      totalLeadership,
      maleLeaders,
      femaleLeaders,
      malePercentage: totalLeadership ? DiversityService.round1((maleLeaders / totalLeadership) * 100) : 0,
      femalePercentage: totalLeadership ? DiversityService.round1((femaleLeaders / totalLeadership) * 100) : 0,
      targetFemaleLeadership: 30.0,
    };

    const hiringMetrics: HiringMetricsDto = hiringStats(all, now.getUTCFullYear());

    const byDept = new Map<string, { male: number; female: number; other: number }>();
    for (const e of employees) {
      const name = e.department?.name ?? 'No department';
      const d = byDept.get(name) ?? { male: 0, female: 0, other: 0 };
      d[sexOf(e.gender)] += 1;
      byDept.set(name, d);
    }
    const share = (n: number, d: number) => (d ? DiversityService.round1((n / d) * 100) : 0);
    const departmentMetrics = [...byDept.entries()]
      .map(([department, d]) => {
        const totalEmployees = d.male + d.female + d.other;
        return {
          department,
          totalEmployees,
          ...d,
          malePercentage: share(d.male, totalEmployees),
          femalePercentage: share(d.female, totalEmployees),
          otherPercentage: share(d.other, totalEmployees),
        };
      })
      .sort((a, b) => b.totalEmployees - a.totalEmployees);

    return {
      departmentMetrics,
      genderMetrics,
      ageMetrics,
      // Not captured on the employee record: nothing to report.
      disabilityMetrics: [],
      educationMetrics,
      ethnicityMetrics: [],
      leadershipMetrics,
      hiringMetrics,
    };
  }

  // --- POSH -----------------------------------------------------------------

  private async buildPosh(): Promise<PoshBreakdownDto> {
    const members = await this.committeeRepo.find({ order: { role: 'DESC', name: 'ASC' } });
    const icMembers = members.map((m) => ({
      id: m.id,
      employeeId: m.employeeId,
      name: m.name,
      designation: m.designation ?? '',
      role: m.role,
      gender: m.gender ?? '',
      termFrom: m.termFrom,
      termTo: m.termTo,
      tenure: [m.termFrom?.slice(0, 4), m.termTo?.slice(0, 4)].filter(Boolean).join('-'),
    }));

    // Awareness sessions = training schedules on a POSH topic (schedule or
    // program title); attendees are the present attendance marks, else the
    // enrolled count.
    const programs = new Map((await this.programRepo.find({ select: ['id', 'title', 'department'] })).map((p) => [p.id, p]));
    const schedules = (await this.scheduleRepo.find({ order: { startDate: 'DESC' } })).filter((s) =>
      POSH_TOPIC.test(`${s.title ?? ''} ${programs.get(s.programId)?.title ?? ''}`),
    );
    const present = new Map<string, number>();
    if (schedules.length) {
      const marks = await this.attendanceRepo.find({
        where: { scheduleId: In(schedules.map((s) => s.id)) },
        select: ['scheduleId', 'status'],
      });
      for (const a of marks) {
        if ((a.status ?? '').toLowerCase() !== 'present') continue;
        present.set(a.scheduleId, (present.get(a.scheduleId) ?? 0) + 1);
      }
    }
    const trainingData = schedules.map((s) => ({
      id: s.id,
      date: s.startDate,
      topic: s.title,
      attendees: present.get(s.id) ?? Number(s.enrolled ?? 0),
      trainer: s.trainer ?? '',
      department: programs.get(s.programId)?.department ?? '',
    }));

    return { icMembers, trainingData };
  }
}
