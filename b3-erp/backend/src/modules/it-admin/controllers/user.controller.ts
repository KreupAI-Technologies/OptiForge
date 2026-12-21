import {
  Controller,
  Get,
  Post,
  Put,
  Delete,
  Body,
  Param,
  Query,
  HttpCode,
  HttpStatus,
  Patch,
  UseGuards,
  Req,
  ForbiddenException,
} from '@nestjs/common';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';
import { PermissionsGuard } from '../../../common/guards/permissions.guard';
import { Permissions } from '../../../common/decorators/permissions.decorator';
import { ApiTags, ApiOperation, ApiResponse, ApiParam, ApiQuery } from '@nestjs/swagger';
import { UserRoleService } from '../services/user-role.service';
import { UserService } from '../services/user.service';
import { CreateUserDto } from '../dto/create-user.dto';
import { UpdateUserDto } from '../dto/update-user.dto';
import { ChangePasswordDto, ResetPasswordDto } from '../dto/change-password.dto';
import { AllowPasswordChangePending } from '../../../common/decorators/allow-password-change-pending.decorator';
import { AUTHENTICATED } from '../../../common/access/access-policy';

@ApiTags('IT Admin - Users')
@Controller('it-admin/users')
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class UserController {
  constructor(
    private readonly userService: UserService,
    private readonly userRoles: UserRoleService,
  ) {}

  @Post()
  @Permissions('USER_CREATE')
  @ApiOperation({ summary: 'Create a new user' })
  @ApiResponse({
    status: HttpStatus.CREATED,
    description: 'User created successfully',
  })
  async create(@Body() createDto: CreateUserDto, @Req() req: any): Promise<any> {
    assertNoAdminEscalation(createDto, req.user);
    return this.userService.create(createDto);
  }

  @Get()
  @Permissions('USER_VIEW')
  @ApiOperation({ summary: 'Get all users' })
  @ApiQuery({ name: 'status', required: false })
  @ApiQuery({ name: 'userType', required: false })
  @ApiQuery({ name: 'department', required: false })
  @ApiQuery({ name: 'search', required: false })
  @ApiResponse({
    status: HttpStatus.OK,
    description: 'List of users',
  })
  async findAll(@Query() filters: any): Promise<any[]> {
    return this.userService.findAll(filters);
  }

  @Get(':id')
  @Permissions('USER_VIEW')
  @ApiOperation({ summary: 'Get user by ID' })
  @ApiParam({ name: 'id', description: 'User ID' })
  @ApiResponse({
    status: HttpStatus.OK,
    description: 'User details',
  })
  @ApiResponse({ status: HttpStatus.NOT_FOUND, description: 'User not found' })
  async findOne(@Param('id') id: string): Promise<any> {
    return this.userService.findOne(id);
  }

  @Get('username/:username')
  @ApiOperation({ summary: 'Get user by username' })
  @ApiParam({ name: 'username', description: 'Username' })
  @ApiResponse({
    status: HttpStatus.OK,
    description: 'User details',
  })
  async findByUsername(@Param('username') username: string): Promise<any> {
    return this.userService.findByUsername(username);
  }

  @Get('email/:email')
  @ApiOperation({ summary: 'Get user by email' })
  @ApiParam({ name: 'email', description: 'Email' })
  @ApiResponse({
    status: HttpStatus.OK,
    description: 'User details',
  })
  async findByEmail(@Param('email') email: string): Promise<any> {
    return this.userService.findByEmail(email);
  }

  @Put(':id')
  @Permissions('USER_UPDATE')
  @ApiOperation({ summary: 'Update user' })
  @ApiParam({ name: 'id', description: 'User ID' })
  @ApiResponse({
    status: HttpStatus.OK,
    description: 'User updated successfully',
  })
  async update(
    @Param('id') id: string,
    @Body() updateDto: UpdateUserDto,
    @Req() req: any,
  ): Promise<any> {
    assertNoAdminEscalation(updateDto, req.user);
    return this.userService.update(id, updateDto);
  }

  @AllowPasswordChangePending()
  @Permissions(AUTHENTICATED)
  @Patch(':id/change-password')
  @ApiOperation({ summary: 'Change user password' })
  @ApiParam({ name: 'id', description: 'User ID' })
  @ApiResponse({
    status: HttpStatus.OK,
    description: 'Password changed successfully',
  })
  async changePassword(
    @Param('id') id: string,
    @Body() changePasswordDto: ChangePasswordDto,
    @Req() req: any,
  ): Promise<any> {
    // Self-service: users change their own password; only system admins may
    // change someone else's (they should normally use reset-password).
    if (req.user?.id !== id && !req.user?.isSystemAdmin) {
      throw new ForbiddenException('You can only change your own password');
    }
    // Changing your own password keeps this session and ends the others.
    return this.userService.changePassword(
      id,
      changePasswordDto,
      req.user?.id === id ? req.user?.sid : null,
    );
  }

  @Patch(':id/reset-password')
  @ApiOperation({ summary: 'Reset user password (Admin)' })
  @ApiParam({ name: 'id', description: 'User ID' })
  @ApiResponse({
    status: HttpStatus.OK,
    description: 'Password reset successfully',
  })
  async resetPassword(
    @Param('id') id: string,
    @Body() resetPasswordDto: ResetPasswordDto,
    @Req() req: any,
  ): Promise<any> {
    await this.userRoles.assertMayManageUser(req.user, id);
    return this.userService.resetPassword(id, resetPasswordDto, req.user?.id);
  }

  @Patch(':id/activate')
  @ApiOperation({ summary: 'Activate user' })
  @ApiParam({ name: 'id', description: 'User ID' })
  @ApiResponse({
    status: HttpStatus.OK,
    description: 'User activated successfully',
  })
  async activate(@Param('id') id: string, @Req() req: any): Promise<any> {
    await this.userRoles.assertMayManageUser(req.user, id);
    return this.userService.activate(id);
  }

  @Patch(':id/deactivate')
  @ApiOperation({ summary: 'Deactivate user' })
  @ApiParam({ name: 'id', description: 'User ID' })
  @ApiResponse({
    status: HttpStatus.OK,
    description: 'User deactivated successfully',
  })
  async deactivate(
    @Param('id') id: string,
    @Body() body: { reason: string },
    @Req() req: any,
  ): Promise<any> {
    await this.userRoles.assertMayManageUser(req.user, id);
    return this.userService.deactivate(id, body.reason);
  }

  @Patch(':id/suspend')
  @ApiOperation({ summary: 'Suspend user' })
  @ApiParam({ name: 'id', description: 'User ID' })
  @ApiResponse({
    status: HttpStatus.OK,
    description: 'User suspended successfully',
  })
  async suspend(@Param('id') id: string, @Req() req: any): Promise<any> {
    await this.userRoles.assertMayManageUser(req.user, id);
    return this.userService.suspend(id);
  }

  @Patch(':id/unlock')
  @ApiOperation({ summary: 'Unlock user account' })
  @ApiParam({ name: 'id', description: 'User ID' })
  @ApiResponse({
    status: HttpStatus.OK,
    description: 'User unlocked successfully',
  })
  async unlock(@Param('id') id: string, @Req() req: any): Promise<any> {
    await this.userRoles.assertMayManageUser(req.user, id);
    return this.userService.unlock(id);
  }

  @Delete(':id')
  @Permissions('USER_DELETE')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete user' })
  @ApiParam({ name: 'id', description: 'User ID' })
  @ApiResponse({
    status: HttpStatus.NO_CONTENT,
    description: 'User deleted successfully',
  })
  async remove(@Param('id') id: string): Promise<void> {
    return this.userService.remove(id);
  }
}

/** Only a system admin may create or promote another system admin. */
function assertNoAdminEscalation(dto: { isSystemAdmin?: boolean }, caller: any): void {
  if (dto?.isSystemAdmin && !caller?.isSystemAdmin) {
    throw new ForbiddenException(
      'Only a system administrator can grant system administrator rights',
    );
  }
}
