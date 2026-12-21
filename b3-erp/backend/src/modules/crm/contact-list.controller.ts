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
import { AddListMembersDto, ListMemberStatusDto, SendListEmailDto } from './dto/contact-list.dto';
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

  @Get(':id/members')
  members(@Param('id') id: string) {
    return this.service.listMembers(id);
  }

  @Post(':id/members')
  addMembers(@Param('id') id: string, @Body() body: AddListMembersDto) {
    return this.service.addMembers(id, body.contactIds);
  }

  @Put(':id/members/:contactId/status')
  setMemberStatus(
    @Param('id') id: string,
    @Param('contactId') contactId: string,
    @Body() body: ListMemberStatusDto,
  ) {
    return this.service.setMemberStatus(id, contactId, body.status);
  }

  @Delete(':id/members/:contactId')
  removeMember(@Param('id') id: string, @Param('contactId') contactId: string) {
    return this.service.removeMember(id, contactId);
  }

  @Post(':id/duplicate')
  @HttpCode(HttpStatus.CREATED)
  duplicate(@Param('id') id: string) {
    return this.service.duplicate(id);
  }

  /** Emails the subscribed contacts on the list and records it as an email campaign. */
  @Post(':id/send')
  @HttpCode(HttpStatus.OK)
  send(@Param('id') id: string, @Body() body: SendListEmailDto) {
    return this.service.sendEmail(id, body.subject, body.body);
  }

  @Post()
  @HttpCode(HttpStatus.CREATED)
  create(@Body(new EntityBodyPipe(ContactList)) data: Partial<ContactList>) {
    return this.service.create(data);
  }

  @Put(':id')
  update(
    @Param('id') id: string,
    @Body(new EntityBodyPipe(ContactList)) data: Partial<ContactList>,
  ) {
    return this.service.update(id, data);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  remove(@Param('id') id: string) {
    return this.service.remove(id);
  }
}
