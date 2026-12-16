import { IsBoolean, IsOptional, IsString, MaxLength } from 'class-validator';

/** Optional actor names for CAPA workflow steps; the signed-in user is used when omitted. */
export class CAPAActorDto {
  @IsString() @IsOptional() @MaxLength(100) initiatedBy?: string;
  @IsString() @IsOptional() @MaxLength(100) approvedBy?: string;
  @IsString() @IsOptional() @MaxLength(100) startedBy?: string;
  @IsString() @IsOptional() @MaxLength(100) implementedBy?: string;
  @IsString() @IsOptional() @MaxLength(100) submittedBy?: string;
  @IsString() @IsOptional() @MaxLength(100) closedBy?: string;
}

export class RejectCAPADto {
  @IsString()
  reason: string;

  @IsString() @IsOptional() @MaxLength(100) rejectedBy?: string;
}

export class VerifyCAPADto {
  @IsString() @IsOptional() @MaxLength(100) verifiedBy?: string;
  @IsBoolean() @IsOptional() isEffective?: boolean;
  @IsString() @IsOptional() results?: string;
}
