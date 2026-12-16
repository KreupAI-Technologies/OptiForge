import { IsBoolean, IsNotEmpty, IsOptional, IsString, MaxLength } from 'class-validator';

export class QuoteApproveDto {
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  notes?: string;
}

export class QuoteReasonDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(2000)
  notes!: string;
}

export class QuoteCustomerResponseDto {
  @IsBoolean()
  accepted!: boolean;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  feedback?: string;
}

export class QuoteNewVersionDto {
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  changeDescription?: string;
}
