import { IsDateString, IsIn, IsNotEmpty, IsNumber, IsOptional, IsString, Min } from 'class-validator';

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
