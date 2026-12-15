import {
  Controller,
  Get,
  Post,
  Delete,
  Body,
  Param,
  Query,
  HttpCode,
  HttpStatus,
  Patch,
  Req,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiParam } from '@nestjs/swagger';
import { AUTHENTICATED, resolveSelfServiceUserId } from '../../../common/access';
import { Permissions } from '../../../common/decorators/permissions.decorator';
import { CreateNotificationDto } from '../dto/create-notification.dto';
import { NotificationQueryDto } from '../dto/notification-query.dto';
import { NotificationService } from '../services/notification.service';

/**
 * Reading and managing notifications is self-service: any logged-in user may
 * act on their own. Acting on another user's notifications needs ADMIN_VIEW
 * (reads) or ADMIN_EDIT (changes). Creating notifications stays an admin action
 * (ADMIN_CREATE from the access policy).
 */

@ApiTags('IT Admin - Notifications')
@Controller('it-admin/notifications')
export class NotificationController {
  constructor(private readonly notificationService: NotificationService) {}

  @Post()
  @ApiOperation({ summary: 'Create notification(s)' })
  @ApiResponse({
    status: HttpStatus.CREATED,
    description: 'Notification created successfully',
  })
  async create(@Body() createDto: CreateNotificationDto): Promise<any> {
    return this.notificationService.create(createDto);
  }

  @Permissions(AUTHENTICATED)
  @Get('user/:userId')
  @ApiOperation({ summary: 'Get user notifications' })
  @ApiParam({ name: 'userId', description: 'User ID' })
  @ApiResponse({
    status: HttpStatus.OK,
    description: 'List of notifications',
  })
  async findAll(
    @Param('userId') requestedUserId: string,
    @Req() req: any,
    @Query() query: NotificationQueryDto,
  ): Promise<any> {
    return this.notificationService.findAll(
      resolveSelfServiceUserId(req.user, requestedUserId, 'ADMIN_VIEW'),
      query,
    );
  }

  @Permissions(AUTHENTICATED)
  @Get(':id/user/:userId')
  @ApiOperation({ summary: 'Get notification by ID' })
  @ApiParam({ name: 'id', description: 'Notification ID' })
  @ApiParam({ name: 'userId', description: 'User ID' })
  @ApiResponse({
    status: HttpStatus.OK,
    description: 'Notification details',
  })
  async findOne(
    @Param('id') id: string,
    @Param('userId') requestedUserId: string,
    @Req() req: any,
  ): Promise<any> {
    return this.notificationService.findOne(
      id,
      resolveSelfServiceUserId(req.user, requestedUserId, 'ADMIN_VIEW'),
    );
  }

  @Permissions(AUTHENTICATED)
  @Patch(':id/read')
  @ApiOperation({ summary: 'Mark notification as read' })
  @ApiParam({ name: 'id', description: 'Notification ID' })
  @ApiResponse({
    status: HttpStatus.OK,
    description: 'Notification marked as read',
  })
  async markAsRead(
    @Param('id') id: string,
    @Body() body: { userId?: string },
    @Req() req: any,
  ): Promise<any> {
    return this.notificationService.markAsRead(id, resolveSelfServiceUserId(req.user, body.userId));
  }

  @Permissions(AUTHENTICATED)
  @Patch(':id/unread')
  @ApiOperation({ summary: 'Mark notification as unread' })
  @ApiParam({ name: 'id', description: 'Notification ID' })
  @ApiResponse({
    status: HttpStatus.OK,
    description: 'Notification marked as unread',
  })
  async markAsUnread(
    @Param('id') id: string,
    @Body() body: { userId?: string },
    @Req() req: any,
  ): Promise<any> {
    return this.notificationService.markAsUnread(
      id,
      resolveSelfServiceUserId(req.user, body.userId),
    );
  }

  @Permissions(AUTHENTICATED)
  @Patch('user/:userId/read-all')
  @ApiOperation({ summary: 'Mark all notifications as read' })
  @ApiParam({ name: 'userId', description: 'User ID' })
  @ApiResponse({
    status: HttpStatus.OK,
    description: 'All notifications marked as read',
  })
  async markAllAsRead(@Param('userId') requestedUserId: string, @Req() req: any): Promise<any> {
    return this.notificationService.markAllAsRead(
      resolveSelfServiceUserId(req.user, requestedUserId),
    );
  }

