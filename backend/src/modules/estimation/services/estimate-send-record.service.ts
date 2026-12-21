import { BadRequestException, Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { EstimateSendRecord } from '../entities/estimate-send-record.entity';
import { CostEstimateService } from './cost-estimate.service';
import { EmailService } from '../../notifications/services/email.service';
import { TenantContext, companyOr } from '../../../common/tenancy/tenant-context';
import { safeFileName } from '../../../common/utils/report-render.util';

const EMAIL = /^[^\s@<>()",;:]+@[^\s@<>()",;:]+\.[A-Za-z]{2,}$/;

const escapeHtml = (s: string) =>
  s.replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!,
  );

/**
 * Sends an estimate to the customer by email with the estimate PDF attached,
 * and records the outcome (sent / failed) with who sent it.
 */
@Injectable()
export class EstimateSendRecordService {
  private readonly logger = new Logger(EstimateSendRecordService.name);

  constructor(
    @InjectRepository(EstimateSendRecord)
    private sendRecordRepository: Repository<EstimateSendRecord>,
    private readonly estimates: CostEstimateService,
    private readonly email: EmailService,
  ) {}

  async send(
    companyId: string,
    estimateId: string,
    data: Partial<EstimateSendRecord>,
  ): Promise<EstimateSendRecord> {
    const channel = data.channel || 'email';
    if (channel !== 'email') {
      throw new BadRequestException(
        'Estimates can be sent by email; no WhatsApp provider is set up',
      );
    }
    const recipient = (data.recipient ?? '').trim();
    if (!EMAIL.test(recipient)) throw new BadRequestException('Enter the customer email address');

    const company = companyOr(companyId, 'default');
    const estimate = await this.estimates.findOne(company, estimateId);
    const { buffer, title } = await this.estimates.exportEstimate(company, estimateId, 'pdf');
    const subject =
      (data.subject ?? '').trim() || `Estimate ${estimate.estimateNumber ?? ''}`.trim();
    const message = data.message ?? '';
    const validity = data.validityDays
      ? `\n\nThis estimate is valid for ${data.validityDays} days.`
      : '';
    const text = message + validity;
    const ok = await this.email.sendMail(
      recipient,
      subject,
      `<p>${escapeHtml(text).replace(/\n/g, '<br/>')}</p>`,
      text,
      [{ filename: `${safeFileName(title)}.pdf`, content: buffer, contentType: 'application/pdf' }],
    );
    if (!ok) this.logger.warn(`Estimate ${estimateId}: email to ${recipient} failed`);

    const ctx = TenantContext.current();
    const record = this.sendRecordRepository.create({
      companyId: company,
      estimateId,
      channel,
      recipient,
      subject,
      message,
      includeTerms: data.includeTerms,
      includePaymentSchedule: data.includePaymentSchedule,
      validityDays: data.validityDays,
      status: ok ? 'sent' : 'failed',
      sentAt: ok ? new Date() : undefined,
      sentBy: ctx?.username ?? ctx?.userId ?? data.sentBy,
    });
    return this.sendRecordRepository.save(record);
  }

  async findByEstimate(companyId: string, estimateId: string): Promise<EstimateSendRecord[]> {
    return this.sendRecordRepository.find({
      where: { companyId: companyOr(companyId, 'default'), estimateId },
      order: { createdAt: 'DESC' },
    });
  }
}
