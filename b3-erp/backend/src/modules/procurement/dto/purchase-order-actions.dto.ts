import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsNotEmpty, IsOptional, IsString, MaxLength } from 'class-validator';

/** Approver identity comes from the login, not the body. */
export class ApprovePurchaseOrderDto {
  @ApiPropertyOptional({ description: 'Approval notes' })
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  notes?: string;

  /** Accepted for older clients and ignored: the login decides who acted. */
  @ApiPropertyOptional({ deprecated: true })
  @IsOptional()
  @IsString()
  approvedBy?: string;

  /** Accepted for older clients and ignored: the login decides who acted. */
  @ApiPropertyOptional({ deprecated: true })
  @IsOptional()
  @IsString()
  approverName?: string;
}

export class DelegatePurchaseOrderDto {
  @ApiProperty({ description: 'User id the approval is delegated to' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  delegatedTo: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  notes?: string;

  /** Accepted for older clients and ignored: the login decides who acted. */
  @ApiPropertyOptional({ deprecated: true })
  @IsOptional()
  @IsString()
  delegatedBy?: string;
}

export class RequestPurchaseOrderInfoDto {
  @ApiProperty({ description: 'What information is needed' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(2000)
  message: string;

  /** Accepted for older clients and ignored: the login decides who acted. */
  @ApiPropertyOptional({ deprecated: true })
  @IsOptional()
  @IsString()
  requestedBy?: string;
}

export class CancelPurchaseOrderDto {
  @ApiPropertyOptional({ description: 'Why the order is cancelled' })
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  reason?: string;
}

export class RejectPurchaseOrderDto {
  @ApiProperty({ description: 'Why the order is rejected' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(2000)
  reason: string;
}

export class SendPurchaseOrderDto {
  @ApiPropertyOptional({
    description: 'Who it was sent to (email or contact); defaults to the vendor',
  })
  @IsOptional()
  @IsString()
  @MaxLength(255)
  sentTo?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  notes?: string;
}
