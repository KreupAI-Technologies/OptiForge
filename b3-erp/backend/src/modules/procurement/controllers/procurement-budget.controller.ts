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
import { ProcurementBudgetService } from '../services/procurement-budget.service';
import {
  CreateProcurementBudgetDto,
  UpdateProcurementBudgetDto,
} from '../dto/procurement-budget.dto';
import { companyOr } from '../../../common/tenancy/tenant-context';

@Controller('procurement/budgets')
export class ProcurementBudgetController {
  constructor(private readonly service: ProcurementBudgetService) {}

  @Get()
  @HttpCode(HttpStatus.OK)
  async findAll(
    @Query('companyId') companyId = companyOr(undefined, 'default'),
    @Query('budgetType') budgetType?: string,
    @Query('fiscalYear') fiscalYear?: string,
  ) {
    return this.service.findAll(companyId, budgetType, fiscalYear);
  }

  @Get('summary')
  @HttpCode(HttpStatus.OK)
  async getSummary(
    @Query('companyId') companyId = companyOr(undefined, 'default'),
    @Query('fiscalYear') fiscalYear?: string,
  ) {
    return this.service.getSummary(companyId, fiscalYear);
  }

  @Post()
  @HttpCode(HttpStatus.CREATED)
  async create(@Body() dto: CreateProcurementBudgetDto) {
    return this.service.create({
      name: dto.name,
      budgetType: dto.budgetType,
      fiscalYear: dto.fiscalYear,
      budget: dto.budget,
      companyId: companyOr(dto.companyId, 'default'),
    });
  }

  @Put(':id')
  @HttpCode(HttpStatus.OK)
  async update(@Param('id') id: string, @Body() dto: UpdateProcurementBudgetDto) {
    return this.service.update(id, dto);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.OK)
  async remove(@Param('id') id: string) {
    return this.service.remove(id);
  }
}
