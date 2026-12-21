import { ApiProperty } from '@nestjs/swagger';
import {
  InspectionType,
  InspectionStatus,
  InspectionResultEnum,
  InspectionPriority,
} from '../entities/inspection.entity';

export class InspectionResponseDto {
  @ApiProperty()
  id: string;

  @ApiProperty()
  inspectionNumber: string;

  @ApiProperty()
  inspectionName: string;

  @ApiProperty({ enum: InspectionType })
  inspectionType: InspectionType;

  @ApiProperty({ enum: InspectionStatus })
  status: InspectionStatus;

  @ApiProperty({ enum: InspectionResultEnum })
  result: InspectionResultEnum;

  @ApiProperty({ enum: InspectionPriority })
  priority: InspectionPriority;

  @ApiProperty()
  itemCode: string;

  @ApiProperty()
  itemName: string;

  @ApiProperty()
  lotQuantity: number;

  @ApiProperty()
  sampleSize: number;

  @ApiProperty()
  acceptedQuantity: number;

  @ApiProperty()
  rejectedQuantity: number;

  @ApiProperty()
  scheduledDate: Date;

  @ApiProperty({ required: false })
  assignedToName?: string;

  @ApiProperty({ required: false })
  inspectedByName?: string;

  @ApiProperty()
  defectRate: number;

  @ApiProperty()
  totalDefects: number;

  @ApiProperty()
  createdAt: Date;

  @ApiProperty()
  updatedAt: Date;

  @ApiProperty({ required: false }) criticalDefects?: number;
  @ApiProperty({ required: false }) majorDefects?: number;
  @ApiProperty({ required: false }) minorDefects?: number;
  @ApiProperty({ required: false }) itemId?: string;
  @ApiProperty({ required: false }) batchNumber?: string;
  @ApiProperty({ required: false }) lotNumber?: string;
  @ApiProperty({ required: false }) workOrderId?: string;
  @ApiProperty({ required: false }) workOrderNumber?: string;
  @ApiProperty({ required: false }) inspectionLocation?: string;
  @ApiProperty({ required: false }) actualStartTime?: Date;
  @ApiProperty({ required: false }) actualEndTime?: Date;
  @ApiProperty({ required: false }) approvedBy?: string;
  @ApiProperty({ required: false }) approvedAt?: Date;
  @ApiProperty({ required: false }) rejectedBy?: string;
  @ApiProperty({ required: false }) rejectedAt?: Date;
  @ApiProperty({ required: false }) rejectionReason?: string;
  @ApiProperty({ required: false }) notes?: string;
}
