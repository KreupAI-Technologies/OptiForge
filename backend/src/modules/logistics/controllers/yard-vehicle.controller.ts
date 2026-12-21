import {
  BadRequestException,
  Body,
  Controller,
  Get,
  NotFoundException,
  Param,
  Post,
  Query,
} from '@nestjs/common';
import { ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import { InjectRepository } from '@nestjs/typeorm';
import { IsNotEmpty, IsString, MaxLength } from 'class-validator';
import { Repository } from 'typeorm';
import { DockDoor, YardVehicle } from '../entities/warehouse-yard.entity';

export class AssignDockDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(50)
  doorNo: string;
}

/** Vehicles waiting in a yard can be sent to these statuses' dock. */
const ASSIGNABLE = ['checked-in', 'waiting'];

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

  /**
   * Sends a waiting vehicle to an available dock door: the door becomes
   * occupied by the vehicle and the vehicle is at the dock. Both rows are
   * locked, so two vehicles can't take the same door.
   */
  @Post(':id/assign-dock')
  @ApiOperation({ summary: 'Assign a waiting vehicle to an available dock door' })
  assignDock(@Param('id') id: string, @Body() dto: AssignDockDto): Promise<YardVehicle> {
    return this.vehicles.manager.transaction(async (m) => {
      const vehicle = await m.findOne(YardVehicle, {
        where: { id },
        lock: { mode: 'pessimistic_write' },
      });
      if (!vehicle) throw new NotFoundException(`Yard vehicle ${id} not found`);
      if (!ASSIGNABLE.includes(vehicle.status)) {
        throw new BadRequestException(`Vehicle ${vehicle.vehicleNo} is ${vehicle.status}`);
      }
      const door = await m.findOne(DockDoor, {
        where: { doorNo: dto.doorNo },
        lock: { mode: 'pessimistic_write' },
      });
      if (!door) throw new NotFoundException(`Dock door ${dto.doorNo} not found`);
      if (door.status !== 'available') {
        throw new BadRequestException(`Dock door ${door.doorNo} is ${door.status}`);
      }
      door.status = 'occupied';
      door.currentVehicle = vehicle.vehicleNo;
      door.carrier = vehicle.carrierName;
      door.waitTime = 0;
      await m.save(door);
      vehicle.status = 'at-dock';
      vehicle.dockAssigned = door.doorNo;
      return m.save(vehicle);
    });
  }
}
