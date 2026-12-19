import { Controller, Get, Res } from '@nestjs/common';
import { ApiOperation, ApiProduces, ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import { TenantContext } from '../../../common/tenancy/tenant-context';
import { CompanyExportService } from '../services/company-export.service';

@ApiTags('IT Admin - Company Export')
@Controller('it-admin/company-export')
export class CompanyExportController {
  constructor(private readonly exporter: CompanyExportService) {}

  @Get()
  @ApiOperation({
    summary: "Download every row the signed-in company owns as NDJSON (credentials masked)",
  })
  @ApiProduces('application/x-ndjson')
  async download(@Res() res: Response): Promise<void> {
    const lines = this.exporter.lines();
    // Pull the header first so a missing company fails as a normal error response.
    const first = await lines.next();
    const day = new Date().toISOString().slice(0, 10);
    res.setHeader('Content-Type', 'application/x-ndjson; charset=utf-8');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="company-export-${TenantContext.companyId()}-${day}.ndjson"`,
    );
    res.setHeader('Cache-Control', 'no-store');
    if (!first.done) res.write(first.value);
    try {
      for await (const line of lines) {
        if (!res.write(line)) await new Promise((r) => res.once('drain', r));
      }
      res.end();
    } catch (err) {
      // Headers are sent: cut the stream so the download is visibly incomplete.
      res.destroy(err as Error);
    }
  }
}
