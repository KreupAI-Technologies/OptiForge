import { BadRequestException, Controller, Get, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { DataSource, In, MoreThanOrEqual, Not } from 'typeorm';
import { Employee, EmployeeStatus } from '../entities/employee.entity';
import { LeaveApplication } from '../entities/leave-application.entity';
import { LeaveBalance } from '../entities/leave-balance.entity';
import { LeaveEncashment } from '../entities/leave-encashment.entity';
import { AnalyticsApplication, fyRange, fyStartOf, leaveAnalytics } from '../leave/leave-analytics';

const iso = (d: unknown) => (d ? new Date(d as any).toISOString().slice(0, 10) : null);

/** Leave analytics of a financial year from applications, balances and encashments (tenant-filtered). */
@ApiTags('HR - Leave Analytics')
@Controller('hr/leave-analytics')
export class LeaveAnalyticsController {
  constructor(private readonly dataSource: DataSource) {}

  @Get()
  @ApiOperation({
    summary:
      'Leave KPIs, trends, balance health and Bradford scores for a financial year (fy=2026 = Apr 2026 to Mar 2027)',
  })
  async get(@Query('fy') fy?: string) {
    const fyStart = fy ? Number(String(fy).slice(0, 4)) : fyStartOf(new Date());
    if (!Number.isInteger(fyStart) || fyStart < 2000 || fyStart > 2100)
      throw new BadRequestException('fy must be a year like 2026');
    const earliest = fyRange(fyStart - 2).from;
    const rows = await this.dataSource.getRepository(LeaveApplication).find({
      where: { fromDate: MoreThanOrEqual(new Date(earliest)) },
      relations: { employee: { department: true }, leaveType: true },
    });
    const apps: AnalyticsApplication[] = rows.map((a) => ({
      employeeId: a.employeeId,
      employeeName:
        a.employee?.fullName ||
        [a.employee?.firstName, a.employee?.lastName].filter(Boolean).join(' ') ||
        a.employee?.employeeCode ||
        '',
      department: a.employee?.department?.name ?? null,
      leaveType: a.leaveType?.name ?? '',
      fromDate: iso(a.fromDate)!,
      toDate: iso(a.toDate)!,
      totalDays: Number(a.totalDays ?? 0),
      status: a.status,
      applicationDate: iso(a.applicationDate ?? (a as any).createdAt),
      decidedAt: iso(a.finalApprovalDate ?? a.rejectedDate),
    }));
    const [balances, encashments, headcount] = await Promise.all([
      this.dataSource.getRepository(LeaveBalance).find({ where: { year: fyStart } }),
      this.dataSource
        .getRepository(LeaveEncashment)
        .find({ where: { financialYear: fyRange(fyStart).label } }),
      this.dataSource.getRepository(Employee).count({
        where: {
          status: Not(
            In([EmployeeStatus.TERMINATED, EmployeeStatus.RESIGNED, EmployeeStatus.RETIRED]),
          ),
        },
      }),
    ]);
    return leaveAnalytics({
      fyStart,
      today: new Date().toISOString().slice(0, 10),
      headcount,
      applications: apps,
      previousYears: [
        { fyStart: fyStart - 1, applications: apps },
        { fyStart: fyStart - 2, applications: apps },
      ],
      balances: balances.map((b) => ({
        employeeId: b.employeeId,
        entitlement:
          Number(b.openingBalance ?? 0) +
          Number(b.allocated ?? 0) +
          Number(b.earned ?? 0) +
          Number(b.carriedForward ?? 0),
        used: Number(b.used ?? 0),
        available: Number(b.available ?? 0),
      })),
      encashments: encashments.map((e) => ({
        status: e.status,
        encashedDays: Number(e.encashedDays ?? 0),
        grossAmount: Number(e.grossAmount ?? 0),
      })),
    });
  }
}
