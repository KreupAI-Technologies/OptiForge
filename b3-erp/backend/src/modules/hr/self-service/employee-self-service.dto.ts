import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsDateString,
  IsEmail,
  IsIn,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  MaxLength,
  MinLength,
} from 'class-validator';
import { LeavePeriod } from '../entities/leave-application.entity';

/** Contact details an employee may change on their own record. */
export class UpdateMyContactDto {
  @IsOptional()
  @IsEmail()
  @MaxLength(100)
  personalEmail?: string;

  @IsOptional()
  @IsString()
  @MaxLength(20)
  mobileNumber?: string;

  @IsOptional()
  @IsString()
  @MaxLength(20)
  alternateNumber?: string;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  currentAddress?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  emergencyContactName?: string;

  @IsOptional()
  @IsString()
  @MaxLength(50)
  emergencyContactRelation?: string;

  @IsOptional()
  @IsString()
  @MaxLength(20)
  emergencyContactPhone?: string;
}

export class ApplyMyLeaveDto {
  @IsString()
  leaveTypeId: string;

  @IsDateString()
  fromDate: string;

  @IsDateString()
  toDate: string;

  @IsOptional()
  @IsIn(Object.values(LeavePeriod))
  fromDatePeriod?: LeavePeriod;

  @IsOptional()
  @IsIn(Object.values(LeavePeriod))
  toDatePeriod?: LeavePeriod;

  @IsString()
  @MinLength(3)
  @MaxLength(2000)
  reason: string;

  @IsOptional()
  @IsString()
  @MaxLength(20)
  contactPhone?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  handoverTo?: string;

  /** Supporting documents: attachments uploaded as hr-leave-document on the caller's own employee id. */
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(5)
  @IsUUID('all', { each: true })
  attachmentIds?: string[];

  /** false keeps it as a draft; default submits it for approval. */
  @IsOptional()
  @IsBoolean()
  submit?: boolean;
}

export class MyNoteDto {
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  reason?: string;
}

export const MY_DOCUMENT_CATEGORIES = [
  'personal',
  'identity',
  'education',
  'employment',
  'tax',
  'medical',
  'other',
] as const;

export class AddMyDocumentDto {
  @IsString()
  @MinLength(2)
  @MaxLength(200)
  title: string;

  @IsIn(MY_DOCUMENT_CATEGORIES as unknown as string[])
  docCategory: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  documentType?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  documentNumber?: string;

  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  expiryDate?: string;

  @IsUUID()
  attachmentId: string;
}

export const MY_CERTIFICATE_TYPES = [
  'employment',
  'experience',
  'salary',
  'address',
  'noc',
] as const;

export class MyCertificateRequestDto {
  @IsIn(MY_CERTIFICATE_TYPES as unknown as string[])
  recordType: string;

  @IsString()
  @MinLength(3)
  @MaxLength(1000)
  purpose: string;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  addressedTo?: string;

  @IsOptional()
  @IsIn(['email', 'print', 'both'])
  deliveryMode?: string;

  @IsOptional()
  @IsBoolean()
  includeBreakup?: boolean;
}

export class MyEnrolDto {
  @IsOptional()
  @IsString()
  scheduleId?: string;
}

/** A grievance an employee raises about their own work situation. */
export class MyGrievanceDto {
  @IsIn([
    'workplace',
    'compensation',
    'harassment',
    'discrimination',
    'manager',
    'policy',
    'safety',
    'other',
  ])
  category!: string;

  @IsString()
  @MinLength(10)
  @MaxLength(4000)
  description!: string;

  @IsIn(['critical', 'high', 'medium', 'low'])
  priority!: string;

  /** Hidden from everyone but the HR officers handling it. */
  @IsOptional()
  @IsBoolean()
  isAnonymous?: boolean;
}

/** A sexual-harassment complaint to the Internal Committee (POSH Act, s.9). */
export class MyPoshComplaintDto {
  @IsString()
  @MinLength(3)
  @MaxLength(200)
  subject!: string;

  @IsString()
  @MinLength(10)
  @MaxLength(8000)
  description!: string;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  respondentName?: string;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  respondentDepartment?: string;

  @IsOptional()
  @IsDateString()
  incidentDate?: string;
}
