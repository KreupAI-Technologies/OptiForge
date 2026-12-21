import {
  IsBoolean,
  IsDateString,
  IsIn,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
} from 'class-validator';
import { ONBOARDING_STAGES, OnboardingStage } from './joiner.service';

export class StartOnboardingDto {
  @IsString() @IsNotEmpty() employeeId!: string;
  @IsOptional() @IsDateString() expectedJoiningDate?: string;
  @IsOptional() @IsBoolean() offerAccepted?: boolean;
  @IsOptional() @IsString() @MaxLength(2000) notes?: string;
}

export class UpdateItemDto {
  @IsIn(['completed', 'pending', 'skipped']) status!: 'completed' | 'pending' | 'skipped';
  @IsOptional() @IsString() @MaxLength(2000) remarks?: string;
  @IsOptional() @IsString() @MaxLength(500) evidence?: string;
  @IsOptional()
  @IsIn(['clear', 'discrepancy', 'unable_to_verify', 'fit', 'fit_with_conditions', 'unfit'])
  outcome?: string;
}

export class AddItemDto {
  @IsIn(ONBOARDING_STAGES as unknown as string[]) category!: OnboardingStage;
  @IsString() @IsNotEmpty() @MaxLength(200) itemName!: string;
  @IsOptional() @IsString() @MaxLength(1000) description?: string;
  @IsOptional() @IsBoolean() isMandatory?: boolean;
  @IsOptional() @IsDateString() dueDate?: string;
}

export class AddDocumentDto {
  @IsString() @IsNotEmpty() @MaxLength(60) documentType!: string;
  @IsString() @IsNotEmpty() @MaxLength(200) documentName!: string;
  @IsOptional() @IsBoolean() isMandatory?: boolean;
}

export class UpdateDocumentDto {
  @IsIn(['submit', 'verify', 'reject']) action!: 'submit' | 'verify' | 'reject';
  @IsOptional() @IsString() @MaxLength(500) documentUrl?: string;
  @IsOptional() @IsString() @MaxLength(1000) rejectionReason?: string;
}

export class JoinDto {
  @IsOptional() @IsDateString() actualJoiningDate?: string;
}

export class CancelDto {
  @IsString() @IsNotEmpty() @MaxLength(2000) reason!: string;
}
