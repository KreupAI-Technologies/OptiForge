import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsEmail,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { REPORT_FORMATS, REPORT_FREQUENCIES } from '../entities/report-schedule.entity';

export const REPORT_TEMPLATE_KEYS = [
  'sla',
  'revenue',
  'engineers',
  'contracts',
  'satisfaction',
  'trends',
  'billing',
  'warranty',
  'installations',
] as const;
export type ReportTemplateKey = (typeof REPORT_TEMPLATE_KEYS)[number];

export class CreateReportScheduleDto {
  @IsString()
  @MaxLength(200)
  name: string;

  @IsIn(REPORT_TEMPLATE_KEYS as unknown as string[])
  template: ReportTemplateKey;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  description?: string;

  @IsOptional()
  @IsIn(REPORT_FREQUENCIES as unknown as string[])
  frequency?: (typeof REPORT_FREQUENCIES)[number];

  @IsOptional()
  @IsIn(REPORT_FORMATS as unknown as string[])
  format?: string;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(730)
  periodDays?: number;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(50)
  @IsEmail({}, { each: true })
  recipients?: string[];

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

export class UpdateReportScheduleDto {
  @IsOptional()
  @IsString()
  @MaxLength(200)
  name?: string;

  @IsOptional()
  @IsIn(REPORT_TEMPLATE_KEYS as unknown as string[])
  template?: ReportTemplateKey;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  description?: string;

  @IsOptional()
  @IsIn(REPORT_FREQUENCIES as unknown as string[])
  frequency?: (typeof REPORT_FREQUENCIES)[number];

  @IsOptional()
  @IsIn(REPORT_FORMATS as unknown as string[])
  format?: string;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(730)
  periodDays?: number;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(50)
  @IsEmail({}, { each: true })
  recipients?: string[];

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}
