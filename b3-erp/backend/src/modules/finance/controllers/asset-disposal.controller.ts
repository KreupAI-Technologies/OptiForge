import { Body, Controller, Get, Param, ParseUUIDPipe, Post, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsDateString,
  IsEnum,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  Min,
} from 'class-validator';
import { DisposalMethod } from '../entities/asset-disposal.entity';
import { AssetDisposalService } from '../services/asset-disposal.service';

class DisposalDto {
  @IsUUID()
  assetId: string;

  @IsEnum(DisposalMethod)
  disposalMethod: DisposalMethod;

  @IsDateString()
  disposalDate: string;

  @IsNumber()
  @Min(0)
  @IsOptional()
  @Type(() => Number)
  saleProceeds?: number;

  @IsNumber()
  @Min(0)
  @IsOptional()
  @Type(() => Number)
  disposalCost?: number;

  @IsString()
  @IsOptional()
  @MaxLength(255)
  buyer?: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(2000)
  reason: string;
}

class NoteDto {
  @IsString()
  @IsOptional()
  @MaxLength(2000)
  notes?: string;
}

@ApiTags('Finance - Asset Disposals')
@Controller('finance/asset-disposals')
export class AssetDisposalController {
  constructor(private readonly service: AssetDisposalService) {}

  @Get()
  list(@Query('status') status?: string) {
    return this.service.list(status);
  }

  @Get(':id')
  get(@Param('id', ParseUUIDPipe) id: string) {
    return this.service.get(id);
  }

  @Post()
  request(@Body() dto: DisposalDto) {
    return this.service.request(dto);
  }

  @Post(':id/approve')
  approve(@Param('id', ParseUUIDPipe) id: string) {
    return this.service.approve(id);
  }

  @Post(':id/complete')
  complete(@Param('id', ParseUUIDPipe) id: string) {
    return this.service.complete(id);
  }

  @Post(':id/cancel')
  cancel(@Param('id', ParseUUIDPipe) id: string, @Body() dto: NoteDto) {
    return this.service.cancel(id, dto.notes);
  }
}
