import { Controller, Get, Query } from '@nestjs/common';
import { ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import { CashForecastService } from '../services/cash-forecast.service';

@ApiTags('Finance - Cash Forecast')
@Controller('finance/cash-forecast')
export class CashForecastController {
  constructor(private readonly service: CashForecastService) {}

  @Get()
  @ApiOperation({
    summary: 'Cash forecast from open customer and supplier invoices and the current cash balance',
  })
  @ApiQuery({ name: 'horizonDays', required: false, description: '7-366, default 90' })
  @ApiQuery({ name: 'bucket', required: false, enum: ['week', 'month'] })
  @ApiQuery({
    name: 'collectionEfficiency',
    required: false,
    description: 'Percent of receivables collected, default 100',
  })
  @ApiQuery({
    name: 'collectionDelayDays',
    required: false,
    description: 'Days customers pay after due date',
  })
  @ApiQuery({
    name: 'paymentDelayDays',
    required: false,
    description: 'Days we pay after due date',
  })
  @ApiQuery({
    name: 'includeRunRate',
    required: false,
    description: 'Spread the last 90 days of other operating payments; default true',
  })
  forecast(
    @Query('horizonDays') horizonDays?: string,
    @Query('bucket') bucket?: string,
    @Query('collectionEfficiency') collectionEfficiency?: string,
    @Query('collectionDelayDays') collectionDelayDays?: string,
    @Query('paymentDelayDays') paymentDelayDays?: string,
    @Query('includeRunRate') includeRunRate?: string,
  ) {
    return this.service.forecast({
      horizonDays,
      bucket,
      collectionEfficiency,
      collectionDelayDays,
      paymentDelayDays,
      includeRunRate,
    });
  }
}
