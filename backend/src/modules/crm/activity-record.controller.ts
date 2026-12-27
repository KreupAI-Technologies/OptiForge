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
  UnauthorizedException,
} from '@nestjs/common';
import { TenantContext } from '../../common/tenancy/tenant-context';
import { ActivityRecordService } from './services/activity-record.service';
import { ActivityRecord } from './entities/activity-record.entity';

import { EntityBodyPipe } from '../../common/validation/entity-body.pipe';
@Controller('crm/activity-records')
export class ActivityRecordController {
  constructor(private readonly service: ActivityRecordService) {}

  @Get()
  findAll(
    @Query('companyId') companyId?: string,
    @Query('type') type?: string,
    @Query('status') status?: string,
    @Query('relatedType') relatedType?: string,
    @Query('relatedId') relatedId?: string,
    @Query('contactId') contactId?: string,
    @Query('customerId') customerId?: string,
  ) {
    return this.service.findAll({
      companyId,
      type,
      status,
      relatedType,
      relatedId,
      contactId,
      customerId,
    });
  }

  // Before ':id', which would take "likes" for an id.
  @Get('likes')
  getAllLikes() {
    return this.service.likersByActivity();
  }

  @Get(':id')
  findOne(@Param('id') id: string) {
    return this.service.findOne(id);
  }

  @Get(':id/likes')
  getLikes(@Param('id') id: string) {
    return this.service.getLikers(id);
  }

  @Post(':id/like')
  @HttpCode(HttpStatus.OK)
  toggleLike(@Param('id') id: string) {
    // Always the signed-in user: a liker id from the body could be anyone's.
    const userId = TenantContext.current()?.userId;
    if (!userId) throw new UnauthorizedException('Sign in to like an activity');
    return this.service.toggleLike(id, userId);
  }

  @Post()
  @HttpCode(HttpStatus.CREATED)
  create(@Body(new EntityBodyPipe(ActivityRecord)) data: Partial<ActivityRecord>) {
    return this.service.create(data);
  }

  @Post(':id/complete')
  @HttpCode(HttpStatus.OK)
  complete(@Param('id') id: string) {
    return this.service.complete(id);
  }

  @Put(':id')
  update(
    @Param('id') id: string,
    @Body(new EntityBodyPipe(ActivityRecord)) data: Partial<ActivityRecord>,
  ) {
    return this.service.update(id, data);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  remove(@Param('id') id: string) {
    return this.service.remove(id);
  }
}
