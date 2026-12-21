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
import { AssignmentRuleService } from './services/assignment-rule.service';
import { AssignmentRule } from './entities/assignment-rule.entity';

import { EntityBodyPipe } from '../../common/validation/entity-body.pipe';
@Controller('crm/assignment-rules')
export class AssignmentRuleController {
  constructor(private readonly service: AssignmentRuleService) {}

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
  create(@Body(new EntityBodyPipe(AssignmentRule)) data: Partial<AssignmentRule>) {
    return this.service.create(data);
  }

  @Put(':id')
  update(
    @Param('id') id: string,
    @Body(new EntityBodyPipe(AssignmentRule)) data: Partial<AssignmentRule>,
  ) {
    return this.service.update(id, data);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  remove(@Param('id') id: string) {
    return this.service.remove(id);
  }
}
