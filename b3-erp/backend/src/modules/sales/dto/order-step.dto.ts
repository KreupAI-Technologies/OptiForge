import { IsDateString, IsOptional, IsString, MaxLength } from 'class-validator';

/** Details for one fulfilment step (confirm needs the customer PO, ship a carrier or tracking number, cancel a reason). */
export class OrderStepDto {
  @IsOptional()
  @IsString()
  @MaxLength(100)
  carrier?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  trackingNumber?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  shippingMethod?: string;

  @IsOptional()
  @IsDateString()
  date?: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  reason?: string;

  /** Customer PO number, for confirm. */
  @IsOptional()
  @IsString()
  @MaxLength(100)
  poNumber?: string;
}
