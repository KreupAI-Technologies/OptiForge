import { Body, Controller, Delete, Get, Param, Post, Put, Query } from '@nestjs/common';
import { PartialType } from '@nestjs/mapped-types';
import { Type } from 'class-transformer';
import {
  IsArray,
  IsIn,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import { KittingAction, KittingService } from '../services/kitting.service';

export class KittingTransitionDto {
  @IsIn(['start', 'hold', 'complete', 'cancel'])
  action: KittingAction;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  quantityDone?: number;
}

export class KitComponentDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  itemCode: string;

  @IsOptional()
  @IsString()
  @MaxLength(255)
  itemName?: string;

  @Type(() => Number)
  @IsNumber()
  @Min(0)
  quantity: number;

  @IsOptional()
  @IsString()
  @MaxLength(20)
  uom?: string;
}

export class CreateKitDto {
  @IsOptional()
  @IsString()
  @MaxLength(50)
  kitNumber?: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(255)
  kitName: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  category?: string;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => KitComponentDto)
  components?: KitComponentDto[];

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  componentCount?: number;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  outputQuantity?: number;

  @IsOptional()
  @IsString()
  @MaxLength(20)
  outputUOM?: string;

  /** The item the kit makes (items.id); or give its code. Empty clears it. */
  @IsOptional()
  @IsString()
  @MaxLength(36)
  outputItemId?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  outputItemCode?: string;

  @IsOptional()
  @IsString()
  @MaxLength(20)
  status?: string;
}

export class UpdateKitDto extends PartialType(CreateKitDto) {}

@Controller('inventory/kitting')
export class KittingController {
  constructor(private readonly kittingService: KittingService) {}

  // ---- Kits ----
  @Get('kits')
  findAllKits(@Query('status') status?: string, @Query('search') search?: string) {
    return this.kittingService.findAllKits({ status, search });
  }

  @Get('kits/:id')
  findKit(@Param('id') id: string) {
    return this.kittingService.findKit(id);
  }

  @Post('kits')
  createKit(@Body() body: CreateKitDto) {
    return this.kittingService.createKit(body);
  }

  @Put('kits/:id')
  updateKit(@Param('id') id: string, @Body() body: UpdateKitDto) {
    return this.kittingService.updateKit(id, body);
  }

  @Delete('kits/:id')
  removeKit(@Param('id') id: string) {
    return this.kittingService.removeKit(id);
  }

  // ---- Assembly orders ----
  @Get('assembly')
  findAssembly(@Query('status') status?: string, @Query('search') search?: string) {
    return this.kittingService.findAllOrders('assembly', { status, search });
  }

  @Post('assembly')
  createAssembly(@Body() body: any) {
    return this.kittingService.createOrder({ ...body, orderType: 'assembly' });
  }

  // ---- Disassembly orders ----
  @Get('disassembly')
  findDisassembly(@Query('status') status?: string, @Query('search') search?: string) {
    return this.kittingService.findAllOrders('disassembly', { status, search });
  }

  @Post('disassembly')
  createDisassembly(@Body() body: any) {
    return this.kittingService.createOrder({ ...body, orderType: 'disassembly' });
  }

  // ---- Shared order routes ----
  @Get('orders/:id')
  findOrder(@Param('id') id: string) {
    return this.kittingService.findOrder(id);
  }

  @Post('orders/:id/transition')
  transitionOrder(@Param('id') id: string, @Body() dto: KittingTransitionDto) {
    return this.kittingService.transitionOrder(id, dto.action, dto.quantityDone);
  }

  @Put('orders/:id')
  updateOrder(@Param('id') id: string, @Body() body: any) {
    return this.kittingService.updateOrder(id, body);
  }

  @Delete('orders/:id')
  removeOrder(@Param('id') id: string) {
    return this.kittingService.removeOrder(id);
  }
}
