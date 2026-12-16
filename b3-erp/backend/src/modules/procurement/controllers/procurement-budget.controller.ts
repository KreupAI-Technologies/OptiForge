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
  ProcurementBudgetService,
  UpsertBudgetDto,
} from '../services/procurement-budget.service';
import { EntityBodyPipe } from '../../../common/validation/entity-body.pipe';
import { ProcurementBudget } from '../entities/procurement-budget.entity';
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
  async create(@Body() dto: UpsertBudgetDto) {
    return this.service.create({ ...dto, companyId: companyOr(dto.companyId, 'default') });
  }

  @Put(':id')
  @HttpCode(HttpStatus.OK)
  async update(@Param('id') id: string, @Body(new EntityBodyPipe(ProcurementBudget)) dto: Partial<UpsertBudgetDto>) {
    return this.service.update(id, dto);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.OK)
  async remove(@Param('id') id: string) {
    return this.service.remove(id);
  }
}
