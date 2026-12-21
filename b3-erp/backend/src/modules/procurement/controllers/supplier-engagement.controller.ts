import { Body, Controller, Get, Headers, Param, Patch, Post, Query } from '@nestjs/common';
import {
  AddActionItemDto,
  CancelEngagementDto,
  CompleteEngagementDto,
  CreateEngagementDto,
  UpdateActionItemDto,
  UpdateEngagementDto,
} from '../dto/supplier-engagement.dto';
import { SupplierEngagement } from '../entities/supplier-engagement.entity';
import { SupplierEngagementService } from '../services/supplier-engagement.service';

/** Supplier relationship engagements for the SRM and supplier diversity pages. */
@Controller('procurement/supplier-engagements')
export class SupplierEngagementController {
  constructor(private readonly service: SupplierEngagementService) {}

  @Get()
  findAll(
    @Headers('x-company-id') companyId: string,
    @Query('type') type?: string,
    @Query('status') status?: string,
    @Query('supplierId') supplierId?: string,
  ): Promise<SupplierEngagement[]> {
    return this.service.findAll(companyId, { type, status, supplierId });
  }

  @Get(':id')
  findOne(
    @Headers('x-company-id') companyId: string,
    @Param('id') id: string,
  ): Promise<SupplierEngagement> {
    return this.service.findOne(companyId, id);
  }

  @Post()
  create(
    @Headers('x-company-id') companyId: string,
    @Body() dto: CreateEngagementDto,
  ): Promise<SupplierEngagement> {
    return this.service.create(companyId, dto);
  }

  @Patch(':id')
  update(
    @Headers('x-company-id') companyId: string,
    @Param('id') id: string,
    @Body() dto: UpdateEngagementDto,
  ): Promise<SupplierEngagement> {
    return this.service.update(companyId, id, dto);
  }

  @Post(':id/complete')
  complete(
    @Headers('x-company-id') companyId: string,
    @Param('id') id: string,
    @Body() dto: CompleteEngagementDto,
  ): Promise<SupplierEngagement> {
    return this.service.complete(companyId, id, dto);
  }

  @Post(':id/cancel')
  cancel(
    @Headers('x-company-id') companyId: string,
    @Param('id') id: string,
    @Body() dto: CancelEngagementDto,
  ): Promise<SupplierEngagement> {
    return this.service.cancel(companyId, id, dto.reason);
  }

  @Post(':id/action-items')
  addActionItem(
    @Headers('x-company-id') companyId: string,
    @Param('id') id: string,
    @Body() dto: AddActionItemDto,
  ): Promise<SupplierEngagement> {
    return this.service.addActionItem(companyId, id, dto);
  }

  @Patch(':id/action-items/:itemId')
  setActionItem(
    @Headers('x-company-id') companyId: string,
    @Param('id') id: string,
    @Param('itemId') itemId: string,
    @Body() dto: UpdateActionItemDto,
  ): Promise<SupplierEngagement> {
    return this.service.setActionItem(companyId, id, itemId, dto.done);
  }
}
