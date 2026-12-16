import { Controller, Get, Query } from '@nestjs/common';
import { ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import { PrismaService } from '../../prisma/prisma.service';
import { carrierContractOut } from '../mappers/logistics-masters.mapper';

/** Carrier contracts of the caller's company (Prisma CarrierContract, company-scoped). */
@ApiTags('Logistics - Carrier Contracts')
@Controller('logistics/carrier-contracts')
export class CarrierContractController {
  constructor(private readonly prisma: PrismaService) {}

  @Get()
  @ApiOperation({ summary: 'Get all carrier contracts' })
  @ApiQuery({ name: 'status', required: false })
  @ApiQuery({ name: 'carrier', required: false })
  async findAll(@Query('status') status?: string, @Query('carrier') carrier?: string) {
    const rows = await this.prisma.carrierContract.findMany({
      where: {
        ...(status ? { status } : {}),
        ...(carrier ? { carrier: { carrierName: carrier } } : {}),
      },
      include: { carrier: true },
      orderBy: { startDate: 'desc' },
    });
    return rows.map(carrierContractOut);
  }
}