  @Permissions(AUTHENTICATED)
  @Patch(':id/archive')
  @ApiOperation({ summary: 'Archive notification' })
  @ApiParam({ name: 'id', description: 'Notification ID' })
  @ApiResponse({
    status: HttpStatus.OK,
    description: 'Notification archived',
  })
  async archive(
    @Param('id') id: string,
    @Body() body: { userId?: string },
    @Req() req: any,
  ): Promise<any> {
    return this.notificationService.archive(id, resolveSelfServiceUserId(req.user, body.userId));
  }

  @Permissions(AUTHENTICATED)
  @Patch(':id/unarchive')
  @ApiOperation({ summary: 'Unarchive notification' })
  @ApiParam({ name: 'id', description: 'Notification ID' })
  @ApiResponse({
    status: HttpStatus.OK,
    description: 'Notification unarchived',
  })
  async unarchive(
    @Param('id') id: string,
    @Body() body: { userId?: string },
    @Req() req: any,
  ): Promise<any> {
    return this.notificationService.unarchive(id, resolveSelfServiceUserId(req.user, body.userId));
  }

  @Permissions(AUTHENTICATED)
  @Patch(':id/pin')
  @ApiOperation({ summary: 'Pin notification' })
  @ApiParam({ name: 'id', description: 'Notification ID' })
  @ApiResponse({
    status: HttpStatus.OK,
    description: 'Notification pinned',
  })
  async pin(
    @Param('id') id: string,
    @Body() body: { userId?: string },
    @Req() req: any,
  ): Promise<any> {
    return this.notificationService.pin(id, resolveSelfServiceUserId(req.user, body.userId));
  }

  @Permissions(AUTHENTICATED)
  @Patch(':id/unpin')
  @ApiOperation({ summary: 'Unpin notification' })
  @ApiParam({ name: 'id', description: 'Notification ID' })
  @ApiResponse({
    status: HttpStatus.OK,
    description: 'Notification unpinned',
  })
  async unpin(
    @Param('id') id: string,
    @Body() body: { userId?: string },
    @Req() req: any,
  ): Promise<any> {
    return this.notificationService.unpin(id, resolveSelfServiceUserId(req.user, body.userId));
  }

  @Permissions(AUTHENTICATED)
  @Post('bulk-delete')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Bulk delete notifications' })
  @ApiResponse({
    status: HttpStatus.OK,
    description: 'Notifications deleted',
  })
  async bulkDelete(
    @Body() body: { ids: string[]; userId?: string },
    @Req() req: any,
  ): Promise<any> {
    return this.notificationService.bulkDelete(
      body.ids,
      resolveSelfServiceUserId(req.user, body.userId),
    );
  }

  @Permissions(AUTHENTICATED)
  @Get('user/:userId/unread-count')
  @ApiOperation({ summary: 'Get unread notification count' })
  @ApiParam({ name: 'userId', description: 'User ID' })
  @ApiResponse({
    status: HttpStatus.OK,
    description: 'Unread count',
  })
  async getUnreadCount(@Param('userId') requestedUserId: string, @Req() req: any): Promise<any> {
    const count = await this.notificationService.getUnreadCount(
      resolveSelfServiceUserId(req.user, requestedUserId, 'ADMIN_VIEW'),
    );
    return { count };
  }

  @Permissions(AUTHENTICATED)
  @Delete(':id/user/:userId')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete notification' })
  @ApiParam({ name: 'id', description: 'Notification ID' })
  @ApiParam({ name: 'userId', description: 'User ID' })
  @ApiResponse({
    status: HttpStatus.NO_CONTENT,
    description: 'Notification deleted successfully',
  })
  async remove(
    @Param('id') id: string,
    @Param('userId') requestedUserId: string,
    @Req() req: any,
  ): Promise<void> {
    return this.notificationService.remove(id, resolveSelfServiceUserId(req.user, requestedUserId));
  }
}
