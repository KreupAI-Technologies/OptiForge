import { ApiProperty } from '@nestjs/swagger';
import { CAPAStatus, CAPAPriority, CAPAType } from '../entities/capa.entity';

export class CAPAResponseDto {
  @ApiProperty()
  id: string;

  @ApiProperty()
  capaNumber: string;

  @ApiProperty()
  title: string;

  @ApiProperty({ enum: CAPAStatus })
  status: CAPAStatus;

  @ApiProperty({ enum: CAPAPriority })
  priority: CAPAPriority;

  @ApiProperty({ enum: CAPAType })
  capaType: CAPAType;

  @ApiProperty()
  problemStatement: string;

  @ApiProperty()
  rootCauseAnalysis: string;

  @ApiProperty()
  actionPlan: string;

  @ApiProperty({ required: false })
  ownerName?: string;

  @ApiProperty()
  targetDate: Date;

  @ApiProperty()
  isImplemented: boolean;

  @ApiProperty()
  isVerified: boolean;

  @ApiProperty()
  isEffective: boolean;

  @ApiProperty()
  progressPercentage: number;

  @ApiProperty()
  createdAt: Date;

  @ApiProperty()
  updatedAt: Date;

  @ApiProperty({ required: false }) description?: string;
  @ApiProperty({ required: false }) sourceType?: string;
  @ApiProperty({ required: false }) ncrId?: string;
  @ApiProperty({ required: false }) ncrNumber?: string;
  @ApiProperty({ required: false }) ownerId?: string;
  @ApiProperty({ required: false }) initiatedBy?: string;
  @ApiProperty({ required: false }) initiatedAt?: Date;
  @ApiProperty({ required: false }) approvedBy?: string;
  @ApiProperty({ required: false }) approvedAt?: Date;
  @ApiProperty({ required: false }) rejectedBy?: string;
  @ApiProperty({ required: false }) rejectedAt?: Date;
  @ApiProperty({ required: false }) rejectionReason?: string;
  @ApiProperty({ required: false }) actualStartDate?: Date;
  @ApiProperty({ required: false }) implementedAt?: Date;
  @ApiProperty({ required: false }) verifiedBy?: string;
  @ApiProperty({ required: false }) verifiedAt?: Date;
  @ApiProperty({ required: false }) closedBy?: string;
  @ApiProperty({ required: false }) closedAt?: Date;
  @ApiProperty({ required: false }) actualCompletionDate?: Date;
  @ApiProperty({ required: false }) notes?: string;
  @ApiProperty({ required: false }) createdBy?: string;
}
