import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Put,
} from '@nestjs/common';
import { IsObject, IsString } from 'class-validator';
import { CrmWorkflowRuleService } from './services/crm-workflow-rule.service';
import { CrmWorkflowRule } from './entities/crm-workflow-rule.entity';
import { EntityBodyPipe } from '../../common/validation/entity-body.pipe';

class WorkflowTestDto {
  @IsObject()
  record: Record<string, any>;
}

class WorkflowRunDto {
  @IsString()
  leadId: string;
}

/** Lead automation rules (trigger → conditions → actions). */
@Controller('crm/workflow-rules')
export class CrmWorkflowRuleController {
  constructor(private readonly service: CrmWorkflowRuleService) {}

  @Get()
  findAll() {
    return this.service.findAll();
  }

  @Get(':id')
  findOne(@Param('id') id: string) {
    return this.service.findOne(id);
  }

  @Post()
  @HttpCode(HttpStatus.CREATED)
  create(@Body(new EntityBodyPipe(CrmWorkflowRule)) data: Partial<CrmWorkflowRule>) {
    return this.service.create(data);
  }

  @Put(':id')
  update(
    @Param('id') id: string,
    @Body(new EntityBodyPipe(CrmWorkflowRule)) data: Partial<CrmWorkflowRule>,
  ) {
    return this.service.update(id, data);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  remove(@Param('id') id: string) {
    return this.service.remove(id);
  }

  /** Dry run against a sample record; writes nothing. */
  @Post(':id/test')
  @HttpCode(HttpStatus.OK)
  test(@Param('id') id: string, @Body() body: WorkflowTestDto) {
    return this.service.test(id, body.record);
  }

  /** Run the rule now against one lead. */
  @Post(':id/run')
  @HttpCode(HttpStatus.OK)
  run(@Param('id') id: string, @Body() body: WorkflowRunDto) {
    return this.service.runOnLead(id, body.leadId);
  }
}
