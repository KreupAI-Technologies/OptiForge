import { IsNotEmpty, IsOptional, IsString } from 'class-validator';

export class LeaveReasonDto {
  @IsString()
  @IsNotEmpty()
  reason!: string;
}

export class LeaveRemarksDto {
  @IsOptional()
  @IsString()
  remarks?: string;

  @IsOptional()
  @IsString()
  reason?: string;
}
