import { Controller, Get, Query } from '@nestjs/common';
import { ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import { PrismaService } from '../../prisma/prisma.service';
import { carrierRateOut } from '../mappers/logistics-masters.mapper';

/** Carrier rates of the caller's company (Prisma CarrierRate, company-scoped). */
@ApiTags('Logistics - Carrier Rates')
@Controller('logistics/carrier-rates')
export class CarrierRateController {
  constructor(private readonly prisma: PrismaService) {}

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
}
