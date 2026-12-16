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
import {
  packagingTypeIn,
  packagingTypeOut,
  requireCompany,
} from '../mappers/logistics-masters.mapper';

/**
 * Packaging master on the Prisma PackagingType model
 * (logistics_packaging_types), scoped to the caller's company by the Prisma
 * client. This used to be raw SQL with no company filter.
 */
@ApiTags('Logistics - Packaging Types')
@Controller('logistics/packaging-types')
export class PackagingTypeController {
  constructor(private readonly prisma: PrismaService) {}

  @Get()
  @ApiOperation({ summary: 'Get all packaging types' })
  async findAll(@Query('type') type?: string, @Query('status') status?: string) {
    const rows = await this.prisma.packagingType.findMany({
      where: { ...(type ? { category: type } : {}), ...(status ? { status } : {}) },
      orderBy: { packagingCode: 'asc' },
    });
    return rows.map(packagingTypeOut);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get a packaging type by id' })
  async findOne(@Param('id') id: string) {
    const row = await this.prisma.packagingType.findFirst({ where: { id } });
    if (!row) throw new NotFoundException('Packaging type not found');
    return packagingTypeOut(row);
  }

  @Post()
  @ApiOperation({ summary: 'Create a packaging type' })
  async create(@Body() body: any) {
    const data = packagingTypeIn(body, true) as any;
    return packagingTypeOut(
      await this.prisma.packagingType.create({ data: { ...data, companyId: requireCompany() } }),
    );
  }

  @Put(':id')
  @ApiOperation({ summary: 'Update a packaging type' })
  async update(@Param('id') id: string, @Body() body: any) {
    await this.findOne(id);
    return packagingTypeOut(
      await this.prisma.packagingType.update({
        where: { id },
        data: packagingTypeIn(body, false) as any,
      }),
    );
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Delete a packaging type' })
  async remove(@Param('id') id: string): Promise<{ success: boolean }> {
    await this.findOne(id);
    await this.prisma.packagingType.delete({ where: { id } });
    return { success: true };
  }
}
