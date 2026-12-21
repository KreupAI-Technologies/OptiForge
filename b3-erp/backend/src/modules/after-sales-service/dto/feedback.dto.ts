import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsDateString,
  IsEmail,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';
import { COMPLAINT_PRIORITIES } from '../services/service-feedback.service';

class CustomerRefDto {
  @IsOptional()
  @IsString()
  customerId?: string;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  customerName?: string;

  @IsOptional()
  @IsEmail()
  email?: string;

  @IsOptional()
  @IsString()
  @MaxLength(50)
  phone?: string;
}

export class CreateComplaintDto extends CustomerRefDto {
  @IsString()
  @MinLength(3)
  @MaxLength(200)
  subject!: string;

  @IsOptional()
  @IsString()
  @MaxLength(5000)
  description?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  category?: string;

  @IsOptional()
  @IsIn(COMPLAINT_PRIORITIES as unknown as string[])
  priority?: string;

  @IsOptional()
  @IsString()
  serviceRequestId?: string;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  assignedTo?: string;
}

export class AssignComplaintDto {
  @IsString()
  @MinLength(2)
  @MaxLength(200)
  assignedTo!: string;
}

export class ComplaintNoteDto {
  @IsString()
  @MinLength(3)
  @MaxLength(5000)
  text!: string;
}

export class OptionalNoteDto {
  @IsOptional()
  @IsString()
  @MaxLength(5000)
  text?: string;
}

export class CreateRatingDto extends CustomerRefDto {
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(5)
  score!: number;

  @IsOptional()
  @IsString()
  @MaxLength(5000)
  comment?: string;

  @IsOptional()
  @IsString()
  serviceRequestId?: string;

  @IsOptional()
  @IsString()
  @MaxLength(30)
  serviceType?: string;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  technician?: string;
}

export class CreateNpsDto extends CustomerRefDto {
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(10)
  score!: number;

  @IsOptional()
  @IsString()
  @MaxLength(5000)
  comment?: string;

  @IsOptional()
  @IsString()
  @MaxLength(30)
  serviceType?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  region?: string;
}

export class CreateSurveyDto {
  @IsString()
  @MinLength(3)
  @MaxLength(200)
  title!: string;

  @IsOptional()
  @IsString()
  @MaxLength(5000)
  description?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  category?: string;

  @IsOptional()
  @IsIn(['customer', 'installation', 'service', 'technician'])
  audience?: string;

  @IsArray()
  @ArrayMaxSize(50)
  @IsString({ each: true })
  questions!: string[];

  @IsOptional()
  @IsDateString()
  startDate?: string;

  @IsOptional()
  @IsDateString()
  endDate?: string;
}

export class UpdateSurveyDto {
  @IsOptional()
  @IsString()
  @MinLength(3)
  @MaxLength(200)
  title?: string;

  @IsOptional()
  @IsString()
  @MaxLength(5000)
  description?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  category?: string;

  @IsOptional()
  @IsIn(['customer', 'installation', 'service', 'technician'])
  audience?: string;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(50)
  @IsString({ each: true })
  questions?: string[];

  @IsOptional()
  @IsDateString()
  startDate?: string;

  @IsOptional()
  @IsDateString()
  endDate?: string;
}

export class SurveyResponseDto extends CustomerRefDto {
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(5)
  score!: number;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(50)
  @IsString({ each: true })
  answers?: string[];

  @IsOptional()
  @IsString()
  @MaxLength(5000)
  comment?: string;
}
