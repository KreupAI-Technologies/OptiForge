import { IsEnum, IsOptional, IsString, MaxLength } from 'class-validator';
import { NCRStatus } from '../entities/ncr.entity';

export class AssignNCRDto {
  @IsEnum(NCRStatus)
  @IsOptional()
  status?: NCRStatus;

  @IsString()
  @IsOptional()
  @MaxLength(100)
  assignedTo?: string;
}

export class CloseNCRDto {
  @IsString()
  @IsOptional()
  closureNotes?: string;

  @IsString()
  @IsOptional()
  @MaxLength(100)
  closedBy?: string;
}

export class RejectNCRDto {
  @IsString()
  @IsOptional()
  reason?: string;
}
