import { IsDateString, IsOptional, IsString, MaxLength } from 'class-validator';

/** Details for one fulfilment step (ship needs a carrier or tracking number, cancel a reason). */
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
}
