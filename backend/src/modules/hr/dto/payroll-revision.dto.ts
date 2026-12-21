import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsDateString,
  IsIn,
  IsNotEmpty,
  IsNumber,
  IsObject,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

export const REVISION_TYPES = ['annual', 'performance', 'promotion', 'market', 'correction'];

export class ProposeRevisionDto {
  @IsString() @IsNotEmpty() employeeId: string;
  @IsIn(REVISION_TYPES) revisionType: string;
  @IsDateString() effectiveDate: string;
  /** Either a percentage increase or the new monthly gross. */
  @IsOptional() @Type(() => Number) @IsNumber() @Min(-50) @Max(200) incrementPercent?: number;
  @IsOptional() @Type(() => Number) @IsNumber() @Min(1) revisedGross?: number;
  @IsOptional() @IsString() @MaxLength(100) newDesignation?: string;
  @IsString() @IsNotEmpty() @MaxLength(1000) reason: string;
}

export class BulkIncrementDto {
  @IsArray() @ArrayMinSize(1) @ArrayMaxSize(500) @IsString({ each: true }) employeeIds: string[];
  @Type(() => Number) @IsNumber() @Min(0.1) @Max(100) incrementPercent: number;
  @IsDateString() effectiveDate: string;
  @IsString() @IsNotEmpty() @MaxLength(1000) reason: string;
  @IsOptional() @IsIn(REVISION_TYPES) revisionType?: string;
}

export class RevisionReasonDto {
  @IsString() @IsNotEmpty() @MaxLength(500) reason: string;
}

export const TAX_SECTIONS = ['80C', '80D', '80E', '80G', '24B', '80CCD1B', 'HRA', 'OTHER'];

export class SaveDeclarationDto {
  @IsString() @IsNotEmpty() employeeId: string;
  @IsString() @IsNotEmpty() financialYear: string;
  @IsIn(['old', 'new']) regime: string;
  /** Declared amount per section (keys from TAX_SECTIONS). */
  @IsObject() declared: Record<string, number>;
  @IsOptional() @Type(() => Number) @IsNumber() @Min(0) rentPaid?: number;
  @IsOptional() @IsString() @MaxLength(10) landlordPan?: string;
}

export class ProofDto {
  @IsIn(TAX_SECTIONS) section: string;
  @IsString() @IsNotEmpty() @MaxLength(200) reference: string;
  @Type(() => Number) @IsNumber() @Min(0) amount: number;
}

export class VerifyDeclarationDto {
  /** Amount accepted per section after checking proofs. */
  @IsObject() verified: Record<string, number>;
  @IsOptional() @IsString() @MaxLength(1000) note?: string;
}
