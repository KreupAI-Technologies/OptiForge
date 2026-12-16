import {
  Body,
  Controller,
  Delete,
  Get,
  NotFoundException,
  Param,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { PrismaService } from '../../prisma/prisma.service';
import { portIn, portOut, requireCompany } from '../mappers/logistics-masters.mapper';

/**
 * Port master on the Prisma Port model (logistics_ports). The Prisma client
 * limits every query to the caller's company; this used to be raw SQL with
 * no company filter, against columns the migrations do not create.
 */
@ApiTags('Logistics - Port Master')
@Controller('logistics/ports')
export class PortMasterController {
  constructor(private readonly prisma: PrismaService) {}

  @Get()
  @ApiOperation({ summary: 'Get all ports' })
  async findAll(@Query('type') type?: string, @Query('status') status?: string) {
    const rows = await this.prisma.port.findMany({
      where: { ...(type ? { portType: type } : {}), ...(status ? { status } : {}) },
      orderBy: { portCode: 'asc' },
    });
    return rows.map(portOut);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get a port by id' })
  async findOne(@Param('id') id: string) {
    const row = await this.prisma.port.findFirst({ where: { id } });
    if (!row) throw new NotFoundException('Port not found');
    return portOut(row);
  }

  @Post()
  @ApiOperation({ summary: 'Create a port' })
  async create(@Body() body: any) {
    const data = portIn(body, true) as any;
    return portOut(
      await this.prisma.port.create({ data: { ...data, companyId: requireCompany() } }),
    );
  }

  @Put(':id')
  @ApiOperation({ summary: 'Update a port' })
  async update(@Param('id') id: string, @Body() body: any) {
    await this.findOne(id);
    return portOut(
      await this.prisma.port.update({ where: { id }, data: portIn(body, false) as any }),
    );
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Delete a port' })
  async remove(@Param('id') id: string): Promise<{ success: boolean }> {
    await this.findOne(id);
    await this.prisma.port.delete({ where: { id } });
    return { success: true };
  }
}
