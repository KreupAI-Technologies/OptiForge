import { IsString, IsEnum, IsOptional, IsDateString, IsArray, IsUUID } from 'class-validator';
import { NCRSeverity, NCRStatus } from '../entities/ncr.entity';

export class CreateNCRDto {
    @IsString()
    title: string;

    @IsString()
    source: string;

    @IsEnum(NCRSeverity)
    severity: NCRSeverity;

    @IsString()
    description: string;

    @IsString()
    reportedBy: string;

    @IsDateString()
    @IsOptional()
    reportedDate?: string;

    @IsString()
    @IsOptional()
    assignedTo?: string;

    /** Raised for this quality inspection; an inspection has at most one NCR. */
    @IsUUID()
    @IsOptional()
    inspectionId?: string;

    @IsArray()
    @IsOptional()
    attachments?: {
        fileName: string;
        fileUrl: string;
        uploadedBy: string;
        uploadedAt: Date;
    }[];
}
