import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { ExpenseClaimService } from '../services/expense-claim.service';
import { ExpenseClaim } from '../entities/expense-claim.entity';

import { EntityBodyPipe } from '../../../common/validation/entity-body.pipe';
import { companyOr } from '../../../common/tenancy/tenant-context';
import { Permissions } from '../../../common/decorators/permissions.decorator';
import { PayClaimDto, ReasonDto } from '../expenses/expense.dto';
@ApiTags('HR - Expense Claims')
@Controller('hr/expense-claims')
export class ExpenseClaimController {
  constructor(private readonly service: ExpenseClaimService) {}

  @Get()
  findAll(
    @Query('companyId') companyId: string,
    @Query('kind') kind?: string,
    @Query('status') status?: string,
  ): Promise<ExpenseClaim[]> {
    return this.service.findAll(companyOr(companyId, 'company-1'), { kind, status });
  }

  @Get(':id')
  findOne(@Param('id') id: string): Promise<ExpenseClaim> {
    return this.service.findOne(id);
  }

  @Post()
  create(
    @Body(new EntityBodyPipe(ExpenseClaim)) body: Partial<ExpenseClaim> & { companyId: string },
  ): Promise<ExpenseClaim> {
    return this.service.create({
      ...body,
      companyId: companyOr(body.companyId, 'company-1'),
    });
  }

  @Put(':id')
  update(
    @Param('id') id: string,
    @Body(new EntityBodyPipe(ExpenseClaim)) body: Partial<ExpenseClaim>,
  ): Promise<ExpenseClaim> {
    return this.service.update(id, body);
  }

  @Delete(':id')
  async remove(@Param('id') id: string): Promise<{ success: boolean }> {
    await this.service.remove(id);
    return { success: true };
  }

  @Post(':id/submit')
  submit(@Param('id') id: string): Promise<ExpenseClaim> {
    return this.service.submit(id);
  }

  @Post(':id/approve')
  approve(@Param('id') id: string): Promise<ExpenseClaim> {
    return this.service.approve(id);
  }

  @Post(':id/reject')
  reject(@Param('id') id: string, @Body() body: ReasonDto): Promise<ExpenseClaim> {
    return this.service.reject(id, body.reason);
  }

  @Post(':id/pay')
  @Permissions('HR_APPROVE')
  pay(@Param('id') id: string, @Body() body: PayClaimDto): Promise<ExpenseClaim> {
    return this.service.pay(id, body);
  }
}
