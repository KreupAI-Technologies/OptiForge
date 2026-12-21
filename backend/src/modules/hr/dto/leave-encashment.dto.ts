import { Type } from 'class-transformer';
import { IsIn, IsNumber, IsOptional, IsString, IsUUID, MaxLength, Min } from 'class-validator';

export class EncashmentRequestDto {
  @IsOptional() @IsUUID() employeeId?: string;
  @IsOptional() @IsUUID() leaveTypeId?: string;
  @IsOptional() @IsString() @MaxLength(20) leaveTypeCode?: string;
  @IsOptional() @Type(() => Number) @IsNumber() @Min(0.5) encashedDays?: number;
  @IsOptional() @IsString() @MaxLength(1000) remarks?: string;
  @IsOptional() @IsIn(['draft', 'pending']) status?: string;
}

export class ProcessEncashmentDto {
  @IsIn(['payroll', 'bank_transfer', 'cheque']) paymentMode: string;
  @IsOptional() @IsString() @MaxLength(100) paymentReference?: string;
  @IsOptional() @IsString() @MaxLength(7) paymentMonth?: string;
}
