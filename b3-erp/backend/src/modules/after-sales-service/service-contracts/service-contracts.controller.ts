import { Body, Controller, Delete, Get, Param, Patch, Post, Query } from '@nestjs/common';
import {
  ContractPaymentDto,
  ContractReasonDto,
  ContractTermsDto,
  CreateContractDto,
  RenewContractDto,
} from '../dto/service-contract.dto';
import { ServiceContractsService } from './service-contracts.service';

/** Service contracts (AMC / CMC). The acting user always comes from the session. */
@Controller('after-sales/service-contracts')
export class ServiceContractsController {
  constructor(private readonly service: ServiceContractsService) {}

  @Post()
  create(@Body() body: CreateContractDto) {
    return this.service.create(body);
  }

  /** state: draft, active, expiring, expired, suspended, terminated, renewed (comma separated). */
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
  coverage(@Query('customerId') customerId: string, @Query('date') date?: string) {
    return this.service.coverage(customerId ?? '', date);
  }

  @Get(':id')
  findOne(@Param('id') id: string) {
    return this.service.findOne(id);
  }

  @Patch(':id')
  update(@Param('id') id: string, @Body() body: ContractTermsDto) {
    return this.service.update(id, body);
  }

  @Post(':id/activate')
  activate(@Param('id') id: string) {
    return this.service.activate(id);
  }

  @Post(':id/suspend')
  suspend(@Param('id') id: string, @Body() body: ContractReasonDto) {
    return this.service.suspend(id, body.reason);
  }

  @Post(':id/resume')
  resume(@Param('id') id: string) {
    return this.service.resume(id);
  }

  @Post(':id/terminate')
  terminate(@Param('id') id: string, @Body() body: ContractReasonDto) {
    return this.service.terminate(id, body.reason);
  }

  @Post(':id/renew')
  renew(@Param('id') id: string, @Body() body: RenewContractDto) {
    return this.service.renew(id, body);
  }

  @Post(':id/payments')
  recordPayment(@Param('id') id: string, @Body() body: ContractPaymentDto) {
    return this.service.recordPayment(id, body);
  }

  @Delete(':id')
  remove(@Param('id') id: string) {
    return this.service.remove(id);
  }
}
