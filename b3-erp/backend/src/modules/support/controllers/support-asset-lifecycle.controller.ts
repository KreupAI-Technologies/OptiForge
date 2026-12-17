import { Body, Controller, Get, Param, ParseUUIDPipe, Post, Put, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { companyOr } from '../../../common/tenancy/tenant-context';
import { SupportAssetLifecycleService } from '../services/support-asset-lifecycle.service';
import {
  CompleteMaintenanceDto,
  CreateMovementDto,
  ReasonDto,
  RenewSoftwareDto,
  RetireAssetDto,
  ScheduleMaintenanceDto,
  SetLicensesDto,
  UpdateMaintenanceDto,
} from '../dto/support-asset.dto';

const company = () => companyOr(undefined, 'company-1');

/** Maintenance jobs on support hardware assets. */
@ApiTags('Support Assets')
@Controller('support/assets/maintenance-schedules')
export class SupportAssetMaintenanceController {
  constructor(private readonly service: SupportAssetLifecycleService) {}

  @Get()
  list(@Query('assetId') assetId?: string) {
    return this.service.listMaintenance(assetId || undefined);
  }

  @Get(':id')
  get(@Param('id', ParseUUIDPipe) id: string) {
    return this.service.getMaintenance(id);
  }

  @Post()
  schedule(@Body() dto: ScheduleMaintenanceDto) {
    return this.service.scheduleMaintenance(dto, company());
  }

  @Put(':id')
  update(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateMaintenanceDto) {
    return this.service.updateMaintenance(id, dto);
  }

  @Post(':id/start')
  start(@Param('id', ParseUUIDPipe) id: string) {
    return this.service.startMaintenance(id);
  }

  @Post(':id/complete')
  complete(@Param('id', ParseUUIDPipe) id: string, @Body() dto: CompleteMaintenanceDto) {
    return this.service.completeMaintenance(id, dto);
  }

  @Post(':id/cancel')
  cancel(@Param('id', ParseUUIDPipe) id: string, @Body() dto: ReasonDto) {
    return this.service.cancelMaintenance(id, dto.reason);
  }
}

/** Movements of support hardware assets between places and people. */
@ApiTags('Support Assets')
@Controller('support/assets/movements')
export class SupportAssetMovementController {
  constructor(private readonly service: SupportAssetLifecycleService) {}

  @Get()
  list(@Query('assetId') assetId?: string) {
    return this.service.listMovements(assetId || undefined);
  }

  @Get(':id')
  get(@Param('id', ParseUUIDPipe) id: string) {
    return this.service.getMovement(id);
  }

  @Post()
  create(@Body() dto: CreateMovementDto) {
    return this.service.createMovement(dto, company());
  }

  @Post(':id/start')
  start(@Param('id', ParseUUIDPipe) id: string) {
    return this.service.startMovement(id);
  }

  @Post(':id/complete')
  complete(@Param('id', ParseUUIDPipe) id: string) {
    return this.service.completeMovement(id);
  }

  @Post(':id/cancel')
  cancel(@Param('id', ParseUUIDPipe) id: string, @Body() dto: ReasonDto) {
    return this.service.cancelMovement(id, dto.reason);
  }
}

/** Retirement of hardware and licence/contract actions on software. */
@ApiTags('Support Assets')
@Controller('support/assets/lifecycle')
export class SupportAssetActionsController {
  constructor(private readonly service: SupportAssetLifecycleService) {}

  @Post('hardware/:id/retire')
  retire(@Param('id', ParseUUIDPipe) id: string, @Body() dto: RetireAssetDto) {
    return this.service.retireHardware(id, dto);
  }

  @Put('software/:id/licenses')
  licenses(@Param('id', ParseUUIDPipe) id: string, @Body() dto: SetLicensesDto) {
    return this.service.setLicenses(id, dto);
  }

  @Post('software/:id/renew')
  renew(@Param('id', ParseUUIDPipe) id: string, @Body() dto: RenewSoftwareDto) {
    return this.service.renewSoftware(id, dto);
  }
}
