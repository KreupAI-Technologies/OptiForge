import {
  Controller,
  Get,
  Post,
  Body,
  Patch,
  Put,
  Param,
  Delete,
  Query,
} from '@nestjs/common';
import { PmResourceRequestsService } from '../services/pm-resource-requests.service';
import {
  CreatePmResourceRequestDto,
  UpdatePmResourceRequestDto,
  ApprovePmResourceRequestDto,
  RejectPmResourceRequestDto,
} from '../dto/pm-resource-request.dto';

@Controller('project-resource-requests')
export class PmResourceRequestsController {
  constructor(private readonly service: PmResourceRequestsService) {}

  @Post()
  create(@Body() dto: CreatePmResourceRequestDto) {
    return this.service.create(dto);
  }

  @Get()
  findAll(
    @Query('projectId') projectId?: string,
    @Query('status') status?: string,
  ) {
    return this.service.findAll({ projectId, status });
  }

  @Get(':id')
  findOne(@Param('id') id: string) {
    return this.service.findOne(id);
  }

  /** Approve a pending request: assigns the named resource and creates its allocation. */
  @Post(':id/approve')
  approve(@Param('id') id: string, @Body() dto: ApprovePmResourceRequestDto) {
    return this.service.approve(id, dto);
  }

  @Post(':id/reject')
  reject(@Param('id') id: string, @Body() dto: RejectPmResourceRequestDto) {
    return this.service.reject(id, dto.reason);
  }

  @Patch(':id')
  update(@Param('id') id: string, @Body() dto: UpdatePmResourceRequestDto) {
    return this.service.update(id, dto);
  }

  @Put(':id')
  updatePut(@Param('id') id: string, @Body() dto: UpdatePmResourceRequestDto) {
    return this.service.update(id, dto);
  }

  @Delete(':id')
  remove(@Param('id') id: string) {
    return this.service.remove(id);
  }
}
