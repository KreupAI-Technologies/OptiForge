import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import { ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import {
  CreateCarrierContractDto,
  RejectCarrierContractDto,
  TerminateCarrierContractDto,
  UpdateCarrierContractDto,
} from '../dto/carrier-contract.dto';
import { CarrierContractService } from '../services/carrier-contract.service';

/** Carrier contracts of the caller's company (Prisma CarrierContract, company-scoped). */
@ApiTags('Logistics - Carrier Contracts')
@Controller('logistics/carrier-contracts')
export class CarrierContractController {
  constructor(private readonly contracts: CarrierContractService) {}

  @Get()
  @ApiOperation({
    summary: 'Carrier contracts (status=expiring lists active ones ending within 90 days)',
  })
  @ApiQuery({ name: 'status', required: false })
  @ApiQuery({ name: 'carrier', required: false })
  findAll(@Query('status') status?: string, @Query('carrier') carrier?: string) {
    return this.contracts.list({ status, carrier });
  }

  @Get('carriers')
  @ApiOperation({ summary: 'Carriers a contract can be made with' })
  carriers() {
    return this.contracts.carriers();
  }

  @Get(':id')
  findOne(@Param('id') id: string) {
    return this.contracts.get(id);
  }

  @Post()
  @ApiOperation({ summary: 'Draft a carrier contract' })
  create(@Body() dto: CreateCarrierContractDto) {
    return this.contracts.create(dto);
  }

  @Put(':id')
  @ApiOperation({ summary: 'Edit a draft contract' })
  update(@Param('id') id: string, @Body() dto: UpdateCarrierContractDto) {
    return this.contracts.update(id, dto);
  }

  @Post(':id/submit')
  @HttpCode(HttpStatus.OK)
  submit(@Param('id') id: string) {
    return this.contracts.submit(id);
  }

  @Post(':id/approve')
  @HttpCode(HttpStatus.OK)
  approve(@Param('id') id: string) {
    return this.contracts.approve(id);
  }

  @Post(':id/reject')
  @HttpCode(HttpStatus.OK)
  reject(@Param('id') id: string, @Body() _dto: RejectCarrierContractDto) {
    return this.contracts.reject(id);
  }

  @Post(':id/terminate')
  @HttpCode(HttpStatus.OK)
  terminate(@Param('id') id: string, @Body() dto: TerminateCarrierContractDto) {
    return this.contracts.terminate(id, dto.reason);
  }

  @Post(':id/renew')
  @ApiOperation({ summary: 'Draft the next period of an active or expired contract' })
  renew(@Param('id') id: string) {
    return this.contracts.renew(id);
  }
}
