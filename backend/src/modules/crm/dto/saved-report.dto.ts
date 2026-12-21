import { IsObject } from 'class-validator';

export class PreviewReportDto {
  /** dataSource, metrics, dimensions, filters, dateRange (see engines/report-runner.engine). */
  @IsObject()
  definition: Record<string, unknown>;
}
