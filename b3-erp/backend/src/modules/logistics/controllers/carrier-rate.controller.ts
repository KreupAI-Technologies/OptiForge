import { Body, Controller, Get, Param, Put, Query } from '@nestjs/common';
import { ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import { PrismaService } from '../../prisma/prisma.service';
import { UpdateCarrierRateDto } from '../dto/carrier-contract.dto';
import { carrierRateOut } from '../mappers/logistics-masters.mapper';
import { CarrierContractService } from '../services/carrier-contract.service';

/** Carrier rates of the caller's company (Prisma CarrierRate, company-scoped). */
@ApiTags('Logistics - Carrier Rates')
@Controller('logistics/carrier-rates')
export class CarrierRateController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly contracts: CarrierContractService,
  ) {}

  @Get()
  @ApiOperation({ summary: 'Get all carrier rates' })
  @ApiQuery({ name: 'carrier', required: false })
  @ApiQuery({ name: 'serviceType', required: false })
  async findAll(@Query('carrier') carrier?: string, @Query('serviceType') serviceType?: string) {
    const rows = await this.prisma.carrierRate.findMany({
      where: {
        ...(carrier ? { carrier: { carrierName: carrier } } : {}),
        ...(serviceType ? { serviceType } : {}),
      },
      include: { carrier: true },
      orderBy: [{ carrier: { carrierName: 'asc' } }, { rateCode: 'asc' }],
    });
    return rows.map(carrierRateOut);
  }

  @Put(':id')
  @ApiOperation({ summary: 'Edit a rate card line (clears its approval)' })
  update(@Param('id') id: string, @Body() dto: UpdateCarrierRateDto) {
    return this.contracts.updateRate(id, dto);
  }
}
