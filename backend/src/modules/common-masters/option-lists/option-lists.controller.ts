import { Body, Controller, Get, Param, Put } from '@nestjs/common';
import { OptionListsService } from './option-lists.service';
import { UpdateOptionListDto } from './update-option-list.dto';

/** The dropdown lists: any signed-in user reads them, an administrator changes them. */
@Controller('common-masters/option-lists')
export class OptionListsController {
  constructor(private readonly optionLists: OptionListsService) {}

  @Get()
  findAll() {
    return this.optionLists.findAll();
  }

  @Put(':key')
  update(@Param('key') key: string, @Body() dto: UpdateOptionListDto) {
    return this.optionLists.update(key, dto);
  }
}
