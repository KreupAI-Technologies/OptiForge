import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsEmail,
  IsIn,
  IsObject,
  IsOptional,
  IsString,
  MaxLength,
} from 'class-validator';

export const ANALYTICS_KINDS = ['dashboard', 'kpi', 'alerts', 'schedule', 'cost-alerts'];
export const ANALYTICS_FREQUENCIES = ['daily', 'weekly', 'monthly', 'quarterly'];

export class SaveAnalyticsConfigDto {
  @IsIn(ANALYTICS_KINDS) kind!: string;
  @IsString() @MaxLength(200) name!: string;
  @IsOptional() @IsObject() config?: Record<string, unknown>;
  @IsOptional() @IsArray() @ArrayMaxSize(50) @IsEmail({}, { each: true }) recipients?: string[];
  @IsOptional() @IsIn(ANALYTICS_FREQUENCIES) frequency?: string;
  @IsOptional() @IsBoolean() isActive?: boolean;
}

export class ShareAnalyticsDto {
  @IsArray() @ArrayMaxSize(50) @IsEmail({}, { each: true }) recipients!: string[];
  @IsOptional() @IsString() @MaxLength(4000) message?: string;
}
