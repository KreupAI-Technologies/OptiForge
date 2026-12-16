import { Controller, Get, Query } from '@nestjs/common';
import { ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { YardVehicle } from '../entities/warehouse-yard.entity';

/** Vehicles in the caller's company yard (tenant-filtered TypeORM repository). */
@ApiTags('Logistics - Yard Vehicles')
@Controller('logistics/yard-vehicles')
export class YardVehicleController {
  constructor(@InjectRepository(YardVehicle) private readonly vehicles: Repository<YardVehicle>) {}

  @Get()
  @ApiOperation({ summary: 'Get all yard vehicles' })
  @ApiQuery({ name: 'status', required: false })
  @ApiQuery({ name: 'vehicleType', required: false })
  findAll(
    @Query('status') status?: string,
    @Query('vehicleType') vehicleType?: string,
  ): Promise<YardVehicle[]> {
    return this.vehicles.find({
      where: { ...(status ? { status } : {}), ...(vehicleType ? { vehicleType } : {}) },
      order: { checkInTime: 'DESC', createdAt: 'DESC' },
    });
  }
}
