import {
  ArrayMaxSize,
  IsArray,
  IsIn,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
} from 'class-validator';

/** POST hr/succession-plans/talent: HR's potential assessment of one employee. */
export class TalentAssessmentDto {
  @IsUUID()
  employeeId!: string;

  @IsIn(['low', 'medium', 'high'])
  potential!: string;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(20)
  @IsString({ each: true })
  @MaxLength(200, { each: true })
  strengths?: string[];

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(20)
  @IsString({ each: true })
  @MaxLength(200, { each: true })
  developmentAreas?: string[];

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(20)
  @IsString({ each: true })
  @MaxLength(200, { each: true })
  careerAspirations?: string[];

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  notes?: string;
}
