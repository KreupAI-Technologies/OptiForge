import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import {
  FinancialYear,
  FinancialPeriod,
  PeriodType,
  PeriodStatus,
} from '../entities/financial-period.entity';
import { CompanySeeder } from '../../../common/seeding';
import { TenantContext } from '../../../common/tenancy/tenant-context';
import { Company } from '../../core/entities/company.entity';

interface FinancialYearSeed {
  yearCode: string;
  yearName: string;
  startDate: Date;
  endDate: Date;
  isCurrent: boolean;
  status: PeriodStatus;
  /** 0-based month the year starts in. */
  startMonth: number;
}

const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

/**
 * The previous, current and next financial year around `now`, starting in
 * `startMonth` (0-based; April, the Indian financial year, by default). Used
 * to be two fixed years (FY2024-25, FY2025-26), so nothing could be posted
 * once the calendar moved past March 2026 (GAP-14).
 */
export function financialYearsAround(now: Date, startMonth = 3): FinancialYearSeed[] {
  const currentStart =
    now.getUTCMonth() >= startMonth ? now.getUTCFullYear() : now.getUTCFullYear() - 1;
  return [currentStart - 1, currentStart, currentStart + 1].map((y) => {
    const crosses = startMonth !== 0;
    const label = crosses ? `${y}-${String((y + 1) % 100).padStart(2, '0')}` : `${y}`;
    return {
      yearCode: `FY${label}`,
      yearName: crosses ? `Financial Year ${y}-${y + 1}` : `Financial Year ${y}`,
      startDate: new Date(Date.UTC(y, startMonth, 1)),
      endDate: new Date(Date.UTC(y + 1, startMonth, 0)),
      isCurrent: y === currentStart,
      status: PeriodStatus.OPEN,
      startMonth,
    };
  });
}

@CompanySeeder('reference', 10)
@Injectable()
export class FinancialPeriodSeederService {
  private readonly logger = new Logger(FinancialPeriodSeederService.name);

  constructor(
    @InjectRepository(FinancialYear)
    private readonly financialYearRepository: Repository<FinancialYear>,
    @InjectRepository(FinancialPeriod)
    private readonly financialPeriodRepository: Repository<FinancialPeriod>,
  ) {}

  /**
   * Keeps the previous, current and next financial year open for the company.
   * Runs at company set-up and on every boot, so a new year appears as the
   * calendar reaches it; existing years and periods are left as they are.
   */
  async seedCompany(): Promise<void> {
    await this.seed();
  }

  /** Month the company's financial year starts in (from its fiscalYearStart; April otherwise). */
  private async startMonth(): Promise<number> {
    const companyId = TenantContext.companyId();
    if (!companyId) {
      return 3;
    }
    const company = await this.financialYearRepository.manager.findOne(Company, {
      where: { id: companyId },
    });
    return company?.fiscalYearStart ? new Date(company.fiscalYearStart).getUTCMonth() : 3;
  }

