import { Body, Controller, Get, Param, Post, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  AssignWarehouseTaskDto,
  CancelWarehouseTaskDto,
  ConfirmWarehouseTaskDto,
  CreateWarehouseTaskDto,
  WarehouseTaskQueryDto,
} from '../dto/warehouse-task.dto';
import { WarehouseTaskService } from '../services/warehouse-task.service';

@ApiTags('Inventory - Warehouse Tasks')
@Controller('inventory/warehouse-tasks')
export class WarehouseTaskController {
  constructor(private readonly service: WarehouseTaskService) {}

  @Get()
  @ApiOperation({ summary: 'Putaway and pick tasks' })
  findAll(@Query() query: WarehouseTaskQueryDto) {
    return this.service.findAll(query);
  }

  @Get('bin-stock')
  @ApiOperation({ summary: 'Quantities per storage location (bin)' })
  binStock(
    @Query('warehouseId') warehouseId?: string,
    @Query('locationId') locationId?: string,
    @Query('itemId') itemId?: string,
  ) {
    return this.service.binStockList({ warehouseId, locationId, itemId });
  }

  @Get('bin-stock/summary')
  @ApiOperation({ summary: 'Items and quantity held in each storage location' })
  binStockSummary(@Query('warehouseId') warehouseId?: string) {
    return this.service.binStockSummary(warehouseId);
  }

  @Post('putaway/sync')
  @ApiOperation({ summary: 'Create putaway tasks for posted goods receipts that have none' })
  sync() {
    return this.service.syncPutawayTasks();
  }

  @Post()
  @ApiOperation({ summary: 'Create a putaway or pick task' })
  create(@Body() dto: CreateWarehouseTaskDto) {
    return this.service.create(dto);
  }

  @Get(':id')
  findOne(@Param('id') id: string) {
    return this.service.findOne(id);
  }

  @Get(':id/suggestion')
  @ApiOperation({ summary: 'The bin the system proposes for the task now' })
  suggestion(@Param('id') id: string) {
    return this.service.suggestion(id);
  }

  @Post(':id/assign')
  assign(@Param('id') id: string, @Body() dto: AssignWarehouseTaskDto) {
    return this.service.assign(id, dto.assignedTo);
  }

  @Post(':id/start')
  start(@Param('id') id: string) {
    return this.service.start(id);
  }

  @Post(':id/confirm')
  @ApiOperation({ summary: 'Carry out the task: moves the stock and posts a transfer entry' })
  confirm(@Param('id') id: string, @Body() dto: ConfirmWarehouseTaskDto) {
    return this.service.confirm(id, dto);
  }

  @Post(':id/cancel')
  cancel(@Param('id') id: string, @Body() dto: CancelWarehouseTaskDto) {
    return this.service.cancel(id, dto.reason);
  }
}
