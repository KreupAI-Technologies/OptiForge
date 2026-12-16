import { Body, Controller, Get, Headers, Param, Patch, Post, Query } from '@nestjs/common';
import {
  CreateOnboardingApplicationDto,
  OnboardingNoteDto,
  RejectOnboardingDto,
  RequestOnboardingDocumentsDto,
  UpdateOnboardingApplicationDto,
  UpdateOnboardingDocumentDto,
} from '../dto/supplier-onboarding.dto';
import { SupplierOnboardingApplication } from '../entities/supplier-onboarding-application.entity';
import type { ProcurementVendor } from '../services/vendor.service';
import { SupplierOnboardingService } from '../services/supplier-onboarding.service';

/** Supplier onboarding applications, ending in an approved vendor. */
@Controller('procurement/supplier-onboarding')
export class SupplierOnboardingController {
  constructor(private readonly service: SupplierOnboardingService) {}

  @Get()
  findAll(
    @Headers('x-company-id') companyId: string,
    @Query('status') status?: string,
    @Query('search') search?: string,
  ): Promise<SupplierOnboardingApplication[]> {
    return this.service.findAll(companyId, { status, search });
  }

  @Get(':id')
  findOne(@Headers('x-company-id') companyId: string, @Param('id') id: string) {
    return this.service.findOne(companyId, id);
  }

  @Post()
  create(
    @Headers('x-company-id') companyId: string,
    @Body() dto: CreateOnboardingApplicationDto,
  ): Promise<SupplierOnboardingApplication> {
    return this.service.create(companyId, dto);
  }

  @Patch(':id')
  update(
    @Headers('x-company-id') companyId: string,
    @Param('id') id: string,
    @Body() dto: UpdateOnboardingApplicationDto,
  ): Promise<SupplierOnboardingApplication> {
    return this.service.update(companyId, id, dto);
  }

  @Post(':id/advance')
  advance(
    @Headers('x-company-id') companyId: string,
    @Param('id') id: string,
    @Body() dto: OnboardingNoteDto,
  ): Promise<SupplierOnboardingApplication> {
    return this.service.advance(companyId, id, dto.notes);
  }

  @Post(':id/request-documents')
  requestDocuments(
    @Headers('x-company-id') companyId: string,
    @Param('id') id: string,
    @Body() dto: RequestOnboardingDocumentsDto,
  ): Promise<SupplierOnboardingApplication> {
    return this.service.requestDocuments(companyId, id, dto);
  }

  @Post(':id/documents')
  updateDocument(
    @Headers('x-company-id') companyId: string,
    @Param('id') id: string,
    @Body() dto: UpdateOnboardingDocumentDto,
  ): Promise<SupplierOnboardingApplication> {
    return this.service.updateDocument(companyId, id, dto);
  }

  @Post(':id/approve')
  approve(
    @Headers('x-company-id') companyId: string,
    @Param('id') id: string,
    @Body() dto: OnboardingNoteDto,
  ): Promise<{ application: SupplierOnboardingApplication; vendor: ProcurementVendor }> {
    return this.service.approve(companyId, id, dto.notes);
  }

  @Post(':id/reject')
  reject(
    @Headers('x-company-id') companyId: string,
    @Param('id') id: string,
    @Body() dto: RejectOnboardingDto,
  ): Promise<SupplierOnboardingApplication> {
    return this.service.reject(companyId, id, dto.reason);
  }
}
