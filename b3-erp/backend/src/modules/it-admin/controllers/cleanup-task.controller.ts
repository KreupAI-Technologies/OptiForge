import { Body, Controller, Get, Param, Post, Put, Query } from '@nestjs/common';
import { ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import { IsBoolean } from 'class-validator';
import { CleanupTaskService } from '../services/cleanup-task.service';

class SetEnabledDto {
  @IsBoolean()
  enabled: boolean;
}

@ApiTags('IT Admin - Database Cleanup')
@Controller('it-admin/cleanup-tasks')
export class CleanupTaskController {
  constructor(private readonly service: CleanupTaskService) {}

  @Get()
  @ApiOperation({
    summary: 'Cleanup checks for the signed-in company, measured now (rows and size)',
  })
  @ApiQuery({ name: 'category', required: false })
  findAll(@Query('category') category?: string) {
    return this.service.findAll({ category });
  }

  @Get(':id/report')
  @ApiOperation({ summary: 'Duplicate groups found by a review check' })
  report(@Param('id') id: string) {
    return this.service.report(id);
  }

  @Post('run/:id')
  @ApiOperation({ summary: 'Delete the rows a purge check matches and record the run' })
  run(@Param('id') id: string) {
    return this.service.run(id);
  }

  @Put(':id')
  @ApiOperation({ summary: 'Enable or disable a cleanup check' })
  setEnabled(@Param('id') id: string, @Body() body: SetEnabledDto) {
    return this.service.setEnabled(id, body.enabled);
  }
}
