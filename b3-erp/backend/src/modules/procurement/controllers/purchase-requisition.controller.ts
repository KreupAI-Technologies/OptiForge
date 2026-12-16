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
import {
  ApiTags,
  ApiOperation,
  ApiResponse,
  ApiParam,
  ApiQuery,
} from '@nestjs/swagger';
import { PurchaseRequisitionService } from '../services/purchase-requisition.service';
import { PurchaseOrderService } from '../services/purchase-order.service';
import {
  ApprovePurchaseRequisitionDto,
  CancelPurchaseRequisitionDto,
  ConvertRequisitionToPoDto,
  RejectPurchaseRequisitionDto,
  RequestPurchaseRequisitionInfoDto,
  CreatePurchaseRequisitionDto,
  UpdatePurchaseRequisitionDto,
  PurchaseRequisitionResponseDto,
} from '../dto';

@ApiTags('Procurement - Purchase Requisitions')
@Controller('procurement/purchase-requisitions')
export class PurchaseRequisitionController {
  constructor(
    private readonly prService: PurchaseRequisitionService,
    private readonly poService: PurchaseOrderService,
  ) {}

  @Post()
  @ApiOperation({ summary: 'Create a new purchase requisition' })
  @ApiResponse({
    status: HttpStatus.CREATED,
    description: 'Purchase requisition created successfully',
    type: PurchaseRequisitionResponseDto,
  })
  async create(
    @Body() createDto: CreatePurchaseRequisitionDto,
  ): Promise<PurchaseRequisitionResponseDto> {
    return this.prService.create(createDto);
  }

  @Get()
  @ApiOperation({ summary: 'Get all purchase requisitions' })
  @ApiQuery({ name: 'status', required: false })
  @ApiQuery({ name: 'requesterId', required: false })
  @ApiQuery({ name: 'department', required: false })
  @ApiResponse({
    status: HttpStatus.OK,
    description: 'List of purchase requisitions',
    type: [PurchaseRequisitionResponseDto],
  })
  async findAll(
    @Query('status') status?: string,
    @Query('requesterId') requesterId?: string,
    @Query('department') department?: string,
    @Query('priority') priority?: string,
    @Query('search') search?: string,
  ): Promise<PurchaseRequisitionResponseDto[]> {
    return this.prService.findAll({ status, requesterId, department, priority, search });
  }

  @Get('pending-approvals')
  @ApiOperation({ summary: 'Requisitions waiting for approval' })
  async pendingApprovals(): Promise<PurchaseRequisitionResponseDto[]> {
    return this.prService.pendingApprovals();
  }

  @Get('department-summary')
  @ApiOperation({ summary: 'Requisition count and value per department' })
  async departmentSummary(): Promise<{ department: string; count: number; totalValue: number }[]> {
    return this.prService.departmentSummary();
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get purchase requisition by ID' })
  @ApiParam({ name: 'id', description: 'Purchase Requisition ID' })
  @ApiResponse({
    status: HttpStatus.OK,
    description: 'Purchase requisition details',
    type: PurchaseRequisitionResponseDto,
  })
  async findOne(@Param('id') id: string): Promise<PurchaseRequisitionResponseDto> {
    return this.prService.findOne(id);
  }

  @Put(':id')
  @ApiOperation({ summary: 'Update purchase requisition' })
  @ApiParam({ name: 'id', description: 'Purchase Requisition ID' })
  @ApiResponse({
    status: HttpStatus.OK,
    description: 'Purchase requisition updated successfully',
    type: PurchaseRequisitionResponseDto,
  })
  async update(
    @Param('id') id: string,
    @Body() updateDto: UpdatePurchaseRequisitionDto,
  ): Promise<PurchaseRequisitionResponseDto> {
    return this.prService.update(id, updateDto);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete purchase requisition' })
  @ApiParam({ name: 'id', description: 'Purchase Requisition ID' })
  @ApiResponse({
    status: HttpStatus.NO_CONTENT,
    description: 'Purchase requisition deleted successfully',
  })
  async remove(@Param('id') id: string): Promise<void> {
    return this.prService.remove(id);
  }

  @Post(':id/submit')
  @ApiOperation({ summary: 'Submit purchase requisition for approval' })
  @ApiParam({ name: 'id', description: 'Purchase Requisition ID' })
  @ApiResponse({
    status: HttpStatus.OK,
    description: 'Purchase requisition submitted successfully',
    type: PurchaseRequisitionResponseDto,
  })
  async submit(@Param('id') id: string): Promise<PurchaseRequisitionResponseDto> {
    return this.prService.submit(id);
  }

  @Post(':id/approve')
  @ApiOperation({ summary: 'Approve purchase requisition' })
  @ApiParam({ name: 'id', description: 'Purchase Requisition ID' })
  @ApiResponse({
    status: HttpStatus.OK,
    description: 'Purchase requisition approved successfully',
    type: PurchaseRequisitionResponseDto,
  })
  async approve(
    @Param('id') id: string,
    @Body() dto: ApprovePurchaseRequisitionDto,
  ): Promise<PurchaseRequisitionResponseDto> {
    return this.prService.approve(id, { notes: dto.notes });
  }

  @Post(':id/reject')
  @ApiOperation({ summary: 'Reject purchase requisition' })
  @ApiParam({ name: 'id', description: 'Purchase Requisition ID' })
  @ApiResponse({
    status: HttpStatus.OK,
    description: 'Purchase requisition rejected successfully',
    type: PurchaseRequisitionResponseDto,
  })
  async reject(
    @Param('id') id: string,
    @Body() dto: RejectPurchaseRequisitionDto,
  ): Promise<PurchaseRequisitionResponseDto> {
    return this.prService.reject(id, { reason: dto.reason });
  }

  @Post(':id/request-info')
  @ApiOperation({ summary: 'Request more information on a purchase requisition' })
  @ApiParam({ name: 'id', description: 'Purchase Requisition ID' })
  @ApiResponse({
    status: HttpStatus.OK,
    description: 'Information requested successfully',
    type: PurchaseRequisitionResponseDto,
  })
  async requestInfo(
    @Param('id') id: string,
    @Body() dto: RequestPurchaseRequisitionInfoDto,
  ): Promise<PurchaseRequisitionResponseDto> {
    return this.prService.requestInfo(id, { message: dto.message });
  }

  @Post(':id/cancel')
  @ApiOperation({ summary: 'Cancel purchase requisition' })
  async cancel(
    @Param('id') id: string,
    @Body() dto: CancelPurchaseRequisitionDto,
  ): Promise<PurchaseRequisitionResponseDto> {
    return this.prService.cancel(id, dto.reason);
  }

  @Post(':id/convert-to-po')
  @ApiOperation({ summary: 'Raise a draft purchase order from an approved requisition' })
  @ApiParam({ name: 'id', description: 'Purchase Requisition ID' })
  async convertToPO(
    @Param('id') id: string,
    @Body() dto: ConvertRequisitionToPoDto,
  ): Promise<{ requisition: PurchaseRequisitionResponseDto; poId: string; poNumber: string }> {
    const { poId, poNumber } = await this.poService.createFromRequisition(id, dto);
    return { requisition: await this.prService.findOne(id), poId, poNumber };
  }
}
