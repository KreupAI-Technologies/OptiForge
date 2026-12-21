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
  Query,
} from '@nestjs/common';
import { CrmSalesTeamMemberService } from './services/crm-sales-team-member.service';
import { CrmSalesTeamMember } from './entities/crm-sales-team-member.entity';
import { EntityBodyPipe } from '../../common/validation/entity-body.pipe';

@Controller('crm/sales-team-members')
export class CrmSalesTeamMemberController {
  constructor(private readonly service: CrmSalesTeamMemberService) {}

  @Get()
  findAll(@Query('teamId') teamId?: string) {
    return this.service.findAll(teamId);
  }

  /** Member count and summed performance per team id. */
  @Get('team-summaries')
  teamSummaries() {
    return this.service.teamSummaries();
  }

  @Get(':id')
  findOne(@Param('id') id: string) {
    return this.service.findOne(id);
  }

  @Post()
  @HttpCode(HttpStatus.CREATED)
  create(@Body(new EntityBodyPipe(CrmSalesTeamMember)) data: Partial<CrmSalesTeamMember>) {
    return this.service.create(data);
  }

  @Put(':id')
  update(
    @Param('id') id: string,
    @Body(new EntityBodyPipe(CrmSalesTeamMember)) data: Partial<CrmSalesTeamMember>,
  ) {
    return this.service.update(id, data);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  remove(@Param('id') id: string) {
    return this.service.remove(id);
  }
}
