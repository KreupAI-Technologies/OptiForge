import { IsNotEmpty, IsOptional, IsString, MaxLength } from 'class-validator';

export class PayrollRemarksDto {
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  remarks?: string;
}

export class PayrollReasonDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(1000)
  reason: string;
}

export class MarkPayrollPaidDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  paymentRef: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  bankTransactionId?: string;
}
