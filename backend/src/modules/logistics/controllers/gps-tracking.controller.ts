import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
} from '@nestjs/common';
import { ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import {
  EscalateExceptionDto,
  ExceptionNoteDto,
  IngestPositionsDto,
  ProofOfDeliveryDto,
  ReportExceptionDto,
  ResolveExceptionDto,
} from '../dto/gps-tracking.dto';
import { GpsTrackingService } from '../services/gps-tracking.service';

@ApiTags('Logistics - GPS Tracking')
@Controller('logistics/tracking')
export class GpsTrackingController {
  constructor(private readonly gps: GpsTrackingService) {}

  @Post('positions')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary:
      'Driver app / device: send a batch of GPS fixes for a vehicle. Out-of-range or future points are rejected one by one; a repeated (vehicle, recordedAt) is ignored.',
  })
  ingest(@Body() dto: IngestPositionsDto) {
    return this.gps.ingest(dto);
  }

  @Get('fleet')
  @ApiOperation({ summary: 'Latest position of every vehicle, with the trip it is running' })
  fleet() {
    return this.gps.fleet();
  }

  @Get('trips/:id/trace')
  @ApiOperation({ summary: 'GPS trace (polyline), events and progress of a trip' })
  tripTrace(@Param('id', ParseUUIDPipe) id: string) {
    return this.gps.tripTrace(id);
  }

  @Get('shipments/:id/trace')
  @ApiOperation({ summary: 'GPS trace (polyline), events and progress of a shipment' })
  shipmentTrace(@Param('id', ParseUUIDPipe) id: string) {
    return this.gps.shipmentTrace(id);
  }

  @Get('exceptions')
  @ApiQuery({
    name: 'status',
    required: false,
    enum: ['Open', 'Acknowledged', 'Escalated', 'Resolved', 'all'],
  })
  @ApiOperation({ summary: 'Tracking exceptions with their workflow status' })
  exceptions(@Query('status') status?: string) {
    return this.gps.listExceptions(status);
  }

  @Post('exceptions')
  @ApiOperation({ summary: 'Report an exception on a shipment or trip' })
  report(@Body() dto: ReportExceptionDto) {
    return this.gps.reportException(dto);
  }

  @Post('exceptions/scan')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Raise exceptions now for silent GPS and overdue ETAs (also runs every 10 minutes)',
  })
  scan() {
    return this.gps.scan();
  }

  @Post('exceptions/:id/acknowledge')
  @HttpCode(HttpStatus.OK)
  acknowledge(@Param('id', ParseUUIDPipe) id: string, @Body() dto: ExceptionNoteDto) {
    return this.gps.acknowledge(id, dto.note);
  }

  @Post('exceptions/:id/escalate')
  @HttpCode(HttpStatus.OK)
  escalate(@Param('id', ParseUUIDPipe) id: string, @Body() dto: EscalateExceptionDto) {
    return this.gps.escalate(id, dto);
  }

  @Post('exceptions/:id/resolve')
  @HttpCode(HttpStatus.OK)
  resolve(@Param('id', ParseUUIDPipe) id: string, @Body() dto: ResolveExceptionDto) {
    return this.gps.resolve(id, dto);
  }

  @Get('pod')
  @ApiOperation({ summary: 'Shipments awaiting proof of delivery, and delivered ones' })
  podQueue() {
    return this.gps.podQueue();
  }

  @Post('shipments/:id/pod')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary:
      'Record proof of delivery: recipient, signature and photo attachments (uploaded to /attachments with entityId = shipment id), captured location',
  })
  pod(@Param('id', ParseUUIDPipe) id: string, @Body() dto: ProofOfDeliveryDto) {
    return this.gps.recordPod(id, dto);
  }
}
