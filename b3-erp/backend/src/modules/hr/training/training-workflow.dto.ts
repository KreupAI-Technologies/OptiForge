import {
  IsDateString,
  IsIn,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  Max,
  Min,
} from 'class-validator';

export class EnrolDto {
  @IsString()
  @IsNotEmpty()
  employeeName!: string;

  @IsOptional()
  @IsString()
  employeeId?: string;

  @IsOptional()
  @IsString()
  employeeCode?: string;

  @IsOptional()
  @IsString()
  department?: string;

  @IsOptional()
  @IsString()
  scheduleId?: string;

  @IsOptional()
  @IsString()
  justification?: string;
}

export class DecisionDto {
  @IsOptional()
  @IsString()
  note?: string;
}

export class RejectDto {
  @IsString()
  @IsNotEmpty()
  reason!: string;
}

export class AttendanceDto {
  @IsDateString()
  date!: string;

  @IsIn(['present', 'absent', 'late', 'excused'])
  status!: 'present' | 'absent' | 'late' | 'excused';

  @IsOptional()
  @IsString()
  note?: string;
}

export class CompleteDto {
  @IsNumber()
  @Min(0)
  @Max(100)
  score!: number;

  @IsOptional()
  @IsDateString()
  certificateExpiry?: string;

  @IsOptional()
  @IsString()
  note?: string;
}
