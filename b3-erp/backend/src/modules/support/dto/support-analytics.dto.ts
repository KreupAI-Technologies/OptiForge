import { IsDateString, IsIn, IsOptional, IsString, IsUUID, MaxLength } from 'class-validator';

export class SupportAnalyticsQueryDto {
  @IsOptional()
  @IsDateString()
  from?: string;

  @IsOptional()
  @IsDateString()
  to?: string;

  @IsOptional()
  @IsIn(['day', 'week', 'month'])
  groupBy?: 'day' | 'week' | 'month';

  /** Comma separated. */
  @IsOptional()
  @IsString()
  @MaxLength(100)
  priority?: string;

  /** Comma separated. */
  @IsOptional()
  @IsString()
  @MaxLength(200)
  channel?: string;

  @IsOptional()
  @IsUUID()
  categoryId?: string;

  @IsOptional()
  @IsUUID()
  agentId?: string;
}
