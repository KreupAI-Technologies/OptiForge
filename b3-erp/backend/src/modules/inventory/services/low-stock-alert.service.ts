import { BadRequestException, Injectable, ServiceUnavailableException } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { EmailService } from '../../notifications/services/email.service';
import { TenantContext } from '../../../common/tenancy/tenant-context';
import { Company } from '../../core/entities/company.entity';
import { StockBalanceService } from './stock-balance.service';
import { buildLowStockEmail } from './low-stock-email';

/** Emails the current low-stock list (items at or below their reorder level). */
@Injectable()
export class LowStockAlertService {
  constructor(
    private readonly stockBalances: StockBalanceService,
    private readonly email: EmailService,
    @InjectDataSource() private readonly dataSource: DataSource,
  ) {}

  async send(
    recipients: string[],
    warehouseId?: string,
  ): Promise<{ items: number; sent: string[]; failed: string[] }> {
    const to = [...new Set(recipients.map((r) => r.trim().toLowerCase()).filter(Boolean))];
    if (!to.length) throw new BadRequestException('Add at least one recipient');
    const analysis = await this.stockBalances.getReorderAnalysis(warehouseId);
    const rows = Array.isArray(analysis?.itemsBelowReorder) ? analysis.itemsBelowReorder : [];
    if (!rows.length) throw new BadRequestException('No items are at or below their reorder level');

    const companyId = TenantContext.companyId();
    const company = companyId
      ? await this.dataSource.manager.findOne(Company, { where: { id: companyId } })
      : null;
    const mail = buildLowStockEmail(company?.name ?? 'Inventory', rows);

    const sent: string[] = [];
    const failed: string[] = [];
    for (const address of to) {
      ((await this.email.sendMail(address, mail.subject, mail.html, mail.text))
        ? sent
        : failed
      ).push(address);
    }
    if (!sent.length)
      throw new ServiceUnavailableException(
        'The mail server refused the message; nothing was sent',
      );
    return { items: rows.length, sent, failed };
  }
}
