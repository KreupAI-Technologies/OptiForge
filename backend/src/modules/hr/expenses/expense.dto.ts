import {
  IsDateString,
  IsIn,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  Min,
} from 'class-validator';

export class ReasonDto {
  @IsString()
  @IsNotEmpty()
  reason!: string;
}

export class OptionalReasonDto {
  @IsOptional()
  @IsString()
  reason?: string;
}

export class PayClaimDto {
  @IsIn(['bank_transfer', 'cheque', 'cash', 'payroll'])
  paymentMethod!: string;

  @IsString()
  @IsNotEmpty()
  paymentReference!: string;

  @IsOptional()
  @IsDateString()
  paidDate?: string;
}

export class DisburseAdvanceDto {
  @IsString()
  @IsNotEmpty()
  paymentReference!: string;

  @IsOptional()
  @IsDateString()
  disbursedDate?: string;
}

export class SettleAdvanceDto {
  @IsNumber()
  @Min(0)
  expensesSubmitted!: number;
}
