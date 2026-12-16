import { Body, Controller, Delete, Get, Param, Post } from '@nestjs/common';
import { GenerateSalesReportDto } from '../dto/sales-report.dto';
import { SalesReportService } from '../services/sales-report.service';

@Controller('sales/analytics/reports')
export class SalesReportController {
  constructor(private readonly service: SalesReportService) {}

  @Get()
  findAll() {
    return this.service.findAll();
  }

  /** The report with its table. */
  @Get(':id')
  findOne(@Param('id') id: string) {
    return this.service.findOne(id);
  }

  /** Generates a report from the booked orders in the date range. */
  @Post()
  generate(@Body() dto: GenerateSalesReportDto) {
    return this.service.generate(dto);
  }

  @Delete(':id')
  remove(@Param('id') id: string) {
    return this.service.remove(id);
  }
}
