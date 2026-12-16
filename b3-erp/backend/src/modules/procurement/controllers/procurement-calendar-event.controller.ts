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
  ProcurementCalendarEventService,
  UpsertCalendarEventDto,
} from '../services/procurement-calendar-event.service';
import { EntityBodyPipe } from '../../../common/validation/entity-body.pipe';
import { ProcurementCalendarEvent } from '../entities/procurement-calendar-event.entity';
import { companyOr } from '../../../common/tenancy/tenant-context';

@Controller('procurement/calendar-events')
export class ProcurementCalendarEventController {
  constructor(private readonly service: ProcurementCalendarEventService) {}

  @Get()
  @HttpCode(HttpStatus.OK)
  async findAll(
    @Query('companyId') companyId = companyOr(undefined, 'default'),
    @Query('type') type?: string,
  ) {
    return this.service.findAll(companyId, type);
  }

  @Post()
  @HttpCode(HttpStatus.CREATED)
  async create(@Body() dto: UpsertCalendarEventDto) {
    return this.service.create({ ...dto, companyId: companyOr(dto.companyId, 'default') });
  }

  @Put(':id')
  @HttpCode(HttpStatus.OK)
  async update(
    @Param('id') id: string,
    @Body(new EntityBodyPipe(ProcurementCalendarEvent)) dto: Partial<UpsertCalendarEventDto>,
  ) {
    return this.service.update(id, dto);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.OK)
  async remove(@Param('id') id: string) {
    return this.service.remove(id);
  }
}
