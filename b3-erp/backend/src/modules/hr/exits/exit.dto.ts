import { Type } from 'class-transformer';
import {
  IsBoolean,
  IsDateString,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import {
  EXIT_DEPARTMENTS,
  EXIT_DOCUMENT_TYPES,
  ExitDepartment,
  ExitDocumentType,
} from './exit.service';

export const RESIGNATION_REASONS = [
  'better_opportunity',
  'personal',
  'relocation',
  'health',
  'higher_studies',
  'compensation',
  'work_environment',
  'retirement',
  'other',
];

export class SubmitResignationDto {
  @IsString() @IsNotEmpty() employeeId!: string;
  @IsOptional() @IsDateString() resignationDate?: string;
  @IsOptional() @IsDateString() requestedLastDay?: string;
  @IsOptional() @Type(() => Number) @IsInt() @Min(0) @Max(180) noticePeriodDays?: number;
  @IsIn(RESIGNATION_REASONS) resignationReason!: string;
  @IsOptional() @IsString() @MaxLength(4000) reasonDetails?: string;
  @IsOptional() @IsString() @MaxLength(500) resignationLetterUrl?: string;
}

export class AcceptResignationDto {
  @IsOptional() @IsDateString() approvedLastDay?: string;
  @IsOptional() @IsString() @MaxLength(2000) comments?: string;
}

export class CommentsDto {
  @IsString() @IsNotEmpty() @MaxLength(2000) comments!: string;
}

export class OptionalReasonDto {
  @IsOptional() @IsString() @MaxLength(2000) reason?: string;
}

export class EarlyReleaseDto {
  @IsDateString() earlyReleaseDate!: string;
  @IsString() @IsNotEmpty() @MaxLength(2000) reason!: string;
}

export class EarlyReleaseDecisionDto {
  @IsBoolean() approve!: boolean;
}

export class ClearanceItemDto {
  @IsIn(EXIT_DEPARTMENTS as unknown as string[]) department!: ExitDepartment;
  @IsString() @IsNotEmpty() @MaxLength(200) itemName!: string;
  @IsOptional() @IsString() @MaxLength(1000) description?: string;
  @IsOptional() @IsBoolean() isMandatory?: boolean;
}

export class ClearanceItemStatusDto {
  @IsIn(['pending', 'completed', 'not_applicable']) status!:
    | 'pending'
    | 'completed'
    | 'not_applicable';
  @IsOptional() @IsString() @MaxLength(1000) remarks?: string;
}

export class AssetReturnDto {
  @IsIn(['laptop', 'mobile', 'id_card', 'access_card', 'keys', 'vehicle', 'other'])
  assetType!: string;
  @IsString() @IsNotEmpty() @MaxLength(200) assetName!: string;
  @IsOptional() @IsString() @MaxLength(100) assetTag?: string;
  @IsOptional() @IsString() @MaxLength(100) serialNumber?: string;
}

export class AssetReturnStatusDto {
  @IsIn(['returned', 'damaged', 'not_returned']) status!: 'returned' | 'damaged' | 'not_returned';
  @IsOptional() @IsString() @MaxLength(100) condition?: string;
  @IsOptional() @Type(() => Number) @IsNumber() @Min(0) recoveryAmount?: number;
  @IsOptional() @IsString() @MaxLength(1000) remarks?: string;
}

export class SignOffDto {
  @IsIn(EXIT_DEPARTMENTS as unknown as string[]) department!: ExitDepartment;
  @IsOptional() @IsString() @MaxLength(1000) remarks?: string;
}

export class ScheduleExitInterviewDto {
  @IsDateString() scheduledDate!: string;
  @IsOptional() @IsString() @MaxLength(120) interviewerName?: string;
}

const rating = () => [Type(() => Number), IsOptional(), IsInt(), Min(1), Max(5)];
function Rating(): PropertyDecorator {
  return (target, key) => rating().forEach((d) => d(target, key));
}

export class ExitInterviewResponseDto {
  @IsOptional() @IsString() @MaxLength(2000) reasonForLeaving?: string;
  @Rating() jobSatisfaction?: number;
  @Rating() managementRating?: number;
  @Rating() workEnvironment?: number;
  @Rating() careerGrowth?: number;
  @Rating() compensation?: number;
  @Rating() workLifeBalance?: number;
  @Rating() overallExperience?: number;
  @IsOptional() @IsString() @MaxLength(2000) likedMost?: string;
  @IsOptional() @IsString() @MaxLength(2000) likedLeast?: string;
  @IsOptional() @IsString() @MaxLength(2000) suggestions?: string;
  @IsOptional() @IsBoolean() wouldRecommend?: boolean;
  @IsOptional() @IsBoolean() wouldRejoin?: boolean;
  @IsOptional() @IsString() @MaxLength(200) newEmployer?: string;
  @IsOptional() @IsString() @MaxLength(200) newRole?: string;
  @IsOptional() @IsString() @MaxLength(4000) detailedFeedback?: string;
  @IsOptional() @IsString() @MaxLength(4000) confidentialNotes?: string;
}

export class CloseExitInterviewDto {
  @IsIn(['no_show', 'cancelled']) status!: 'no_show' | 'cancelled';
}

export class SettlementDto {
  @IsOptional() @Type(() => Number) @IsInt() @Min(0) @Max(31) salaryDays?: number;
  @IsOptional() @Type(() => Number) @IsNumber() @Min(0) @Max(365) leaveEncashDays?: number;
  @IsOptional() @Type(() => Number) @IsNumber() @Min(0) bonus?: number;
  @IsOptional() @Type(() => Number) @IsNumber() @Min(0) otherEarnings?: number;
  @IsOptional() @Type(() => Number) @IsNumber() @Min(0) loanRecovery?: number;
  @IsOptional() @Type(() => Number) @IsNumber() @Min(0) advanceRecovery?: number;
  @IsOptional() @Type(() => Number) @IsNumber() @Min(0) taxDeduction?: number;
  @IsOptional() @Type(() => Number) @IsNumber() @Min(0) otherDeductions?: number;
  @IsOptional() @IsBoolean() waiveNoticeRecovery?: boolean;
  @IsOptional() @IsString() @MaxLength(2000) remarks?: string;
}

export class PaySettlementDto {
  @IsOptional() @IsDateString() paymentDate?: string;
  @IsIn(['bank_transfer', 'cheque', 'cash']) paymentMode!: string;
  @IsString() @IsNotEmpty() @MaxLength(120) paymentReference!: string;
}

export class GenerateDocumentDto {
  @IsIn(Object.keys(EXIT_DOCUMENT_TYPES)) documentType!: ExitDocumentType;
}

export class DeliverDocumentDto {
  @IsIn(['email', 'courier', 'hand_delivery']) deliveryMode!: string;
  @IsOptional() @IsString() @MaxLength(120) trackingNumber?: string;
  @IsOptional() @IsString() @MaxLength(500) deliveryAddress?: string;
}
