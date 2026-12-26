import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsIn,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  Min,
  ValidateIf,
  ValidateNested,
} from 'class-validator';
import {
  ENTRY_VOUCHER_TYPES,
  EntryVoucherType,
  VOUCHER_NATURES,
  VoucherNature,
} from './voucher-types';

const DAY = /^\d{4}-\d{2}-\d{2}$/;

export class VoucherBillDto {
  @IsString()
  @IsNotEmpty()
  invoiceId: string;

  @IsString()
  invoiceNumber: string;

  @IsNumber()
  @Type(() => Number)
  invoiceAmount: number;

  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0.01)
  @Type(() => Number)
  amount: number;
}

export class VoucherLineDto {
  /** The ledger account; left out on a customer or supplier line. */
  @ValidateIf((l: VoucherLineDto) => !l.partyType)
  @IsString()
  @IsNotEmpty()
  accountId?: string;

  @IsOptional()
  @IsIn(['Customer', 'Vendor'])
  partyType?: 'Customer' | 'Vendor';

  @ValidateIf((l: VoucherLineDto) => !!l.partyType)
  @IsString()
  @IsNotEmpty()
  partyId?: string;

  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Type(() => Number)
  debit: number;

  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Type(() => Number)
  credit: number;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  costCenter?: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  narration?: string;

  /** Bills this line settles; the rest of the amount stays on account. */
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(200)
  @ValidateNested({ each: true })
  @Type(() => VoucherBillDto)
  bills?: VoucherBillDto[];
}

export class CreateVoucherDto {
  @IsIn(ENTRY_VOUCHER_TYPES as unknown as string[])
  voucherType: EntryVoucherType;

  @IsIn(VOUCHER_NATURES as unknown as string[])
  nature: VoucherNature;

  @Matches(DAY, { message: 'date must be YYYY-MM-DD' })
  date: string;

  @IsString()
  @IsNotEmpty({ message: 'Write a narration' })
  @MaxLength(1000)
  narration: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  reference?: string;

  @IsOptional()
  @IsString()
  @MaxLength(50)
  chequeNumber?: string;

  @IsOptional()
  @Matches(DAY, { message: 'chequeDate must be YYYY-MM-DD' })
  chequeDate?: string;

  @IsArray()
  @ArrayMinSize(2)
  @ArrayMaxSize(200)
  @ValidateNested({ each: true })
  @Type(() => VoucherLineDto)
  lines: VoucherLineDto[];
}
