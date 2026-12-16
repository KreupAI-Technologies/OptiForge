import { IsBoolean, IsIn, IsNotEmpty, IsOptional, IsString, MaxLength } from 'class-validator';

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

export class SignContractDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  signatoryEmail!: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(20000)
  signatureData!: string;

  @IsOptional()
  @IsBoolean()
  declined?: boolean;
}

export class SignProposalDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  signedBy!: string;
}

export class RenewContractDto {
  @IsString()
  @IsNotEmpty()
  newEndDate!: string;
}

export class ApprovalDecisionDto {
  @IsIn(['approved', 'rejected', 'escalated'])
  status!: 'approved' | 'rejected' | 'escalated';

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  comment?: string;
}

export class ApprovalCommentDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(2000)
  text!: string;
}

export class AddClauseDto {
  @IsString()
  @IsNotEmpty()
  clauseId!: string;
}
