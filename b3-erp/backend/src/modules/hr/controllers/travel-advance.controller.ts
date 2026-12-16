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
import { TravelAdvanceService } from '../services/travel-advance.service';
import { TravelAdvance } from '../entities/travel-advance.entity';

import { EntityBodyPipe } from '../../../common/validation/entity-body.pipe';
import { companyOr } from '../../../common/tenancy/tenant-context';
import { Permissions } from '../../../common/decorators/permissions.decorator';
import { DisburseAdvanceDto, ReasonDto, SettleAdvanceDto } from '../expenses/expense.dto';
@ApiTags('HR - Travel Advances')
@Controller('hr/travel-advances')
export class TravelAdvanceController {
  constructor(private readonly service: TravelAdvanceService) {}

  @Get()
  findAll(
    @Query('companyId') companyId: string,
    @Query('status') status?: string,
  ): Promise<TravelAdvance[]> {
    return this.service.findAll(companyOr(companyId, 'company-1'), status);
  }

  @Get(':id')
  findOne(@Param('id') id: string): Promise<TravelAdvance> {
    return this.service.findOne(id);
  }

  @Post()
  create(
    @Body(new EntityBodyPipe(TravelAdvance)) body: Partial<TravelAdvance> & { companyId: string },
  ): Promise<TravelAdvance> {
    return this.service.create({
      ...body,
      companyId: companyOr(body.companyId, 'company-1'),
    });
  }

  @Put(':id')
  update(
    @Param('id') id: string,
    @Body(new EntityBodyPipe(TravelAdvance)) body: Partial<TravelAdvance>,
  ): Promise<TravelAdvance> {
    return this.service.update(id, body);
  }

  @Delete(':id')
  async remove(@Param('id') id: string): Promise<{ success: boolean }> {
    await this.service.remove(id);
    return { success: true };
  }

  @Post(':id/approve')
  approve(@Param('id') id: string): Promise<TravelAdvance> {
    return this.service.approve(id);
  }

  @Post(':id/reject')
  reject(@Param('id') id: string, @Body() body: ReasonDto): Promise<TravelAdvance> {
    return this.service.reject(id, body.reason);
  }

  @Post(':id/disburse')
  @Permissions('HR_APPROVE')
  disburse(@Param('id') id: string, @Body() body: DisburseAdvanceDto): Promise<TravelAdvance> {
    return this.service.disburse(id, body);
  }

  @Post(':id/settle')
  @Permissions('HR_APPROVE')
  settle(@Param('id') id: string, @Body() body: SettleAdvanceDto): Promise<TravelAdvance> {
    return this.service.settle(id, body);
  }
}
