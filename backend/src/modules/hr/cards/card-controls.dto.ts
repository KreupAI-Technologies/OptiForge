import { IsNotEmpty, IsNumber, IsOptional, IsString, Matches, Min } from 'class-validator';

export class CardReasonDto {
  @IsString()
  @IsNotEmpty()
  reason!: string;
}

export class CardNoteDto {
  @IsOptional()
  @IsString()
  note?: string;
}

export class ReceiptDto {
  @IsString()
  @IsNotEmpty()
  receiptUrl!: string;

  @IsOptional()
  @IsString()
  fileName?: string;
}

export class ReconcileDto {
  @IsString()
  @IsNotEmpty()
  cardNumber!: string;

  @Matches(/^\d{4}-(0[1-9]|1[0-2])$/, { message: 'period must be YYYY-MM' })
  period!: string;

  @IsNumber()
  @Min(0)
  statementAmount!: number;

  @IsOptional()
  @IsString()
  notes?: string;
}
