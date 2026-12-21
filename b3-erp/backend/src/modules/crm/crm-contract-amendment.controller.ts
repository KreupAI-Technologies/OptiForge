import {
  Controller,
  Get,
  Post,
  Body,
  Put,
  Param,
  Delete,
  Query,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';
import { CrmContractAmendmentService } from './services/crm-contract-amendment.service';
import { CrmContractAmendment } from './entities/crm-contract-amendment.entity';

import { EntityBodyPipe } from '../../common/validation/entity-body.pipe';
@Controller('crm/contract-amendments')
export class CrmContractAmendmentController {
  constructor(private readonly service: CrmContractAmendmentService) {}

  @Get()
  findAll(@Query('companyId') companyId?: string) {
    return this.service.findAll(companyId);
  }

  @Get(':id')
  findOne(@Param('id') id: string) {
    return this.service.findOne(id);
  }

  @Post()
  @HttpCode(HttpStatus.CREATED)
  create(@Body(new EntityBodyPipe(CrmContractAmendment)) data: Partial<CrmContractAmendment>) {
    return this.service.create(data);
  }

  @Put(':id')
  update(
    @Param('id') id: string,
    @Body(new EntityBodyPipe(CrmContractAmendment)) data: Partial<CrmContractAmendment>,
  ) {
    return this.service.update(id, data);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  remove(@Param('id') id: string) {
    return this.service.remove(id);
  }
}
