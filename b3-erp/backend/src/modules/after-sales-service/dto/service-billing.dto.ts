import { Type } from 'class-transformer';
import {
  ArrayMinSize,
  IsArray,
  IsDateString,
  IsIn,
  IsNumber,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator';
import { SERVICE_INVOICE_TYPES } from '../entities/service-invoice-record.entity';

export class InvoiceLineDto {
  @IsString()
  @MinLength(1)
  @MaxLength(300)
  description: string;

  @IsIn(['labor', 'parts', 'travel', 'contract', 'other'])
  kind: 'labor' | 'parts' | 'travel' | 'contract' | 'other';

  @IsOptional()
  @IsString()
  @MaxLength(80)
  partNumber?: string;

  @IsNumber()
  @Min(0.01)
  quantity: number;

  @IsNumber()
  @Min(0)
  unitPrice: number;
}

export class InvoicePricingDto {
  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(28)
  taxRate?: number;

  /** IGST (another state) instead of CGST + SGST. */
  @IsOptional()
  @IsIn(['intra', 'inter'])
  supply?: 'intra' | 'inter';

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(100)
  discountPercent?: number;

  @IsOptional()
  @IsDateString()
  dueDate?: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  paymentTerms?: string;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  remarks?: string;
}

export class CreateServiceInvoiceDto extends InvoicePricingDto {
  @IsOptional()
  @IsString()
  customerId?: string;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  customerName?: string;

  @IsOptional()
  @IsString()
  @MaxLength(20)
  customerGst?: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  billingAddress?: string;

  @IsOptional()
  @IsIn(SERVICE_INVOICE_TYPES as unknown as string[])
  invoiceType?: string;

  @IsOptional()
  @IsString()
  serviceRequestId?: string;

  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => InvoiceLineDto)
  items: InvoiceLineDto[];
}

export class UpdateServiceInvoiceDto extends InvoicePricingDto {
  @IsOptional()
  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => InvoiceLineDto)
  items?: InvoiceLineDto[];

  @IsOptional()
  @IsString()
  @MaxLength(20)
  customerGst?: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  billingAddress?: string;
}

export class ContractInvoiceDto extends InvoicePricingDto {
  /** Defaults to the next instalment for the billing frequency, at most what is unbilled. */
  @IsOptional()
  @IsNumber()
  @Min(0.01)
  amount?: number;
}

export class CancelServiceInvoiceDto {
  @IsString()
  @MinLength(3)
  @MaxLength(1000)
  reason: string;
}

/** A payment against a pre-Finance invoice carried over from the old document store. */
export class LegacyPaymentDto {
  @IsNumber()
  @Min(0.01)
  amount: number;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  reference?: string;
}
