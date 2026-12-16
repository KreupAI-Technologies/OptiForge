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
import { TravelRequestService } from '../services/travel-request.service';
import { TravelRequest } from '../entities/travel-request.entity';

import { EntityBodyPipe } from '../../../common/validation/entity-body.pipe';
import { companyOr } from '../../../common/tenancy/tenant-context';
import { Permissions } from '../../../common/decorators/permissions.decorator';
import { OptionalReasonDto, ReasonDto } from '../expenses/expense.dto';
@ApiTags('HR - Travel Requests')
@Controller('hr/travel-requests')
export class TravelRequestController {
  constructor(private readonly service: TravelRequestService) {}

  @Get()
  findAll(
    @Query('companyId') companyId: string,
    @Query('status') status?: string,
  ): Promise<TravelRequest[]> {
    return this.service.findAll(companyOr(companyId, 'company-1'), status);
  }

  @Get(':id')
  findOne(@Param('id') id: string): Promise<TravelRequest> {
    return this.service.findOne(id);
  }

  @Post()
  create(
    @Body(new EntityBodyPipe(TravelRequest)) body: Partial<TravelRequest> & { companyId: string },
  ): Promise<TravelRequest> {
    return this.service.create({
      ...body,
      companyId: companyOr(body.companyId, 'company-1'),
    });
  }

  @Put(':id')
  update(
    @Param('id') id: string,
    @Body(new EntityBodyPipe(TravelRequest)) body: Partial<TravelRequest>,
  ): Promise<TravelRequest> {
    return this.service.update(id, body);
  }

  @Delete(':id')
  async remove(@Param('id') id: string): Promise<{ success: boolean }> {
    await this.service.remove(id);
    return { success: true };
  }

  @Post(':id/submit')
  submit(@Param('id') id: string): Promise<TravelRequest> {
    return this.service.submit(id);
  }

  @Post(':id/approve')
  approve(@Param('id') id: string): Promise<TravelRequest> {
    return this.service.approve(id);
  }

  @Post(':id/reject')
  reject(@Param('id') id: string, @Body() body: ReasonDto): Promise<TravelRequest> {
    return this.service.reject(id, body.reason);
  }

  @Post(':id/cancel')
  cancel(@Param('id') id: string, @Body() body: OptionalReasonDto): Promise<TravelRequest> {
    return this.service.cancel(id, body?.reason);
  }

  @Post(':id/complete')
  complete(@Param('id') id: string): Promise<TravelRequest> {
    return this.service.complete(id);
  }
}
