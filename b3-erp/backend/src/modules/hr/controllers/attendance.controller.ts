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
} from '@nestjs/common';
import {
  ApiTags,
  ApiOperation,
  ApiResponse,
  ApiParam,
  ApiQuery,
} from '@nestjs/swagger';
import { AttendanceService } from '../services/attendance.service';
import { EntityBodyPipe } from '../../../common/validation/entity-body.pipe';
import { Attendance } from '../entities/attendance.entity';
import { BulkAttendanceDto } from '../dto/bulk-attendance.dto';
import { TenantContext } from '../../../common/tenancy/tenant-context';

@ApiTags('HR - Attendance')
@Controller('hr/attendances')
export class AttendanceController {
  constructor(private readonly service: AttendanceService) {}

  @Post()
  @ApiOperation({ summary: 'Create a new attendance' })
  @ApiResponse({
    status: HttpStatus.CREATED,
    description: 'Attendance created successfully',
  })
  async create(@Body(new EntityBodyPipe(Attendance)) createDto: any): Promise<any> {
    return this.service.create(createDto);
  }

  @Get()
  @ApiOperation({ summary: 'Get all attendances' })
  @ApiResponse({
    status: HttpStatus.OK,
    description: 'List of attendances',
  })
  async findAll(
    @Query() filters: any,
  ): Promise<any[]> {
    return this.service.findAll(filters);
  }

  /** Today's counts (APP_TIMEZONE); unmarked active employees count as absent. */
  @Get('today/statistics')
  async today(): Promise<any> {
    return this.service.todayStatistics();
  }

  @Get('summary/:employeeId')
  async summary(
    @Param('employeeId') employeeId: string,
    @Query('month') month: string,
    @Query('year') year: string,
  ): Promise<any> {
    return this.service.monthSummary(employeeId, Number(month), Number(year));
  }

  /** Mark one or many employees for a day (updates an existing row for that employee and date). */
  @Post('bulk')
  async bulk(@Body() dto: BulkAttendanceDto): Promise<any> {
    return this.service.bulkMark(dto.records, TenantContext.current()?.username ?? undefined);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get attendance by ID' })
  @ApiParam({ name: 'id', description: 'Attendance ID' })
  @ApiResponse({
    status: HttpStatus.OK,
    description: 'Attendance details',
  })
  @ApiResponse({ status: HttpStatus.NOT_FOUND, description: 'Attendance not found' })
  async findOne(@Param('id') id: string): Promise<any> {
    return this.service.findOne(id);
  }

  @Put(':id')
  @ApiOperation({ summary: 'Update attendance' })
  @ApiParam({ name: 'id', description: 'Attendance ID' })
  @ApiResponse({
    status: HttpStatus.OK,
    description: 'Attendance updated successfully',
  })
  async update(
    @Param('id') id: string,
    @Body(new EntityBodyPipe(Attendance)) updateDto: any,
  ): Promise<any> {
    return this.service.update(id, updateDto);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete attendance' })
  @ApiParam({ name: 'id', description: 'Attendance ID' })
  @ApiResponse({
    status: HttpStatus.NO_CONTENT,
    description: 'Attendance deleted successfully',
  })
  async remove(@Param('id') id: string): Promise<void> {
    return this.service.remove(id);
  }
}
