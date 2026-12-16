import {
  Body,
  Controller,
  Delete,
  Get,
  Headers,
  Param,
  Patch,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import { Vendor } from '../entities/vendor.entity';
import { VendorService } from '../services/vendor.service';

import { EntityBodyPipe } from '../../../common/validation/entity-body.pipe';
import { companyOr } from '../../../common/tenancy/tenant-context';
@Controller('procurement/vendors')
export class VendorController {
  constructor(private readonly vendorService: VendorService) {}

  @Post()
  create(
    @Headers('x-company-id') companyId: string,
    @Body(new EntityBodyPipe(Vendor)) data: Partial<Vendor>,
  ): Promise<Vendor> {
    return this.vendorService.create(companyOr(companyId, 'default'), data);
  }

  @Get()
  findAll(
    @Headers('x-company-id') companyId: string,
    @Query('status') status?: string,
    @Query('search') search?: string,
  ): Promise<{ data: Vendor[]; total: number }> {
    return this.vendorService.findAll(companyOr(companyId, 'default'), {
      status,
      search,
    });
  }

  @Get(':id')
  findOne(
    @Headers('x-company-id') companyId: string,
    @Param('id') id: string,
  ): Promise<Vendor> {
    return this.vendorService.findOne(companyOr(companyId, 'default'), id);
  }

  @Put(':id')
  update(
    @Headers('x-company-id') companyId: string,
    @Param('id') id: string,
    @Body(new EntityBodyPipe(Vendor)) data: Partial<Vendor>,
  ): Promise<Vendor> {
    return this.vendorService.update(companyOr(companyId, 'default'), id, data);
  }

  @Patch(':id')
  patch(
    @Headers('x-company-id') companyId: string,
    @Param('id') id: string,
    @Body(new EntityBodyPipe(Vendor)) data: Partial<Vendor>,
  ): Promise<Vendor> {
    return this.vendorService.update(companyOr(companyId, 'default'), id, data);
  }

  @Post(':id/approve')
  approve(
    @Headers('x-company-id') companyId: string,
    @Param('id') id: string,
  ): Promise<Vendor> {
    return this.vendorService.approve(companyOr(companyId, 'default'), id);
  }

  @Post(':id/request-documents')
  requestDocuments(
    @Headers('x-company-id') companyId: string,
    @Param('id') id: string,
    @Body()
    data: {
      documents?: string[];
      message?: string;
      dueDate?: string;
      requestedBy?: string;
    },
  ): Promise<Vendor> {
    return this.vendorService.requestDocuments(
      companyOr(companyId, 'default'),
      id,
      data || {},
    );
  }

  @Post(':id/complete-onboarding')
  completeOnboarding(
    @Headers('x-company-id') companyId: string,
    @Param('id') id: string,
    @Body() data: { completedBy?: string; notes?: string },
  ): Promise<Vendor> {
    return this.vendorService.completeOnboarding(
      companyOr(companyId, 'default'),
      id,
      data || {},
    );
  }

  @Delete(':id')
  delete(
    @Headers('x-company-id') companyId: string,
    @Param('id') id: string,
  ): Promise<void> {
    return this.vendorService.delete(companyOr(companyId, 'default'), id);
  }
}
