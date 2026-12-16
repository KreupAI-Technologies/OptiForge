import {
  IsBoolean,
  IsDateString,
  IsEmail,
  IsIn,
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
} from 'class-validator';
import { SR_CHANNELS, SR_PRIORITIES, SR_TYPES } from '../entities/service-request-record.entity';

/** Editable details of an open request. Status moves only through the action endpoints. */
export class UpdateServiceRequestDto {
  @IsOptional()
  @IsString()
  @MinLength(3)
  @MaxLength(200)
  subject?: string;

  @IsOptional()
  @IsString()
  @MaxLength(8000)
  description?: string;

  @IsOptional()
  @IsIn(SR_PRIORITIES as unknown as string[])
  priority?: (typeof SR_PRIORITIES)[number];

  @IsOptional()
  @IsIn(SR_TYPES as unknown as string[])
  serviceType?: string;

  @IsOptional()
  @IsIn(SR_CHANNELS as unknown as string[])
  channel?: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  contactPerson?: string;

  @IsOptional()
  @IsString()
  @MaxLength(40)
  contactPhone?: string;

  @IsOptional()
  @IsEmail()
  contactEmail?: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  serviceAddress?: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  issueCategory?: string;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  productName?: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  serialNumber?: string;

  @IsOptional()
  @IsDateString()
  scheduledDate?: string;

  @IsOptional()
  @IsString()
  @MaxLength(4000)
  diagnosisNotes?: string;

  @IsOptional()
  @IsBoolean()
  billable?: boolean;
}
