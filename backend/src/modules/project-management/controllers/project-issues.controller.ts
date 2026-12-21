import { Body, Controller, Delete, Get, Param, Post, Put, Query } from '@nestjs/common';
import { ProjectIssuesService } from '../services/project-issues.service';
import {
  CreateIssueDto,
  IssueAssignDto,
  IssueBulkDto,
  IssueCloseDto,
  IssueCommentDto,
  IssueEscalateDto,
  IssueLinkDto,
  IssueResolveDto,
  IssueRootCauseDto,
  IssueStatusDto,
  UpdateIssueDto,
} from '../dto/project-issue.dto';

/** Project issues and risks with their lifecycle. */
@Controller('project-management/issues')
export class ProjectIssuesController {
  constructor(private readonly service: ProjectIssuesService) {}

  /** status: one or several, comma separated. */
  @Get()
  findAll(@Query('status') status?: string) {
    return this.service.findAll(status);
  }

  @Post('bulk')
  bulk(@Body() body: IssueBulkDto) {
    return this.service.bulk(body);
  }

  @Get(':id')
  findOne(@Param('id') id: string) {
    return this.service.findOne(id);
  }

  @Post()
  create(@Body() body: CreateIssueDto) {
    return this.service.create(body);
  }

  @Put(':id')
  update(@Param('id') id: string, @Body() body: UpdateIssueDto) {
    return this.service.update(id, body);
  }

  @Post(':id/comments')
  comment(@Param('id') id: string, @Body() body: IssueCommentDto) {
    return this.service.comment(id, body);
  }

  @Post(':id/assign')
  assign(@Param('id') id: string, @Body() body: IssueAssignDto) {
    return this.service.assign(id, body);
  }

  @Post(':id/status')
  setStatus(@Param('id') id: string, @Body() body: IssueStatusDto) {
    return this.service.setStatus(id, body);
  }

  @Post(':id/links')
  link(@Param('id') id: string, @Body() body: IssueLinkDto) {
    return this.service.link(id, body);
  }

  @Delete(':id/links')
  unlink(
    @Param('id') id: string,
    @Query('itemType') itemType: string,
    @Query('itemId') itemId: string,
  ) {
    return this.service.unlink(id, itemType, itemId);
  }

  @Post(':id/escalate')
  escalate(@Param('id') id: string, @Body() body: IssueEscalateDto) {
    return this.service.escalate(id, body);
  }

  @Post(':id/root-cause')
  rootCause(@Param('id') id: string, @Body() body: IssueRootCauseDto) {
    return this.service.rootCause(id, body);
  }

  @Post(':id/resolve')
  resolve(@Param('id') id: string, @Body() body: IssueResolveDto) {
    return this.service.resolve(id, body);
  }

  @Post(':id/close')
  close(@Param('id') id: string, @Body() body: IssueCloseDto) {
    return this.service.close(id, body);
  }

  @Delete(':id')
  remove(@Param('id') id: string) {
    return this.service.remove(id);
  }
}
