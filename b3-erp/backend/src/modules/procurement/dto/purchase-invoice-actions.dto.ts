import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsNotEmpty, IsOptional, IsString, MaxLength } from 'class-validator';

/** Approver identity comes from the login, not the body. */
export class ApprovePurchaseInvoiceDto {
  @ApiPropertyOptional({
    description: 'Approval notes; required to approve an invoice that failed matching',
  })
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

export class RejectPurchaseInvoiceDto {
  @ApiProperty({ description: 'Why the invoice is sent back to the supplier or buyer' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(2000)
  reason: string;
}
