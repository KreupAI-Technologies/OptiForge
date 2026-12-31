import {
  IsDateString,
  IsIn,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  Min,
} from 'class-validator';

export class AllocateAssetDto {
  @IsString()
  @IsNotEmpty()
  employeeName!: string;

  @IsOptional()
  @IsString()
  employeeCode?: string;

  @IsOptional()
  @IsString()
  department?: string;

  @IsOptional()
  @IsString()
  designation?: string;

  @IsOptional()
  @IsString()
  location?: string;

  @IsOptional()
  @IsDateString()
  expectedReturnDate?: string;

  @IsOptional()
  @IsString()
  remarks?: string;
}

export class ReturnAssetDto {
  @IsIn(['good', 'fair', 'damaged'])
  condition!: 'good' | 'fair' | 'damaged';

  @IsOptional()
  @IsString()
  returnReason?: string;

  @IsOptional()
  @IsString()
  remarks?: string;

  @IsOptional()
  @IsString()
  accessories?: string;

  @IsOptional()
  @IsNumber()
  @Min(0)
  damageCharges?: number;
}

export class AssetNoteDto {
  @IsOptional()
  @IsString()
  remarks?: string;
}

export class RetireAssetDto {
  @IsString()
  @IsNotEmpty()
  reason!: string;
}

export class CreateAssetRequestDto {
  @IsString()
  @IsNotEmpty()
  requester!: string;

  @IsOptional()
  @IsString()
  employeeCode?: string;

  @IsOptional()
  @IsString()
  department?: string;

  @IsOptional()
  @IsString()
  designation?: string;

  @IsString()
  @IsNotEmpty()
  assetCategory!: string;

  @IsOptional()
  @IsString()
  assetName?: string;

  @IsOptional()
  @IsNumber()
  @Min(1)
  quantity?: number;

  @IsOptional()
  @IsIn(['low', 'medium', 'high', 'urgent'])
  priority?: string;

  @IsString()
  @IsNotEmpty()
  purpose!: string;
}

export class RequestDecisionDto {
  @IsOptional()
  @IsString()
  remarks?: string;
}

export class RejectRequestDto {
  @IsString()
  @IsNotEmpty()
  reason!: string;
}

export class FulfilRequestDto {
  @IsString()
  @IsNotEmpty()
  assetItemId!: string;

  @IsOptional()
  @IsDateString()
  expectedReturnDate?: string;

  /** The day it was handed over, when that was not today. */
  @IsOptional()
  @IsDateString()
  fulfilledDate?: string;

  @IsOptional()
  @IsString()
  notes?: string;
}
