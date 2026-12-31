import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { POStatus, POType, PaymentTerms, DeliveryTerms } from '../entities/purchase-order.entity';

export class PurchaseOrderResponseDto {
  @ApiProperty()
  id: string;

  /** Number of lines on the order (lists show it without the lines). */
  @ApiPropertyOptional()
  itemCount?: number;

  @ApiProperty()
  poNumber: string;

  @ApiProperty()
  poDate: Date;

  @ApiProperty()
  deliveryDate: Date;

  @ApiProperty({ enum: POStatus })
  status: POStatus;

  @ApiProperty({ enum: POType })
  poType: POType;

  @ApiProperty()
  vendorId: string;

  @ApiProperty()
  vendorName: string;

  @ApiProperty()
  deliveryAddress: string;

  @ApiProperty({ enum: DeliveryTerms })
  deliveryTerms: DeliveryTerms;

  @ApiProperty()
  currency: string;

  @ApiProperty({ enum: PaymentTerms })
  paymentTerms: PaymentTerms;

  @ApiProperty()
  subtotal: number;

  @ApiProperty()
  taxAmount: number;

  @ApiProperty()
  totalAmount: number;

  @ApiProperty()
  buyerId: string;

  @ApiProperty()
  buyerName: string;

  @ApiProperty()
  isApproved: boolean;

  @ApiPropertyOptional()
  approvedBy?: string;

  @ApiPropertyOptional()
  approvedAt?: Date;

  @ApiProperty()
  receivedAmount: number;

  @ApiProperty()
  receivedPercentage: number;

  @ApiPropertyOptional()
  notes?: string;

  @ApiPropertyOptional()
  createdBy?: string;

  @ApiProperty()
  createdAt: Date;

  @ApiProperty()
  updatedAt: Date;

  @ApiPropertyOptional()
  prId?: string;

  @ApiPropertyOptional()
  prNumber?: string;

  @ApiPropertyOptional()
  department?: string;

  @ApiPropertyOptional()
  approverName?: string;

  @ApiPropertyOptional()
  approvalNotes?: string;

  @ApiPropertyOptional()
  rejectionReason?: string;

  @ApiPropertyOptional()
  rejectedAt?: Date;

  @ApiPropertyOptional()
  infoRequested?: boolean;

  @ApiPropertyOptional()
  infoRequestMessage?: string;

  @ApiPropertyOptional()
  delegatedTo?: string;

  @ApiPropertyOptional()
  balanceAmount?: number;

  @ApiPropertyOptional({ description: 'Budget the approved order is committed against' })
  budgetCommitment?: {
    budgetId: string;
    budgetName: string;
    amount: number;
    committedAt: string;
  } | null;

  @ApiPropertyOptional()
  sentAt?: string;

  @ApiPropertyOptional()
  sentTo?: string;

  @ApiPropertyOptional()
  cancellationReason?: string;

  @ApiPropertyOptional({ description: 'Order lines (on the detail read)' })
  items?: unknown[];

  @ApiPropertyOptional()
  rfqNumber?: string;

  @ApiPropertyOptional()
  vendorAddress?: string;

  @ApiPropertyOptional()
  vendorContactPerson?: string;

  @ApiPropertyOptional()
  vendorPhone?: string;

  @ApiPropertyOptional()
  vendorEmail?: string;

  @ApiPropertyOptional()
  shippingMethod?: string;

  @ApiPropertyOptional()
  costCenter?: string;

  @ApiPropertyOptional()
  project?: string;

  @ApiPropertyOptional()
  discountPercentage?: number;

  @ApiPropertyOptional()
  discountAmount?: number;

  @ApiPropertyOptional()
  termsAndConditions?: string;

  @ApiPropertyOptional()
  specialInstructions?: string;

  @ApiPropertyOptional()
  packingInstructions?: string;

  @ApiPropertyOptional()
  formDetails?: Record<string, unknown>;
}
