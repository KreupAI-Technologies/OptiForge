import {
  Body,
  Controller,
  Get,
  NotFoundException,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import { ApiOperation, ApiParam, ApiQuery, ApiTags } from '@nestjs/swagger';
import { InjectDataSource, InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import { nextSequentialNumber } from '../../../common/numbering/next-sequential-number';
import { EntityBodyPipe } from '../../../common/validation/entity-body.pipe';
import { DockDoor } from '../entities/warehouse-yard.entity';

/** Dock doors of the caller's company (tenant-filtered TypeORM repository). */
@ApiTags('Logistics - Dock Doors')
@Controller('logistics/dock-doors')
export class DockDoorController {
  constructor(
    @InjectDataSource() private readonly dataSource: DataSource,
    @InjectRepository(DockDoor) private readonly doors: Repository<DockDoor>,
  ) {}

  @Get()
  @ApiOperation({ summary: 'Get all dock doors' })
  @ApiQuery({ name: 'status', required: false })
  @ApiQuery({ name: 'type', required: false })
  findAll(@Query('status') status?: string, @Query('type') type?: string): Promise<DockDoor[]> {
    return this.doors.find({
      where: { ...(status ? { status } : {}), ...(type ? { type } : {}) },
      order: { doorNo: 'ASC' },
    });
  }

  @Post()
  @ApiOperation({ summary: 'Create a dock door' })
  create(@Body(new EntityBodyPipe(DockDoor)) data: Partial<DockDoor>): Promise<DockDoor> {
    return this.dataSource.transaction(async (manager) => {
      const repo = manager.getRepository(DockDoor);
      const doorNo =
        data.doorNo ||
        (await nextSequentialNumber(manager, DockDoor, 'doorNo', { prefix: 'DOCK-', width: 3 }));
      return repo.save(repo.create({ ...data, doorNo }));
    });
  }

  @Put(':id')
  @ApiOperation({ summary: 'Update a dock door (assignment / status)' })
  @ApiParam({ name: 'id', description: 'Dock door ID' })
  async update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new EntityBodyPipe(DockDoor)) data: Partial<DockDoor>,
  ): Promise<DockDoor> {
    const door = await this.doors.findOne({ where: { id } });
    if (!door) {
      throw new NotFoundException(`Dock door with ID ${id} not found`);
    }
    return this.doors.save(this.doors.merge(door, data));
  }
}
