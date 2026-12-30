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
import { ContactRoleService } from './services/contact-role.service';
import { ContactRole } from './entities/contact-role.entity';

import { EntityBodyPipe } from '../../common/validation/entity-body.pipe';
@Controller('crm/contact-roles')
export class ContactRoleController {
  constructor(private readonly service: ContactRoleService) {}

  @Get()
  findAll(@Query('companyId') companyId?: string) {
    return this.service.findAll(companyId);
  }

  @Get(':id')
  findOne(@Param('id') id: string) {
    return this.service.findWithContacts(id);
  }

  @Post()
  @HttpCode(HttpStatus.CREATED)
  create(@Body(new EntityBodyPipe(ContactRole)) data: Partial<ContactRole>) {
    return this.service.create(data);
  }

  @Put(':id')
  update(
    @Param('id') id: string,
    @Body(new EntityBodyPipe(ContactRole)) data: Partial<ContactRole>,
  ) {
    return this.service.update(id, data);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  remove(@Param('id') id: string) {
    return this.service.remove(id);
  }
}
