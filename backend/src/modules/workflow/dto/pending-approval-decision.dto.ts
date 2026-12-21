import { IsIn, IsOptional, IsString, MaxLength } from 'class-validator';

export class PendingApprovalDecisionDto {
  @IsIn(['approve', 'reject'])
  decision: 'approve' | 'reject';

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  comments?: string;
}
