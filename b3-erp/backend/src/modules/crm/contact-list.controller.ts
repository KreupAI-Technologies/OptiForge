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
import { ContactListService } from './services/contact-list.service';
import { ContactList } from './entities/contact-list.entity';

import { EntityBodyPipe } from '../../common/validation/entity-body.pipe';
@Controller('crm/contact-lists')
export class ContactListController {
  constructor(private readonly service: ContactListService) {}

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
  create(@Body(new EntityBodyPipe(ContactList)) data: Partial<ContactList>) {
    return this.service.create(data);
  }

  @Put(':id')
  update(@Param('id') id: string, @Body(new EntityBodyPipe(ContactList)) data: Partial<ContactList>) {
    return this.service.update(id, data);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  remove(@Param('id') id: string) {
    return this.service.remove(id);
  }
}
