import { IsDateString, IsIn, IsOptional, IsString, MaxLength } from 'class-validator';

export const REPORT_TYPES = ['sales', 'product', 'customer', 'salesperson', 'region'] as const;
export type ReportType = (typeof REPORT_TYPES)[number];

export class GenerateSalesReportDto {
  /** sales: one row per order; product, customer, salesperson, region: totals per each. */
  @IsIn(REPORT_TYPES as unknown as string[])
  type: ReportType;

  @IsDateString()
  fromDate: string;

  @IsDateString()
  toDate: string;

  @IsOptional()
  @IsString()
  @MaxLength(150)
  name?: string;
}
