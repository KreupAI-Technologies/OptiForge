import {
  Controller,
  Get,
  Post,
  Put,
  Delete,
  Body,
  Param,
  Query,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiParam, ApiQuery } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsDateString,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  MaxLength,
  Min,
} from 'class-validator';
import { FreightChargeService } from '../services/freight-charge.service';
import { CreateFreightChargeDto, UpdateFreightChargeDto, FreightChargeResponseDto } from '../dto';

/** What the carrier billed for a charge. */
export class RecordFreightBillDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  invoiceNumber: string;

  @IsOptional()
  @IsDateString()
  invoiceDate?: string;

  @Type(() => Number)
  @IsNumber()
  @Min(0.01)
  billedAmount: number;
}

@ApiTags('Logistics - Freight Charge')
@Controller('logistics/freight-charges')
export class FreightChargeController {
  constructor(private readonly freightChargeService: FreightChargeService) {}

  @Post()
  @ApiOperation({ summary: 'Create a new freight charge' })
  @ApiResponse({
    status: HttpStatus.CREATED,
    type: FreightChargeResponseDto,
  })
  async create(@Body() createDto: CreateFreightChargeDto): Promise<FreightChargeResponseDto> {
    return this.freightChargeService.create(createDto);
  }

  @Get()
  @ApiOperation({ summary: 'Get all freight charges' })
  @ApiQuery({ name: 'shipmentId', required: false })
  @ApiQuery({ name: 'tripId', required: false })
  @ApiResponse({
    status: HttpStatus.OK,
    type: [FreightChargeResponseDto],
  })
  async findAll(
    @Query('shipmentId') shipmentId?: string,
    @Query('tripId') tripId?: string,
    @Query('chargeType') chargeType?: string,
  ): Promise<FreightChargeResponseDto[]> {
    return this.freightChargeService.findAll({ shipmentId, tripId, chargeType });
  }

  @Get('analysis')
  @ApiOperation({ summary: 'Estimated against actual freight cost' })
  @ApiResponse({ status: HttpStatus.OK, description: 'Variance in total and per charge type' })
  async analysis() {
    return this.freightChargeService.analysis();
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get freight charge by ID' })
  @ApiParam({ name: 'id' })
  @ApiResponse({
    status: HttpStatus.OK,
    type: FreightChargeResponseDto,
  })
  async findOne(@Param('id') id: string): Promise<FreightChargeResponseDto> {
    return this.freightChargeService.findOne(id);
  }

  @Put(':id')
  @ApiOperation({ summary: 'Update freight charge' })
  @ApiParam({ name: 'id' })
  @ApiResponse({
    status: HttpStatus.OK,
    type: FreightChargeResponseDto,
  })
  async update(
    @Param('id') id: string,
    @Body() updateDto: UpdateFreightChargeDto,
  ): Promise<FreightChargeResponseDto> {
    return this.freightChargeService.update(id, updateDto);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete freight charge' })
  @ApiParam({ name: 'id' })
  async remove(@Param('id') id: string): Promise<void> {
    return this.freightChargeService.remove(id);
  }

  @Get('shipment/:shipmentId/calculate')
  @ApiOperation({ summary: 'Calculate total charges for a shipment' })
  @ApiParam({ name: 'shipmentId' })
  @ApiResponse({
    status: HttpStatus.OK,
  })
  async calculateCharges(@Param('shipmentId') shipmentId: string): Promise<any> {
    return this.freightChargeService.calculateCharges(shipmentId);
  }

  @Get('shipment/:shipmentId/charges')
  @ApiOperation({ summary: 'Get all charges for a shipment' })
  @ApiParam({ name: 'shipmentId' })
  @ApiResponse({
    status: HttpStatus.OK,
    type: [FreightChargeResponseDto],
  })
  async getShipmentCharges(
    @Param('shipmentId') shipmentId: string,
  ): Promise<FreightChargeResponseDto[]> {
    return this.freightChargeService.getShipmentCharges(shipmentId);
  }

  @Post(':id/bill')
  @ApiOperation({
    summary: "Record the carrier's bill for a charge (variance = billed - expected)",
  })
  @ApiParam({ name: 'id', description: 'Freight Charge ID' })
  async recordBill(
    @Param('id') id: string,
    @Body() dto: RecordFreightBillDto,
  ): Promise<FreightChargeResponseDto> {
    return this.freightChargeService.recordBill(id, dto);
  }

  @Post(':id/approve')
  @ApiOperation({ summary: 'Approve a freight charge (not by the user who raised it)' })
  @ApiParam({ name: 'id', description: 'Freight Charge ID' })
  async approve(@Param('id') id: string): Promise<FreightChargeResponseDto> {
    return this.freightChargeService.approve(id);
  }
}
