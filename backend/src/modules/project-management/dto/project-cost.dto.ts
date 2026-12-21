import { Type } from 'class-transformer';
import { IsIn, IsNumber, IsOptional, IsString, MaxLength, Min } from 'class-validator';

export class CostEntryDto {
  @IsString() @MaxLength(80) category!: string;
  @IsOptional() @IsString() @MaxLength(400) description?: string;
  @Type(() => Number) @IsNumber() @Min(0) amount!: number;
  @IsOptional() @IsString() @MaxLength(20) date?: string;
  @IsOptional() @IsString() @MaxLength(120) vendor?: string;
  @IsOptional() @IsString() @MaxLength(60) invoiceNumber?: string;
  @IsOptional() @IsString() @MaxLength(2000) notes?: string;
}

export class CostApprovalRequestDto {
  @IsString() @MaxLength(120) approver!: string;
  @IsOptional() @IsString() @MaxLength(2000) comments?: string;
}

export class CostApprovalDecisionDto {
  @IsIn(['approved', 'rejected']) decision!: 'approved' | 'rejected';
  @IsOptional() @IsString() @MaxLength(2000) comments?: string;
}
