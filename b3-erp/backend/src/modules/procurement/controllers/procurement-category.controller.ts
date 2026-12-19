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
import {
  AssignCategorySuppliersDto,
  SetCategoryBudgetDto,
} from '../dto/procurement-category.dto';
import { ProcurementCategory } from '../entities/procurement-category.entity';
import {
  CategoryAnalytics,
  ProcurementCategoryService,
} from '../services/procurement-category.service';

import { EntityBodyPipe } from '../../../common/validation/entity-body.pipe';
@Controller('procurement/categories')
export class ProcurementCategoryController {
  constructor(
    private readonly procurementCategoryService: ProcurementCategoryService,
  ) {}

  @Post()
  create(
    @Headers('x-company-id') companyId: string,
    @Body(new EntityBodyPipe(ProcurementCategory)) data: Partial<ProcurementCategory>,
  ): Promise<ProcurementCategory> {
    return this.procurementCategoryService.create(companyId, data);
  }

  @Get()
  findAll(
    @Headers('x-company-id') companyId: string,
    @Query('priority') priority?: string,
    @Query('status') status?: string,
  ): Promise<ProcurementCategory[]> {
    return this.procurementCategoryService.findAll(companyId, {
      priority,
      status,
    });
  }

  /** Live spend with assigned suppliers this year, budget use and savings per category. */
  @Get('overview')
  overview(@Headers('x-company-id') companyId: string) {
    return this.procurementCategoryService.overview(companyId);
  }

  @Get(':id')
  findOne(
    @Headers('x-company-id') companyId: string,
    @Param('id') id: string,
  ): Promise<ProcurementCategory> {
    return this.procurementCategoryService.findOne(companyId, id);
  }

  /** Spend with the assigned suppliers, savings initiatives, sourcing strategies. */
  @Get(':id/analytics')
  analytics(
    @Headers('x-company-id') companyId: string,
    @Param('id') id: string,
  ): Promise<CategoryAnalytics> {
    return this.procurementCategoryService.analytics(companyId, id);
  }

  /** Replaces the supplier assignments (vendor, role, allocation %). */
  @Put(':id/suppliers')
  assignSuppliers(
    @Headers('x-company-id') companyId: string,
    @Param('id') id: string,
    @Body() body: AssignCategorySuppliersDto,
  ): Promise<ProcurementCategory> {
    return this.procurementCategoryService.assignSuppliers(companyId, id, body);
  }

  @Put(':id/budget')
  setBudget(
    @Headers('x-company-id') companyId: string,
    @Param('id') id: string,
    @Body() body: SetCategoryBudgetDto,
  ): Promise<ProcurementCategory> {
    return this.procurementCategoryService.setBudget(companyId, id, body);
  }

  @Patch(':id')
  update(
    @Headers('x-company-id') companyId: string,
    @Param('id') id: string,
    @Body(new EntityBodyPipe(ProcurementCategory)) data: Partial<ProcurementCategory>,
  ): Promise<ProcurementCategory> {
    return this.procurementCategoryService.update(companyId, id, data);
  }

  @Delete(':id')
  delete(
    @Headers('x-company-id') companyId: string,
    @Param('id') id: string,
  ): Promise<void> {
    return this.procurementCategoryService.delete(companyId, id);
  }
}
