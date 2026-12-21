import { Body, Controller, Delete, Get, Param, Patch, Post, Query } from '@nestjs/common';
import {
  ApproveClaimDto,
  CloseClaimDto,
  CreateClaimDto,
  CreateWarrantyDto,
  ExtendWarrantyDto,
  ReasonDto,
  ReviewClaimDto,
  TransferWarrantyDto,
  UpdateWarrantyDto,
} from '../dto/warranty.dto';
import { WarrantiesService } from './warranties.service';

/** Warranties and warranty claims. The acting user always comes from the session. */
@Controller('after-sales/warranties')
export class WarrantiesController {
  constructor(private readonly service: WarrantiesService) {}

  @Post()
  create(@Body() body: CreateWarrantyDto) {
    return this.service.create(body);
  }

  /** state: active, expiring, expired, void (comma separated). */
  @Get()
  findAll(
    @Query('state') state?: string,
    @Query('customerId') customerId?: string,
    @Query('search') search?: string,
  ) {
    return this.service.findAll({ state, customerId, search });
  }

  @Get('statistics')
  statistics() {
    return this.service.statistics();
  }

  @Get('coverage')
  coverage(@Query('serialNumber') serialNumber: string, @Query('date') date?: string) {
    return this.service.coverage(serialNumber ?? '', date);
  }

  @Get('claims')
  findAllClaims(
    @Query('status') status?: string,
    @Query('warrantyId') warrantyId?: string,
    @Query('customerId') customerId?: string,
    @Query('search') search?: string,
  ) {
    return this.service.findAllClaims({ status, warrantyId, customerId, search });
  }

  @Get('claims/:claimId')
  findClaim(@Param('claimId') id: string) {
    return this.service.findClaim(id);
  }

  @Post('claims/:claimId/review')
  review(@Param('claimId') id: string, @Body() body: ReviewClaimDto) {
    return this.service.reviewClaim(id, body);
  }

  @Post('claims/:claimId/approve')
  approve(@Param('claimId') id: string, @Body() body: ApproveClaimDto) {
    return this.service.approveClaim(id, body);
  }

  @Post('claims/:claimId/reject')
  reject(@Param('claimId') id: string, @Body() body: ReasonDto) {
    return this.service.rejectClaim(id, body.reason);
  }

  @Post('claims/:claimId/close')
  close(@Param('claimId') id: string, @Body() body: CloseClaimDto) {
    return this.service.closeClaim(id, body);
  }

  @Get(':id')
  findOne(@Param('id') id: string) {
    return this.service.findOne(id);
  }

  @Patch(':id')
  update(@Param('id') id: string, @Body() body: UpdateWarrantyDto) {
    return this.service.update(id, body);
  }

  @Post(':id/claims')
  createClaim(@Param('id') id: string, @Body() body: CreateClaimDto) {
    return this.service.createClaim(id, body);
  }

  @Post(':id/extend')
  extend(@Param('id') id: string, @Body() body: ExtendWarrantyDto) {
    return this.service.extend(id, body);
  }

  @Post(':id/transfer')
  transfer(@Param('id') id: string, @Body() body: TransferWarrantyDto) {
    return this.service.transfer(id, body);
  }

  @Post(':id/void')
  void(@Param('id') id: string, @Body() body: ReasonDto) {
    return this.service.void(id, body.reason);
  }

  @Delete(':id')
  remove(@Param('id') id: string) {
    return this.service.remove(id);
  }
}
