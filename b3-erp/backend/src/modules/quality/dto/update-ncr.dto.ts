import { OmitType, PartialType } from '@nestjs/mapped-types';
import { CreateNCRDto } from './create-ncr.dto';
import { IsEnum, IsOptional, IsString, IsDateString } from 'class-validator';
import { NCRStatus } from '../entities/ncr.entity';

/** The inspection link is set when the NCR is raised and never moved. */
export class UpdateNCRDto extends PartialType(OmitType(CreateNCRDto, ['inspectionId'] as const)) {
    @IsEnum(NCRStatus)
    @IsOptional()
    status?: NCRStatus;

    @IsString()
    @IsOptional()
    resolution?: string;

    @IsString()
    @IsOptional()
    containmentAction?: string;

    @IsString()
    @IsOptional()
    rootCause?: string;

    @IsString()
    @IsOptional()
    correctiveAction?: string;

    @IsString()
    @IsOptional()
    preventiveAction?: string;

    @IsDateString()
    @IsOptional()
    closedDate?: string;

    @IsString()
    @IsOptional()
    closedBy?: string;
}
