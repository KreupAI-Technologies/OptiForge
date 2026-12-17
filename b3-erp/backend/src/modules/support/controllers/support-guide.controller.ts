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
import { SupportGuideService } from '../services/support-guide.service';
import { SupportGuide } from '../entities/support-guide.entity';

import { KnowledgeFeedbackDto } from '../dto/knowledge-feedback.dto';
import { EntityBodyPipe } from '../../../common/validation/entity-body.pipe';
import { companyOr } from '../../../common/tenancy/tenant-context';
@ApiTags('Support Guides')
@Controller('support/knowledge/guides')
export class SupportGuideController {
  constructor(private readonly service: SupportGuideService) {}

  @Get()
  findAll(@Query('companyId') companyId: string): Promise<SupportGuide[]> {
    return this.service.findAll(companyOr(companyId, 'company-1'));
  }

  @Get(':id')
  findOne(@Param('id') id: string): Promise<SupportGuide> {
    return this.service.findOne(id);
  }

  @Post()
  create(
    @Body(new EntityBodyPipe(SupportGuide)) body: Partial<SupportGuide> & { companyId: string },
  ): Promise<SupportGuide> {
    return this.service.create({ ...body, companyId: companyOr(body.companyId, 'company-1') });
  }

  @Put(':id')
  update(
    @Param('id') id: string,
    @Body(new EntityBodyPipe(SupportGuide)) body: Partial<SupportGuide>,
  ): Promise<SupportGuide> {
    return this.service.update(id, body);
  }

  @Post(':id/view')
  view(@Param('id') id: string): Promise<SupportGuide> {
    return this.service.recordView(id);
  }

  @Post(':id/feedback')
  feedback(@Param('id') id: string, @Body() body: KnowledgeFeedbackDto): Promise<SupportGuide> {
    return this.service.recordFeedback(id, body.helpful);
  }

  @Delete(':id')
  async remove(@Param('id') id: string): Promise<{ success: boolean }> {
    await this.service.remove(id);
    return { success: true };
  }
}