  /**
   * Seeds the database with default financial years and periods
   * This method is idempotent - it will only create records that don't exist
   */
  async seed(): Promise<{
    yearsCreated: number;
    periodsCreated: number;
    skipped: number;
    errors: number;
  }> {
    this.logger.log('Starting Financial Period seeding process...');

    const result = {
      yearsCreated: 0,
      periodsCreated: 0,
      skipped: 0,
      errors: 0,
    };

    try {
      for (const fyData of financialYearsAround(new Date(), await this.startMonth())) {
        try {
          // Check if financial year already exists
          const existingYear = await this.financialYearRepository.findOne({
            where: { yearCode: fyData.yearCode },
          });

          if (existingYear) {
            this.logger.debug(`Financial year ${fyData.yearCode} already exists. Skipping...`);
            result.skipped++;
            continue;
          }

          // Create financial year
          const financialYear = this.financialYearRepository.create({
            yearCode: fyData.yearCode,
            yearName: fyData.yearName,
            startDate: fyData.startDate,
            endDate: fyData.endDate,
            isCurrent: fyData.isCurrent,
            status: fyData.status,
            description: `Financial year from ${MONTH_NAMES[fyData.startMonth]}`,
            createdBy: 'SYSTEM',
          });

          const savedYear = await this.financialYearRepository.save(financialYear);
          result.yearsCreated++;
          this.logger.debug(`Created financial year: ${fyData.yearCode}`);

          // Create monthly periods for this financial year
          const periodsCreated = await this.createMonthlyPeriods(savedYear, fyData);
          result.periodsCreated += periodsCreated;
        } catch (error) {
          this.logger.error(`Error creating financial year ${fyData.yearCode}: ${error.message}`);
          result.errors++;
        }
      }

      this.logger.log(
        `Financial Period seeding completed. Years Created: ${result.yearsCreated}, Periods Created: ${result.periodsCreated}, Skipped: ${result.skipped}, Errors: ${result.errors}`,
      );
    } catch (error) {
      this.logger.error(`Financial Period seeding failed: ${error.message}`);
      throw error;
    }

    return result;
  }

  /**
   * Creates monthly periods for a financial year
   */
  private async createMonthlyPeriods(
    financialYear: FinancialYear,
    fyData: FinancialYearSeed,
  ): Promise<number> {
    let periodsCreated = 0;
    const currentDate = new Date();
    const startYear = fyData.startDate.getUTCFullYear();

    for (let i = 0; i < 12; i++) {
      const monthIndex = (fyData.startMonth + i) % 12;
      const year = monthIndex >= fyData.startMonth ? startYear : startYear + 1;

      const periodNumber = i + 1; // 1-12
      const periodCode = `${financialYear.yearCode}-P${String(periodNumber).padStart(2, '0')}`;
      const periodName = `${MONTH_NAMES[monthIndex]} ${year}`;

      const startDate = new Date(Date.UTC(year, monthIndex, 1));
      const endDate = new Date(Date.UTC(year, monthIndex + 1, 0)); // Last day of month

      // Determine if this is the current period
      const isCurrent = fyData.isCurrent && currentDate >= startDate && currentDate <= endDate;

      try {
        // Check if period already exists
        const existingPeriod = await this.financialPeriodRepository.findOne({
          where: { periodCode },
        });

        if (existingPeriod) {
          this.logger.debug(`Period ${periodCode} already exists. Skipping...`);
          continue;
        }

        const period = this.financialPeriodRepository.create({
          financialYearId: financialYear.id,
          periodCode,
          periodName,
          periodType: PeriodType.MONTH,
          periodNumber,
          startDate,
          endDate,
          status: PeriodStatus.OPEN,
          isCurrent,
          description: `Monthly accounting period for ${periodName}`,
          createdBy: 'SYSTEM',
        });

        await this.financialPeriodRepository.save(period);
        periodsCreated++;
        this.logger.debug(`Created period: ${periodCode} - ${periodName}`);
      } catch (error) {
        this.logger.error(`Error creating period ${periodCode}: ${error.message}`);
      }
    }

    return periodsCreated;
  }

  /**
   * Gets statistics about the seeded financial periods
   */
  async getStats(): Promise<{
    totalYears: number;
    totalPeriods: number;
    currentYear: string | null;
    currentPeriod: string | null;
  }> {
    const totalYears = await this.financialYearRepository.count();
    const totalPeriods = await this.financialPeriodRepository.count();

    const currentYear = await this.financialYearRepository.findOne({
      where: { isCurrent: true },
    });

    const currentPeriod = await this.financialPeriodRepository.findOne({
      where: { isCurrent: true },
    });

    return {
      totalYears,
      totalPeriods,
      currentYear: currentYear?.yearCode || null,
      currentPeriod: currentPeriod?.periodCode || null,
    };
  }
}
