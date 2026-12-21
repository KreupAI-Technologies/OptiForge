import { BadRequestException, Controller, Get, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { DataSource, In } from 'typeorm';
import { PerformanceReview } from '../entities/performance-review.entity';
import { PerformanceImprovementPlan } from '../entities/performance-improvement-plan.entity';
import { Employee } from '../entities/employee.entity';
import { performanceAnalytics } from '../performance/performance-analytics';

const day = (d: unknown) => (d ? new Date(d as any).toISOString().slice(0, 10) : null);
const score = (r: PerformanceReview) => {
  for (const v of [r.calibratedRating, r.finalRating, r.managerRating]) {
    const n = Number(v);
    if (v !== null && v !== undefined && Number.isFinite(n) && n > 0) return n;
  }
  return null;
};

/** Performance analytics of a calendar year from reviews and PIPs (tenant-filtered). */
@ApiTags('HR - Performance Analytics')
@Controller('hr/performance-analytics')
export class PerformanceAnalyticsController {
  constructor(private readonly dataSource: DataSource) {}

  @Get()
  @ApiOperation({
    summary:
      'Review KPIs, monthly trend, rating distribution, department comparison (YoY) and competencies',
  })
  async get(@Query('year') year?: string, @Query('department') department?: string) {
    const y = year ? Number(year) : new Date().getFullYear();
    if (!Number.isInteger(y) || y < 2000 || y > 2100)
      throw new BadRequestException('year must be like 2026');
    const reviews = await this.dataSource
      .getRepository(PerformanceReview)
      .find({ relations: { employee: { department: true } } });
    const pips = await this.dataSource.getRepository(PerformanceImprovementPlan).find();
    const pipEmployees = pips.length
      ? await this.dataSource.getRepository(Employee).find({
          where: { id: In([...new Set(pips.map((p) => p.employeeId))]) },
          relations: { department: true },
        })
      : [];
    const deptOf = new Map(pipEmployees.map((e) => [e.id, e.department?.name ?? null]));
    return performanceAnalytics(
      reviews.map((r) => ({
        department: r.department || r.employee?.department?.name || null,
        status: r.status,
        score: score(r),
        overallRating: r.overallRating ?? null,
        at: day(r.completedDate ?? r.reviewDate ?? r.reviewPeriodTo),
        isPromotionRecommended: r.isPromotionRecommended,
        competencies: r.competencies,
      })),
      pips.map((p) => ({ department: deptOf.get(p.employeeId) ?? null, status: p.status })),
      y,
      department || null,
    );
  }
}
