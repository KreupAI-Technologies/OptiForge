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
import { WorkOrderService } from '../services/work-order.service';
import { WorkOrderExecutionService } from '../services/work-order-execution.service';
import { CreateWorkOrderDto, UpdateWorkOrderDto, WorkOrderResponseDto } from '../dto';
import { TenantContext } from '../../../common/tenancy/tenant-context';
import { SessionActor } from '../../../common/decorators/session-actor.decorator';

/** The signed-in user, used when the client does not name who acted. */
function signedInUser(given?: string): string {
  const ctx = TenantContext.current();
  return given || ctx?.username || ctx?.userId || 'system';
}

@ApiTags('Production - Work Order')
@Controller('production/work-order')
export class WorkOrderController {
  constructor(
    private readonly workOrderService: WorkOrderService,
    private readonly execution_: WorkOrderExecutionService,
  ) {}

  @Post()
  @ApiOperation({ summary: 'Create a new work order' })
  @ApiResponse({ status: HttpStatus.CREATED, type: WorkOrderResponseDto })
  async create(@Body() createDto: CreateWorkOrderDto): Promise<WorkOrderResponseDto> {
    createDto.createdBy = signedInUser(createDto.createdBy);
    return this.workOrderService.create(createDto);
  }

  @Get()
  @ApiOperation({ summary: 'Get all work orders' })
  @ApiQuery({ name: 'status', required: false })
  @ApiQuery({ name: 'itemId', required: false })
  @ApiQuery({ name: 'workCenterId', required: false })
  @ApiQuery({ name: 'productionPlanId', required: false })
  @ApiResponse({ status: HttpStatus.OK, type: [WorkOrderResponseDto] })
  async findAll(
    @Query('status') status?: any,
    @Query('itemId') itemId?: string,
    @Query('workCenterId') workCenterId?: string,
    @Query('productionPlanId') productionPlanId?: string,
  ): Promise<WorkOrderResponseDto[]> {
    return this.workOrderService.findAll({ status, itemId, workCenterId, productionPlanId });
  }

  @Get('by-number/:number')
  @ApiOperation({ summary: 'Get a work order by its number (barcode lookup)' })
  @ApiParam({ name: 'number' })
  @ApiResponse({ status: HttpStatus.OK, type: WorkOrderResponseDto })
  async findByNumber(@Param('number') workOrderNumber: string): Promise<WorkOrderResponseDto> {
    return this.workOrderService.findByNumber(workOrderNumber);
  }

  @Get(':id/execution')
  @ApiOperation({
    summary:
      'Operations vs production entries, downtime, inspections, NCRs, labour/machine hours, activity',
  })
  @ApiParam({ name: 'id' })
  async execution(@Param('id') id: string) {
    return this.execution_.forWorkOrder(id);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get work order by ID' })
  @ApiParam({ name: 'id' })
  @ApiResponse({ status: HttpStatus.OK, type: WorkOrderResponseDto })
  async findOne(@Param('id') id: string): Promise<WorkOrderResponseDto> {
    return this.workOrderService.findOne(id);
  }

  @Put(':id')
  @ApiOperation({ summary: 'Update work order' })
  @ApiParam({ name: 'id' })
  @ApiResponse({ status: HttpStatus.OK, type: WorkOrderResponseDto })
  async update(
    @Param('id') id: string,
    @Body() updateDto: UpdateWorkOrderDto,
  ): Promise<WorkOrderResponseDto> {
    return this.workOrderService.update(id, updateDto);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete work order' })
  @ApiParam({ name: 'id' })
  async remove(@Param('id') id: string): Promise<void> {
    return this.workOrderService.remove(id);
  }

  @Post(':id/submit')
  @ApiOperation({ summary: 'Submit work order' })
  @ApiParam({ name: 'id' })
  async submit(
    @Param('id') id: string,
    @SessionActor('submittedBy') submittedBy: string,
  ): Promise<WorkOrderResponseDto> {
    return this.workOrderService.submit(id, signedInUser(submittedBy));
  }

  @Post(':id/release')
  @ApiOperation({ summary: 'Release work order to production' })
  @ApiParam({ name: 'id' })
  async release(
    @Param('id') id: string,
    @SessionActor('releasedBy') releasedBy: string,
  ): Promise<WorkOrderResponseDto> {
    return this.workOrderService.release(id, signedInUser(releasedBy));
  }

  @Post(':id/start')
  @ApiOperation({ summary: 'Start work order production' })
  @ApiParam({ name: 'id' })
  async start(
    @Param('id') id: string,
    @SessionActor('startedBy') startedBy: string,
  ): Promise<WorkOrderResponseDto> {
    return this.workOrderService.start(id, signedInUser(startedBy));
  }

  @Post(':id/complete')
  @ApiOperation({ summary: 'Complete work order' })
  @ApiParam({ name: 'id' })
  async complete(
    @Param('id') id: string,
    @SessionActor('completedBy') completedBy: string,
  ): Promise<WorkOrderResponseDto> {
    return this.workOrderService.complete(id, signedInUser(completedBy));
  }

  @Post(':id/hold')
  @ApiOperation({ summary: 'Put an in-progress work order on hold' })
  @ApiParam({ name: 'id' })
  async hold(
    @Param('id') id: string,
    @Body('reason') reason?: string,
  ): Promise<WorkOrderResponseDto> {
    return this.workOrderService.hold(id, reason);
  }

  @Post(':id/resume')
  @ApiOperation({ summary: 'Resume a work order that is on hold' })
  @ApiParam({ name: 'id' })
  async resume(@Param('id') id: string): Promise<WorkOrderResponseDto> {
    return this.workOrderService.resume(id);
  }

  @Post(':id/close')
  @ApiOperation({ summary: 'Close work order' })
  @ApiParam({ name: 'id' })
  async close(
    @Param('id') id: string,
    @SessionActor('closedBy') closedBy: string,
  ): Promise<WorkOrderResponseDto> {
    return this.workOrderService.close(id, signedInUser(closedBy));
  }

  @Post(':id/cancel')
  @ApiOperation({ summary: 'Cancel work order' })
  @ApiParam({ name: 'id' })
  async cancel(
    @Param('id') id: string,
    @SessionActor('cancelledBy') cancelledBy: string,
    @Body('reason') reason: string,
  ): Promise<WorkOrderResponseDto> {
    return this.workOrderService.cancel(id, signedInUser(cancelledBy), reason);
  }

  @Put(':id/progress')
  @ApiOperation({ summary: 'Update production progress' })
  @ApiParam({ name: 'id' })
  async updateProgress(
    @Param('id') id: string,
    @Body('producedQuantity') producedQty: number,
    @Body('rejectedQuantity') rejectedQty?: number,
    @Body('remarks') remarks?: string,
  ): Promise<WorkOrderResponseDto> {
    return this.workOrderService.updateProgress(id, producedQty, rejectedQty, remarks);
  }
}
