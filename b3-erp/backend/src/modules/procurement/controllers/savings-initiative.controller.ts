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
import { SetSavingsBaselineDto } from '../dto/savings-initiative.dto';
import { SavingsInitiative } from '../entities/savings-initiative.entity';
import { SavingsInitiativeService } from '../services/savings-initiative.service';

import { EntityBodyPipe } from '../../../common/validation/entity-body.pipe';
@Controller('procurement/savings-initiatives')
export class SavingsInitiativeController {
  constructor(
    private readonly savingsInitiativeService: SavingsInitiativeService,
  ) {}

  @Post()
  create(
    @Headers('x-company-id') companyId: string,
    @Body(new EntityBodyPipe(SavingsInitiative)) data: Partial<SavingsInitiative>,
  ): Promise<SavingsInitiative> {
    return this.savingsInitiativeService.create(companyId, data);
  }

  @Get()
  findAll(
    @Headers('x-company-id') companyId: string,
    @Query('category') category?: string,
    @Query('type') type?: string,
    @Query('status') status?: string,
  ): Promise<SavingsInitiative[]> {
    return this.savingsInitiativeService.findAll(companyId, {
      category,
      type,
      status,
    });
  }

  @Get(':id')
  findOne(
    @Headers('x-company-id') companyId: string,
    @Param('id') id: string,
  ): Promise<SavingsInitiative> {
    return this.savingsInitiativeService.findOne(companyId, id);
  }

  @Patch(':id')
  update(
    @Headers('x-company-id') companyId: string,
    @Param('id') id: string,
    @Body(new EntityBodyPipe(SavingsInitiative)) data: Partial<SavingsInitiative>,
  ): Promise<SavingsInitiative> {
    return this.savingsInitiativeService.update(companyId, id, data);
  }

  /** Records the baseline and current spend, then recalculates savings. */
  @Put(':id/baseline')
  setBaseline(
    @Headers('x-company-id') companyId: string,
    @Param('id') id: string,
    @Body() body: SetSavingsBaselineDto,
  ): Promise<SavingsInitiative> {
    return this.savingsInitiativeService.setBaseline(companyId, id, body);
  }

  @Post(':id/calculate')
  calculate(
    @Headers('x-company-id') companyId: string,
    @Param('id') id: string,
  ): Promise<SavingsInitiative> {
    return this.savingsInitiativeService.calculate(companyId, id);
  }

  @Delete(':id')
  delete(
    @Headers('x-company-id') companyId: string,
    @Param('id') id: string,
  ): Promise<void> {
    return this.savingsInitiativeService.delete(companyId, id);
  }
}
