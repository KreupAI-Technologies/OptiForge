import { Controller, Get, Param, Res } from '@nestjs/common';
import { ApiOperation, ApiProduces, ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import { TenantContext } from '../../../common/tenancy/tenant-context';
import { CompanyExportService } from '../services/company-export.service';

/** Streams generated lines as a file download, honouring back-pressure. */
async function sendFile(
  res: Response,
  lines: AsyncGenerator<string>,
  type: string,
  filename: string,
) {
  // Pull the first line before sending headers so a missing company or an
  // unknown table fails as a normal error response.
  const first = await lines.next();
  res.setHeader('Content-Type', `${type}; charset=utf-8`);
  res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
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

const day = () => new Date().toISOString().slice(0, 10);

@ApiTags('IT Admin - Company Export')
@Controller('it-admin/company-export')
export class CompanyExportController {
  constructor(private readonly exporter: CompanyExportService) {}

  @Get()
  @ApiOperation({
    summary: 'Download every row the signed-in company owns as NDJSON (credentials masked)',
  })
  @ApiProduces('application/x-ndjson')
  async download(@Res() res: Response): Promise<void> {
    const lines = this.exporter.lines();
    await sendFile(
      res,
      lines,
      'application/x-ndjson',
      `company-export-${TenantContext.companyId() ?? 'none'}-${day()}.ndjson`,
    );
  }

  @Get('tables')
  @ApiOperation({ summary: 'Tables where the signed-in company has rows, with row counts' })
  tables() {
    return this.exporter.summary();
  }

  @Get('tables/:table')
  @ApiOperation({
    summary: "One table of the signed-in company's data as CSV (credentials masked)",
  })
  @ApiProduces('text/csv')
  async table(@Param('table') table: string, @Res() res: Response): Promise<void> {
    const safe = table.replace(/[^a-zA-Z0-9_]/g, '');
    await sendFile(res, this.exporter.csv(table), 'text/csv', `${safe}-${day()}.csv`);
  }
}
