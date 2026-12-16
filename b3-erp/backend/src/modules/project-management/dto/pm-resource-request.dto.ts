import {
  IsString,
  IsOptional,
  IsNumber,
  IsInt,
  IsIn,
  IsNotEmpty,
  Min,
  Max,
} from 'class-validator';

export const RESOURCE_REQUEST_PRIORITIES = ['low', 'medium', 'high', 'critical'] as const;

export class CreatePmResourceRequestDto {
  /** Ignored: the company comes from the signed-in user. Kept so older clients are not rejected. */
  @IsString()
  @IsOptional()
  companyId?: string;

  @IsString()
  @IsOptional()
  projectId?: string;

  @IsString()
  @IsOptional()
  projectName?: string;

  @IsString()
  @IsOptional()
  resourceType?: string;

  @IsString()
  @IsOptional()
  role?: string;

  @IsString()
  @IsOptional()
  skillsRequired?: string;

  @IsInt()
  @Min(1)
  @IsOptional()
  quantity?: number;

  @IsString()
  @IsOptional()
  startDate?: string;

  @IsString()
  @IsOptional()
  endDate?: string;

  @IsNumber()
  @Min(1)
  @Max(100)
  @IsOptional()
  allocationPercentage?: number;

  @IsString()
  @IsOptional()
  priority?: string;

  @IsString()
  @IsOptional()
  justification?: string;

  /** Ignored on create (a new request is always pending); use approve / reject. */
  @IsString()
  @IsOptional()
  status?: string;

  /** Ignored: the requester is the signed-in user. */
  @IsString()
  @IsOptional()
  requestedBy?: string;
}

export class UpdatePmResourceRequestDto extends CreatePmResourceRequestDto {}

export class ApprovePmResourceRequestDto {
  /** The person assigned to the request. */
  @IsString()
  @IsNotEmpty()
  resourceName: string;

  @IsString()
  @IsOptional()
  resourceId?: string;

  @IsNumber()
  @Min(1)
  @Max(100)
  @IsOptional()
  allocationPercentage?: number;

  @IsNumber()
  @Min(0)
  @IsOptional()
  allocatedHours?: number;
}

export class RejectPmResourceRequestDto {
  @IsString()
  @IsNotEmpty()
  reason: string;
}

export class AcknowledgeConflictDto {
  @IsString()
  @IsNotEmpty()
  allocationId: string;

  @IsString()
  @IsNotEmpty()
  otherAllocationId: string;
}

export const RESOURCE_ALLOCATION_STATUSES = ['active', 'completed', 'cancelled'] as const;

export class PmResourceAllocationDto {
  @IsString()
  @IsOptional()
  resourceId?: string;

  @IsString()
  @IsOptional()
  resourceName?: string;

  @IsString()
  @IsOptional()
  role?: string;

  @IsString()
  @IsOptional()
  projectPhase?: string;

  @IsString()
  @IsOptional()
  projectId?: string;

  @IsString()
  @IsOptional()
  projectName?: string;

  @IsNumber()
  @Min(0)
  @IsOptional()
  allocatedHours?: number;

  @IsString()
  @IsOptional()
  startDate?: string;

  @IsString()
  @IsOptional()
  endDate?: string;

  @IsNumber()
  @Min(0)
  @Max(100)
  @IsOptional()
  allocation?: number;

  @IsNumber()
  @Min(0)
  @IsOptional()
  hourlyRate?: number;

  @IsIn(RESOURCE_ALLOCATION_STATUSES as unknown as string[])
  @IsOptional()
  status?: string;
}
